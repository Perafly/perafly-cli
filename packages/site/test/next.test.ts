import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { CONTENT_TAG, PREVIEW_COOKIE, STORE_TAG, collectionTag, exitPreviewHandler, previewHandler, revalidateHandler, serverClient, sitePath } from "../src/next";
import { fakeFetch, problem, sign, type Reply } from "./helpers";
import * as cache from "./stubs/next-cache";
import * as headers from "./stubs/next-headers";

const TOKEN = `pfu_${"p".repeat(40)}`;
const realFetch = globalThis.fetch;
const env = process.env;

const useFetch = (...replies: (Reply | ((call: import("./helpers").Call) => Reply))[]) => {
    const fake = fakeFetch(...replies);
    globalThis.fetch = fake.fetch;
    return fake.calls;
};

beforeEach(() => {
    headers.reset();
    cache.reset();
    process.env = { ...env, PERAFLY_PROJECT_ID: "prj_demo", PERAFLY_API_URL: "http://api.test", PERAFLY_SECRET_KEY: "pfk_secret", PERAFLY_PUBLISHABLE_KEY: "pfp_publishable", PERAFLY_WEBHOOK_SECRET: "pfw_hook" };
});

afterEach(() => {
    globalThis.fetch = realFetch;
    process.env = env;
});

describe("serverClient", () => {
    test("published view: the project key, tagged and cached; cookies are not read", async () => {
        const calls = useFetch({ body: { data: [], nextCursor: null } });
        const perafly = await serverClient();
        expect(perafly.draft).toBe(false);
        await perafly.collection("posts").list();
        expect(calls[0]!.url.href).toBe("http://api.test/v1/projects/prj_demo/data/posts");
        expect(calls[0]!.headers.get("authorization")).toBe("Bearer pfk_secret");
        expect(calls[0]!.init.next).toEqual({ tags: [CONTENT_TAG, collectionTag("posts")], revalidate: 60 });
        expect(calls[0]!.init.cache).toBeUndefined();
        expect(headers.state.cookieReads).toBe(0);
    });

    test("`revalidate` option: false keeps content until the hook, 0 never caches; writes are never tagged", async () => {
        const calls = useFetch({ body: { id: "rec_1" } });
        await (await serverClient({ revalidate: false })).single("home").get();
        await (await serverClient({ revalidate: 0 })).single("home").get();
        await (await serverClient()).single("home").save({ title: "x" });
        await (await serverClient()).auth.me().catch(() => undefined);
        expect(calls[0]!.init.next).toEqual({ tags: ["perafly", "perafly:home"], revalidate: false });
        expect(calls[1]!.init.next).toBeUndefined();
        expect(calls[1]!.init.cache).toBe("no-store");
        expect(calls[2]!.init.next).toBeUndefined();
        expect(calls[3]!.init.next).toBeUndefined();
    });

    test("store: catalogue reads are tagged and cached; everything else in the store is no-store", async () => {
        const calls = useFetch({ body: { data: [], total: 0, limit: 24, offset: 0 } });
        const perafly = await serverClient();
        await perafly.store.storefront();
        await perafly.store.products.list({ category: "bardak" });
        await perafly.store.products.get("mug");
        await perafly.store.categories();
        await perafly.store.quote({ lines: [{ product: "mug", quantity: 1 }] });
        await perafly.store.settings();
        await perafly.store.admin.products.list();
        await perafly.store.admin.orders.list();
        await perafly.extensions.list();
        await perafly.assistant.connections();
        expect(STORE_TAG).toBe("perafly:store");
        for (const call of calls.slice(0, 4)) {
            expect(call.init.next).toEqual({ tags: [CONTENT_TAG, STORE_TAG], revalidate: 60 });
            expect(call.init.cache).toBeUndefined();
            expect(call.headers.get("authorization")).toBe("Bearer pfk_secret");
        }
        for (const call of calls.slice(4)) {
            expect(call.init.next).toBeUndefined();
            expect(call.init.cache).toBe("no-store");
        }
        await (await serverClient({ revalidate: 0 })).store.storefront();
        await (await serverClient({ revalidate: 300 })).store.categories();
        expect(calls[10]!.init.cache).toBe("no-store");
        expect(calls[11]!.init.next).toEqual({ tags: [CONTENT_TAG, STORE_TAG], revalidate: 300 });
    });

    test("falls back to the publishable key; a missing project is a clear error", async () => {
        const calls = useFetch({ body: { data: [], nextCursor: null } });
        delete process.env.PERAFLY_SECRET_KEY;
        await (await serverClient()).collection("posts").list();
        expect(calls[0]!.headers.get("authorization")).toBe("Bearer pfp_publishable");
        delete process.env.PERAFLY_PROJECT_ID;
        await expect(serverClient()).rejects.toThrow(/PERAFLY_PROJECT_ID is not set/);
        await expect(serverClient({ project: "prj_other" })).resolves.toMatchObject({ project: "prj_other" });
    });

    test("Draft Mode: drafts with the preview token, nothing cached", async () => {
        headers.state.draft = true;
        headers.state.jar.set(PREVIEW_COOKIE, { name: PREVIEW_COOKIE, value: TOKEN });
        const calls = useFetch({ body: { data: [], nextCursor: null } });
        const perafly = await serverClient();
        expect(perafly.draft).toBe(true);
        await perafly.collection("posts").list();
        expect(calls[0]!.url.search).toBe("?draft=true");
        expect(calls[0]!.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
        expect(calls[0]!.init.cache).toBe("no-store");
        expect(calls[0]!.init.next).toBeUndefined();
    });

    test("Draft Mode without a usable cookie is the published view", async () => {
        headers.state.draft = true;
        const calls = useFetch({ body: { data: [], nextCursor: null } });
        expect((await serverClient()).draft).toBe(false);
        headers.state.jar.set(PREVIEW_COOKIE, { name: PREVIEW_COOKIE, value: "pfu_short" });
        const perafly = await serverClient();
        expect(perafly.draft).toBe(false);
        await perafly.collection("posts").list();
        expect(calls[0]!.headers.get("authorization")).toBe("Bearer pfk_secret");
        expect(calls[0]!.url.search).toBe("");
    });

    test("a preview whose session ended shows the published view instead of failing", async () => {
        headers.state.draft = true;
        headers.state.jar.set(PREVIEW_COOKIE, { name: PREVIEW_COOKIE, value: TOKEN });
        const calls = useFetch(problem(401, "unauthorized"), { body: { data: [{ id: "rec_1" }], nextCursor: null } }, problem(401, "unauthorized"));
        const perafly = await serverClient();
        expect((await perafly.collection("posts").list({ limit: 3 })).data).toEqual([{ id: "rec_1" }]);
        expect(calls.map((c) => [c.url.search, c.headers.get("authorization")])).toEqual([
            ["?limit=3&draft=true", `Bearer ${TOKEN}`],
            ["?limit=3", "Bearer pfk_secret"]
        ]);
        // A write is never retried with the key
        await expect(perafly.collection("posts").update("rec_1", {})).rejects.toMatchObject({ status: 401 });
        expect(calls).toHaveLength(3);
    });

    test("outside a request (build) it is the published view", async () => {
        headers.state.outsideRequest = true;
        expect((await serverClient()).draft).toBe(false);
        expect(headers.state.cookieReads).toBe(0);
    });
});

describe("revalidateHandler", () => {
    const body = JSON.stringify({ id: "hkd_1", type: "record.published", collection: "posts", record: { id: "rec_1", slug: "hello" } });
    const hook = async (signature: string | null, payload = body) =>
        new Request("https://site.test/api/perafly/revalidate", { method: "POST", body: payload, headers: signature ? { "Perafly-Signature": signature } : {} });
    const now = () => Math.floor(Date.now() / 1000);

    test("a signed hook revalidates the collection's tag at once", async () => {
        const response = await revalidateHandler()(await hook(await sign("pfw_hook", body, now())));
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ revalidated: true, tags: ["perafly:posts"], paths: [] });
        expect(cache.calls.tags).toEqual([{ tag: "perafly:posts", profile: { expire: 0 } }]);
    });

    test("`paths` and `onEvent` get the event", async () => {
        const seen: string[] = [];
        const handler = revalidateHandler({
            paths: (event) => ["/blog", `/blog/${String(event.record.slug)}`],
            onEvent: (event) => {
                seen.push(event.type);
            }
        });
        const response = await handler(await hook(await sign("pfw_hook", body, now())));
        expect((await response.json()).paths).toEqual(["/blog", "/blog/hello"]);
        expect(cache.calls.paths).toEqual(["/blog", "/blog/hello"]);
        expect(seen).toEqual(["record.published"]);
    });

    test("unsigned, wrongly signed, stale and malformed hooks change nothing", async () => {
        const handler = revalidateHandler();
        expect((await handler(await hook(null))).status).toBe(401);
        expect((await handler(await hook(await sign("pfw_other", body, now())))).status).toBe(401);
        expect((await handler(await hook(await sign("pfw_hook", body, now() - 3600)))).status).toBe(401);
        expect((await handler(await hook(await sign("pfw_hook", body, now()), `${body} `))).status).toBe(401);
        expect((await handler(await hook(await sign("pfw_hook", "[]", now()), "[]"))).status).toBe(400);
        expect(cache.calls.tags).toEqual([]);
    });

    test("the secret comes from the option or the environment; without one the handler refuses", async () => {
        delete process.env.PERAFLY_WEBHOOK_SECRET;
        const signed = await hook(await sign("pfw_explicit", body, now()));
        const refused = await revalidateHandler()(signed.clone());
        expect(refused.status).toBe(500);
        expect(await refused.json()).toEqual({ error: "webhook_secret_missing" });
        expect((await revalidateHandler({ secret: "pfw_explicit" })(signed)).status).toBe(200);
    });
});

describe("previewHandler", () => {
    const session = (kind: string) => ({ kind, expiresAt: "2026-12-07T23:00:00.000Z", user: null, role: null, grants: { content: {}, media: "none", users: false }, project: { id: "prj_demo", name: "demo", url: "https://demo.perafly.app", previewPath: "/api/perafly/preview" } });
    const open = (query: string, base = "https://site.test") => previewHandler()(new Request(`${base}/api/perafly/preview${query}`));

    test("a preview token turns Draft Mode on, keeps the token in a partitioned HttpOnly cookie and redirects in-site", async () => {
        const calls = useFetch({ body: session("preview") });
        const response = await open(`?token=${TOKEN}&to=${encodeURIComponent("/blog/hello?x=1#top")}`);
        expect(response.status).toBe(307);
        expect(response.headers.get("location")).toBe("/blog/hello?x=1#top");
        expect(response.headers.get("cache-control")).toBe("no-store");
        expect(response.headers.get("referrer-policy")).toBe("no-referrer");
        expect(calls[0]!.url.href).toBe("http://api.test/v1/projects/prj_demo/auth/me");
        expect(calls[0]!.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
        expect(headers.state.draft).toBe(true);
        const scope = { httpOnly: true, path: "/", secure: true, sameSite: "none", partitioned: true };
        expect(headers.state.sets).toEqual([
            { name: PREVIEW_COOKIE, value: TOKEN, expires: new Date("2026-12-07T23:00:00.000Z"), ...scope },
            { name: "__prerender_bypass", value: "bypass-id", ...scope }
        ]);
    });

    test("plain http (local development) uses Lax cookies", async () => {
        useFetch({ body: session("preview") });
        await open(`?token=${TOKEN}`, "http://localhost:3000");
        const scope = { httpOnly: true, path: "/", secure: false, sameSite: "lax" };
        expect(headers.state.sets.map(({ name, value, expires, ...rest }) => rest)).toEqual([scope, scope]);
        headers.reset();
        // Behind a proxy the forwarded protocol decides
        await previewHandler()(new Request(`http://internal:3000/api/perafly/preview?token=${TOKEN}`, { headers: { "x-forwarded-proto": "https, http" } }));
        expect(headers.state.sets[0]).toMatchObject({ secure: true, sameSite: "none", partitioned: true });
    });

    test("`to` never leaves the site", async () => {
        useFetch({ body: session("preview") });
        for (const to of ["https://evil.example/", "//evil.example", "/\\evil.example", "javascript:alert(1)", "blog", "/ok\nSet-Cookie: x=1", ""]) {
            const response = await open(`?token=${TOKEN}&to=${encodeURIComponent(to)}`);
            expect(response.headers.get("location")).toBe("/");
        }
        expect((await open(`?token=${TOKEN}`)).headers.get("location")).toBe("/");
    });

    test("a malformed token is refused without asking the API", async () => {
        const calls = useFetch({ body: session("preview") });
        for (const query of ["", "?token=", "?token=pfu_short", `?token=pfk_${"a".repeat(40)}`, `?token=${TOKEN}x`]) expect((await open(query)).status).toBe(401);
        expect(calls).toHaveLength(0);
        expect(headers.state.draft).toBe(false);
        expect(headers.state.sets).toEqual([]);
    });

    test("a sign-in token is refused: only the read-only preview kind opens a preview", async () => {
        useFetch({ body: session("user") }, { body: session("team") });
        expect((await open(`?token=${TOKEN}`)).status).toBe(403);
        expect((await open(`?token=${TOKEN}`)).status).toBe(403);
        expect(headers.state.draft).toBe(false);
        expect(headers.state.sets).toEqual([]);
    });

    test("an expired token is 401; an unreachable API is 502; neither sets anything", async () => {
        useFetch(problem(401, "unauthorized"), problem(403, "forbidden"), { status: 500, text: "boom" });
        expect((await open(`?token=${TOKEN}`)).status).toBe(401);
        expect((await open(`?token=${TOKEN}`)).status).toBe(401);
        expect((await open(`?token=${TOKEN}`)).status).toBe(502);
        expect(headers.state.draft).toBe(false);
        expect(headers.state.sets).toEqual([]);
    });

    test("the answer never repeats the token", async () => {
        useFetch(problem(401, "unauthorized"));
        const response = await open(`?token=${TOKEN}`);
        expect(await response.text()).not.toContain(TOKEN);
    });
});

describe("exitPreviewHandler", () => {
    test("ends the preview session, clears both cookies and redirects in-site", async () => {
        headers.state.draft = true;
        headers.state.jar.set(PREVIEW_COOKIE, { name: PREVIEW_COOKIE, value: TOKEN });
        const calls = useFetch({ status: 204 });
        const response = await exitPreviewHandler()(new Request("https://site.test/api/perafly/exit-preview?to=/blog"));
        expect(response.status).toBe(307);
        expect(response.headers.get("location")).toBe("/blog");
        expect(calls.map((c) => `${c.method} ${c.url.pathname} ${c.headers.get("authorization")}`)).toEqual([`POST /v1/projects/prj_demo/auth/logout Bearer ${TOKEN}`]);
        expect(headers.state.draft).toBe(false);
        const gone = { value: "", expires: new Date(0), httpOnly: true, path: "/", secure: true, sameSite: "none", partitioned: true };
        expect(headers.state.sets).toEqual([{ name: PREVIEW_COOKIE, ...gone }, { name: "__prerender_bypass", ...gone }]);
    });

    test("works with no preview open and when the API is unreachable", async () => {
        const calls = useFetch({ status: 500, text: "boom" });
        expect((await exitPreviewHandler()(new Request("http://localhost:3000/api/perafly/exit-preview"))).headers.get("location")).toBe("/");
        expect(calls).toHaveLength(0);
        headers.state.jar.set(PREVIEW_COOKIE, { name: PREVIEW_COOKIE, value: TOKEN });
        expect((await exitPreviewHandler()(new Request("http://localhost:3000/api/perafly/exit-preview"))).status).toBe(307);
        expect(calls).toHaveLength(1);
    });
});

describe("sitePath", () => {
    test("keeps a path on this site with its query and fragment", () => {
        expect(sitePath("/")).toBe("/");
        expect(sitePath("/blog/hello?x=1&y=2#top")).toBe("/blog/hello?x=1&y=2#top");
        expect(sitePath("/a/../b")).toBe("/b");
        expect(sitePath("/%2F%2Fevil.example")).toBe("/%2F%2Fevil.example");
    });

    test("anything else is `/`", () => {
        for (const bad of [null, undefined, "", "blog", "//evil.example", "/\\evil.example", "https://evil.example", "/a\tb", "/a\u0000b"]) expect(sitePath(bad)).toBe("/");
    });
});
