import { afterEach, describe, expect, test } from "vitest";
import { PeraflyError, createClient, isPeraflyError } from "../src/index";
import { fakeFetch, problem } from "./helpers";

const TOKEN = `pfu_${"a".repeat(40)}`;
const client = (fetch: typeof globalThis.fetch, extra: Partial<Parameters<typeof createClient>[0]> = {}) =>
    createClient({ project: "prj_demo", key: "pfp_publishable", baseUrl: "http://api.test/", fetch, ...extra });

describe("requests", () => {
    test("list: filter, sort, limit and cursor become the API's query", async () => {
        const { fetch, calls } = fakeFetch({ body: { data: [{ id: "rec_1" }], nextCursor: "c2" } });
        const page = await client(fetch).collection("posts").list({
            filter: { slug: "hello world", views: { gte: 10, lt: 20 }, tag: { in: ["a", "b"] }, draft: false },
            sort: ["-createdAt", "title"], limit: 5, cursor: "c1"
        });
        expect(page).toEqual({ data: [{ id: "rec_1" }], nextCursor: "c2" });
        const { url, method, headers } = calls[0]!;
        expect(method).toBe("GET");
        expect(url.origin + url.pathname).toBe("http://api.test/v1/projects/prj_demo/data/posts");
        expect(Object.fromEntries(url.searchParams)).toEqual({
            "filter[slug]": "hello world", "filter[views][gte]": "10", "filter[views][lt]": "20", "filter[tag][in]": "a,b", "filter[draft]": "false",
            sort: "-createdAt,title", limit: "5", cursor: "c1"
        });
        expect(headers.get("authorization")).toBe("Bearer pfp_publishable");
        expect(headers.get("content-type")).toBeNull();
    });

    test("path segments are encoded; an empty one is refused before any request", async () => {
        const { fetch, calls } = fakeFetch({ body: { id: "rec_1" } });
        await client(fetch).collection("posts").get("rec/../x");
        expect(calls[0]!.url.pathname).toBe("/v1/projects/prj_demo/data/posts/rec%2F..%2Fx");
        expect(() => client(fetch).collection("")).toThrow(/collection is required/);
        expect(() => createClient({ project: "" })).toThrow(/project is required/);
        await expect(async () => client(fetch).collection("posts").get("")).rejects.toThrow(/record is required/);
        expect(calls).toHaveLength(1);
    });

    test("writes send JSON; `publish` is a query flag", async () => {
        const { fetch, calls } = fakeFetch({ status: 201, body: { id: "rec_1", _status: "published" } }, { body: { id: "rec_1" } }, { status: 204 });
        const posts = client(fetch).collection<{ title: string; body?: string }>("posts");
        await posts.create({ title: "Hi" }, { publish: true });
        await posts.update("rec_1", { body: null });
        await expect(posts.delete("rec_1")).resolves.toBeUndefined();
        expect(calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`)).toEqual([
            "POST /v1/projects/prj_demo/data/posts?publish=true",
            "PATCH /v1/projects/prj_demo/data/posts/rec_1",
            "DELETE /v1/projects/prj_demo/data/posts/rec_1"
        ]);
        expect(calls[0]!.body).toEqual({ title: "Hi" });
        expect(calls[0]!.headers.get("content-type")).toBe("application/json");
        expect(calls[1]!.body).toEqual({ body: null });
    });

    test("single collection: the record is `single`", async () => {
        const { fetch, calls } = fakeFetch({ body: { id: "rec_1" } }, { body: { id: "rec_1" } }, { body: { id: "rec_1" } }, { body: { data: [{ id: "rev_1" }] } }, { body: { id: "rec_1" } });
        const home = client(fetch).single("home");
        await home.get();
        await home.save({ title: "Home" }, { publish: true });
        await home.publish();
        expect(await home.revisions()).toEqual([{ id: "rev_1" }]);
        await home.restore("rev_1");
        expect(calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`)).toEqual([
            "GET /v1/projects/prj_demo/data/home/single",
            "PATCH /v1/projects/prj_demo/data/home/single?publish=true",
            "POST /v1/projects/prj_demo/data/home/single/publish",
            "GET /v1/projects/prj_demo/data/home/single/revisions",
            "POST /v1/projects/prj_demo/data/home/single/revisions/rev_1/restore"
        ]);
    });

    test("a missing record is `null`; any other error is thrown", async () => {
        const { fetch } = fakeFetch(problem(404, "record_not_found"), problem(404, "collection_not_found"), problem(404, "record_not_found"));
        const perafly = client(fetch);
        expect(await perafly.collection("posts").get("rec_x")).toBeNull();
        await expect(perafly.collection("nope").get("rec_x")).rejects.toMatchObject({ code: "collection_not_found", status: 404 });
        expect(await perafly.single("home").get()).toBeNull();
    });

    test("first() asks for one record; all() follows cursors up to `max`", async () => {
        const { fetch, calls } = fakeFetch(
            { body: { data: [], nextCursor: null } },
            { body: { data: [{ id: "rec_1" }, { id: "rec_2" }], nextCursor: "c2" } },
            { body: { data: [{ id: "rec_3" }], nextCursor: "c3" } }
        );
        const posts = client(fetch).collection("posts");
        expect(await posts.first({ filter: { slug: "x" } })).toBeNull();
        expect(calls[0]!.url.searchParams.get("limit")).toBe("1");
        const all = await posts.all({ sort: "title", max: 3 });
        expect(all.map((r) => r.id)).toEqual(["rec_1", "rec_2", "rec_3"]);
        expect(calls.slice(1).map((c) => [c.url.searchParams.get("limit"), c.url.searchParams.get("cursor")])).toEqual([["3", null], ["1", "c2"]]);
    });
});

describe("draft view", () => {
    test("the client's default and the per-call option decide `?draft=true`", async () => {
        const { fetch, calls } = fakeFetch({ body: { data: [], nextCursor: null } });
        const drafts = client(fetch, { draft: true, token: TOKEN });
        expect(drafts.draft).toBe(true);
        await drafts.collection("posts").list();
        await drafts.collection("posts").list({}, { draft: false });
        await client(fetch).collection("posts").get("rec_1", { draft: true });
        await client(fetch).collection("posts").list();
        expect(calls.map((c) => c.url.searchParams.get("draft"))).toEqual(["true", null, "true", null]);
        // Writes answer with the draft view on their own: no flag
        await drafts.collection("posts").update("rec_1", {});
        expect(calls[4]!.url.search).toBe("");
    });
});

describe("credentials", () => {
    test("a site session token wins over the key; a function is asked on every request", async () => {
        const { fetch, calls } = fakeFetch({ body: { data: [] } });
        let current: string | null = TOKEN;
        const perafly = client(fetch, { token: () => current });
        await perafly.collections.list();
        current = null;
        await perafly.collections.list();
        await client(fetch, { key: undefined }).collections.list();
        expect(calls.map((c) => c.headers.get("authorization"))).toEqual([`Bearer ${TOKEN}`, "Bearer pfp_publishable", null]);
    });

    test("sign-in endpoints carry no credential, not even one set in shared options", async () => {
        const { fetch, calls } = fakeFetch({ body: { token: TOKEN, kind: "user" } }, { status: 202 }, { body: { token: TOKEN } });
        const perafly = client(fetch, { key: "pfk_secret", init: { headers: { Authorization: "Bearer leaked", "X-Trace": "1" } } });
        const session = await perafly.auth.login("ada@example.com", "password1");
        expect(session.token).toBe(TOKEN);
        await expect(perafly.auth.forgotPassword("ada@example.com")).resolves.toBeUndefined();
        await perafly.auth.setPassword({ token: "pfi_x", password: "password1" });
        for (const call of calls) {
            expect(call.headers.get("authorization")).toBeNull();
            expect(call.headers.get("x-trace")).toBe("1");
            expect(call.init.cache).toBe("no-store");
        }
        expect(calls[0]!.body).toEqual({ email: "ada@example.com", password: "password1" });
    });

    test("withToken keeps the project and settings", async () => {
        const { fetch, calls } = fakeFetch({ body: { kind: "user" } });
        await client(fetch).withToken(TOKEN).auth.me();
        expect(calls[0]!.url.href).toBe("http://api.test/v1/projects/prj_demo/auth/me");
        expect(calls[0]!.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    });

    describe("in a browser", () => {
        afterEach(() => {
            Reflect.deleteProperty(globalThis, "window");
            Reflect.deleteProperty(globalThis, "document");
        });

        test("the secret key is refused; the publishable key and a token are fine", () => {
            Object.assign(globalThis, { window: {}, document: {} });
            expect(() => createClient({ project: "prj_demo", key: "pfk_secret" })).toThrow(/must stay on the server/);
            expect(() => createClient({ project: "prj_demo", key: "pfp_publishable" })).not.toThrow();
            expect(() => createClient({ project: "prj_demo", token: TOKEN })).not.toThrow();
        });
    });
});

describe("errors", () => {
    test("the API's problem becomes a PeraflyError", async () => {
        const { fetch } = fakeFetch(
            problem(400, "validation_error", { field: "sections[0].type", detail: "Unknown block" }),
            { ...problem(429, "rate_limited"), headers: { "Retry-After": "42" } }
        );
        const posts = client(fetch).collection("posts");
        const error = await posts.create({}).catch((e: unknown) => e);
        expect(error).toBeInstanceOf(PeraflyError);
        expect(error).toMatchObject({ name: "PeraflyError", status: 400, code: "validation_error", field: "sections[0].type", detail: "Unknown block", requestId: "req_test" });
        expect((error as PeraflyError).message).toBe("validation_error: Unknown block");
        expect(isPeraflyError(error, "validation_error")).toBe(true);
        expect(isPeraflyError(error, "forbidden")).toBe(false);
        expect(isPeraflyError(new Error("x"))).toBe(false);
        await expect(posts.create({})).rejects.toMatchObject({ code: "rate_limited", retryAfter: 42 });
    });

    test("an answer that is not the API's keeps its status; no answer is `network_error`", async () => {
        const { fetch } = fakeFetch({ status: 502, text: "<html>Bad gateway</html>" }, { status: 200, text: "<html>Sign in to Wi-Fi</html>" });
        const posts = client(fetch).collection("posts");
        await expect(posts.list()).rejects.toMatchObject({ status: 502, code: "http_error" });
        await expect(posts.list()).rejects.toMatchObject({ status: 200, code: "invalid_response" });
        const offline = (async () => {
            throw new TypeError("fetch failed");
        }) as typeof globalThis.fetch;
        const error = await client(offline).collection("posts").list().catch((e: unknown) => e);
        expect(error).toMatchObject({ status: 0, code: "network_error", detail: "fetch failed" });
        expect((error as PeraflyError).cause).toBeInstanceOf(TypeError);
    });
});

describe("fetch options", () => {
    test("shared options come first; tags add up; an explicit no-store drops shared caching", async () => {
        const { fetch, calls } = fakeFetch({ body: { data: [], nextCursor: null } });
        const seen: unknown[] = [];
        const perafly = client(fetch, {
            init: (request) => {
                seen.push(request);
                return { next: { tags: ["all"], revalidate: 60 } };
            }
        });
        await perafly.collection("posts").list({}, { init: { next: { tags: ["mine", "all"] } } });
        await perafly.collection("posts").revisions("rec_1");
        await perafly.collection("posts").get("rec_1", { draft: true, init: { cache: "no-store" } });
        expect(calls[0]!.init.next).toEqual({ tags: ["all", "mine"], revalidate: 60 });
        expect(calls[1]!.init.next).toBeUndefined();
        expect(calls[1]!.init.cache).toBe("no-store");
        expect(calls[2]!.init.next).toBeUndefined();
        expect(seen).toEqual([
            { method: "GET", path: "/data/posts", collection: "posts", draft: false },
            { method: "GET", path: "/data/posts/rec_1/revisions", collection: "posts", draft: false },
            { method: "GET", path: "/data/posts/rec_1", collection: "posts", draft: true }
        ]);
    });
});

describe("users, roles and media", () => {
    test("paths and envelopes", async () => {
        const { fetch, calls } = fakeFetch(
            { body: { data: [{ id: "usr_1" }] } }, { status: 201, body: { user: { id: "usr_2" }, setPasswordUrl: "https://x/set?token=pfi_1" } },
            { body: { id: "usr_2" } }, { status: 201, body: { setPasswordUrl: "u", expiresAt: "t" } }, { status: 204 },
            { body: { data: [{ id: "rol_1" }] } }, { body: { id: "rol_1" } }, { status: 204 }
        );
        const perafly = client(fetch, { token: TOKEN });
        expect(await perafly.users.list()).toEqual([{ id: "usr_1" }]);
        expect((await perafly.users.create({ email: "a@b.co", role: "editor" })).setPasswordUrl).toContain("pfi_1");
        await perafly.users.update("usr_2", { disabled: true });
        await perafly.users.passwordLink("usr_2");
        await perafly.users.delete("usr_2");
        expect(await perafly.roles.list()).toEqual([{ id: "rol_1" }]);
        await perafly.roles.update("editor", { grants: { media: "read" } });
        await perafly.roles.delete("rol_1");
        expect(calls.map((c) => `${c.method} ${c.url.pathname}`)).toEqual([
            "GET /v1/projects/prj_demo/users", "POST /v1/projects/prj_demo/users", "PATCH /v1/projects/prj_demo/users/usr_2",
            "POST /v1/projects/prj_demo/users/usr_2/password-link", "DELETE /v1/projects/prj_demo/users/usr_2",
            "GET /v1/projects/prj_demo/roles", "PATCH /v1/projects/prj_demo/roles/editor", "DELETE /v1/projects/prj_demo/roles/rol_1"
        ]);
        expect(calls.every((c) => c.init.cache === "no-store")).toBe(true);
    });

    test("store: checkout with the key, order view without it, fulfil", async () => {
        const { fetch, calls } = fakeFetch(
            { status: 201, body: { order: { id: "rec_1", token: "pfv_x" }, paymentUrl: "https://pay.example/s/1" } },
            { body: { id: "rec_1", status: "paid" } },
            { body: { id: "rec_1", status: "fulfilled" } },
            { body: { currency: "EUR" } }
        );
        const perafly = client(fetch, { token: TOKEN });
        const out = await perafly.store.checkout({ lines: [{ product: "rec_a", quantity: 1 }], email: "a@b.co", name: "A", shippingAddress: { line1: "x", city: "y" } });
        expect(out.paymentUrl).toBe("https://pay.example/s/1");
        expect((await perafly.store.order("rec_1", "pfv_x")).status).toBe("paid");
        await perafly.store.fulfill("rec_1", { trackingNumber: "1" });
        await perafly.store.updateSettings({ currency: "EUR" });
        expect(calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`)).toEqual([
            "POST /v1/projects/prj_demo/store/checkout", "GET /v1/projects/prj_demo/store/orders/rec_1?token=pfv_x", "POST /v1/projects/prj_demo/store/orders/rec_1/fulfill",
            "PATCH /v1/projects/prj_demo/store/settings"
        ]);
        // Sipariş görünümü kimlik göndermez: belirteç yeter
        expect(calls[1]!.headers.get("authorization")).toBeNull();
        expect(calls[0]!.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    });

    test("store: the 0.2.0 calls keep their paths and bodies", async () => {
        const { fetch, calls } = fakeFetch({ body: {} });
        const perafly = client(fetch, { token: TOKEN });
        await perafly.store.checkout({ lines: [{ product: "rec_a", quantity: 1 }], email: "a@b.co", name: "A", shippingAddress: { line1: "x", city: "y" }, discountCode: "YAZ", locale: "tr" });
        await perafly.store.settings();
        await perafly.store.updateSettings({ shipping: { flatMinor: 4990, freeAboveMinor: 50000 }, orderEmail: null });
        await perafly.store.fulfill("rec_1");
        expect(calls.map((c) => `${c.method} ${c.url.pathname}`)).toEqual([
            "POST /v1/projects/prj_demo/store/checkout", "GET /v1/projects/prj_demo/store/settings", "PATCH /v1/projects/prj_demo/store/settings",
            "POST /v1/projects/prj_demo/store/orders/rec_1/fulfill"
        ]);
        expect(calls[0]!.body).toEqual({ lines: [{ product: "rec_a", quantity: 1 }], email: "a@b.co", name: "A", shippingAddress: { line1: "x", city: "y" }, discountCode: "YAZ", locale: "tr" });
        expect(calls[2]!.body).toEqual({ shipping: { flatMinor: 4990, freeAboveMinor: 50000 }, orderEmail: null });
        expect(calls[3]!.body).toEqual({});
    });

    test("store.products.get: a product that is not on sale is null; any other answer is still an error", async () => {
        const gone = { status: 404, body: { type: "https://perafly.com/docs/errors/not_found", title: "Not found", status: 404, code: "not_found" } };
        const closed = { status: 409, body: { type: "https://perafly.com/docs/errors/store_not_set_up", title: "The store is not set up", status: 409, code: "store_not_set_up" } };
        const { fetch } = fakeFetch(gone, closed);
        const store = client(fetch).store;
        expect(await store.products.get("yok")).toBeNull();
        await expect(store.products.get("yok")).rejects.toMatchObject({ code: "store_not_set_up", status: 409 });
    });

    test("store: storefront, catalogue and categories read with the key and are not marked no-store", async () => {
        const page = { data: [{ id: "prd_1" }], total: 30, limit: 2, offset: 4 };
        const { fetch, calls } = fakeFetch({ body: { ready: true } }, { body: page }, { body: { id: "prd_1" } }, { body: { data: [{ id: "cat_1" }] } });
        const store = client(fetch).store;
        expect((await store.storefront()).ready).toBe(true);
        expect(await store.products.list({ q: "çay", category: "bardak", ids: ["prd_1", "prd_2"], onSale: true, featured: false, sort: "price", limit: 2, offset: 4 })).toEqual(page);
        await store.products.get("çay-bardağı");
        expect(await store.categories()).toEqual([{ id: "cat_1" }]);
        expect(calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`)).toEqual([
            "GET /v1/projects/prj_demo/store/storefront",
            "GET /v1/projects/prj_demo/store/catalog/products?q=%C3%A7ay&category=bardak&ids=prd_1%2Cprd_2&onSale=true&featured=false&sort=price&limit=2&offset=4",
            "GET /v1/projects/prj_demo/store/catalog/products/%C3%A7ay-barda%C4%9F%C4%B1",
            "GET /v1/projects/prj_demo/store/catalog/categories"
        ]);
        expect(calls.every((c) => c.headers.get("authorization") === "Bearer pfp_publishable")).toBe(true);
        expect(calls.every((c) => c.init.cache === undefined)).toBe(true);
    });

    test("store: quote, checkout with variants, setup; never cached", async () => {
        const { fetch, calls } = fakeFetch({ body: { canCheckout: true, totalMinor: 1000 } }, { status: 201, body: { order: { id: "ord_1" }, paymentUrl: "https://pay.example/s/1", expiresAt: "t" } }, { body: { created: ["settings"], existing: [] } });
        const store = client(fetch).store;
        const lines = [{ product: "prd_a", variant: "var_m", quantity: 2 }];
        expect((await store.quote({ lines, country: "TR", discountCode: "YAZ" })).canCheckout).toBe(true);
        await store.checkout({ lines, email: "a@b.co", name: "A", shippingOption: "pickup", acceptPolicies: true, expectedTotalMinor: 1000 });
        await store.setup();
        expect(calls.map((c) => `${c.method} ${c.url.pathname}`)).toEqual(["POST /v1/projects/prj_demo/store/quote", "POST /v1/projects/prj_demo/store/checkout", "POST /v1/projects/prj_demo/store/setup"]);
        expect(calls[0]!.body).toEqual({ lines, country: "TR", discountCode: "YAZ" });
        expect(calls[1]!.body).toMatchObject({ lines, shippingOption: "pickup", expectedTotalMinor: 1000 });
        expect(calls.every((c) => c.init.cache === "no-store")).toBe(true);
    });

    test("store: the order view sends no credential, even from a signed-in client", async () => {
        const { fetch, calls } = fakeFetch({ body: { id: "ord_1", paymentStatus: "paid" } });
        expect((await client(fetch, { token: TOKEN }).store.order("ord_1", "pfv_x")).paymentStatus).toBe("paid");
        expect(`${calls[0]!.method} ${calls[0]!.url.pathname}${calls[0]!.url.search}`).toBe("GET /v1/projects/prj_demo/store/orders/ord_1?token=pfv_x");
        expect(calls[0]!.headers.get("authorization")).toBeNull();
        expect(calls[0]!.init.cache).toBe("no-store");
    });

    test("store admin: products, stock, bulk, import and export", async () => {
        const { fetch, calls } = fakeFetch({ body: { data: [], total: 0, limit: 50, offset: 0 } }, { body: {} });
        const products = client(fetch, { token: TOKEN }).store.admin.products;
        expect(await products.list({ visibility: ["public", "scheduled"], type: "physical", category: ["cat_1", "cat_2"], tag: [], stock: "low", sort: "-stock" })).toEqual({ data: [], total: 0, limit: 50, offset: 0 });
        await products.get("prd_1");
        await products.create({ name: "Mug", priceMinor: 25000, stock: 10 });
        await products.update("prd_1", { optionNames: ["Renk"], variants: [{ id: "var_1", options: { Renk: "Mavi" } }, { options: { Renk: "Yeşil" }, priceMinor: 26000 }] });
        await products.delete("prd_1");
        await products.duplicate("prd_1");
        await products.adjustStock("prd_1", { variant: "var_1", set: 4, expected: 5 });
        await products.bulk({ action: "add_tags", ids: ["prd_1"], tags: ["yeni"] });
        await products.import({ csv: "slug\nmug", dryRun: true });
        await products.export();
        expect(calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`)).toEqual([
            "GET /v1/projects/prj_demo/store/products?visibility=public%2Cscheduled&type=physical&category=cat_1%2Ccat_2&stock=low&sort=-stock",
            "GET /v1/projects/prj_demo/store/products/prd_1", "POST /v1/projects/prj_demo/store/products", "PATCH /v1/projects/prj_demo/store/products/prd_1",
            "DELETE /v1/projects/prj_demo/store/products/prd_1", "POST /v1/projects/prj_demo/store/products/prd_1/duplicate",
            "POST /v1/projects/prj_demo/store/products/prd_1/stock", "POST /v1/projects/prj_demo/store/products/bulk",
            "POST /v1/projects/prj_demo/store/products/import", "POST /v1/projects/prj_demo/store/products/export"
        ]);
        expect(calls[6]!.body).toEqual({ variant: "var_1", set: 4, expected: 5 });
        expect(calls[9]!.body).toEqual({});
        expect(calls.every((c) => c.init.cache === "no-store" && c.headers.get("authorization") === `Bearer ${TOKEN}`)).toBe(true);
    });

    test("store admin: summary, categories, tags, discounts and customers", async () => {
        const { fetch, calls } = fakeFetch(
            { body: { setUp: true } }, { body: { data: [{ id: "cat_1" }] } }, { body: {} }, { body: {} }, { status: 204 },
            { body: { data: [{ tag: "yeni", count: 2 }] } }, { body: { data: [], total: 0, limit: 10, offset: 0 } }, { body: {} }
        );
        const admin = client(fetch, { token: TOKEN }).store.admin;
        expect((await admin.summary()).setUp).toBe(true);
        expect(await admin.categories.list()).toEqual([{ id: "cat_1" }]);
        await admin.categories.create({ name: "Bardak", parentId: null });
        await admin.categories.update("cat_1", { position: 2 });
        await admin.categories.delete("cat_1");
        expect(await admin.tags()).toEqual([{ tag: "yeni", count: 2 }]);
        await admin.discounts.list({ status: "active", automatic: false, limit: 10 });
        await admin.discounts.get("dsc_1");
        await admin.discounts.create({ name: "Yaz", code: "YAZ", kind: "percent", value: 10 });
        await admin.discounts.update("dsc_1", { enabled: false });
        await admin.discounts.delete("dsc_1");
        await admin.customers.list({ q: "ayşe", marketing: true, sort: "-spent", offset: 50 });
        await admin.customers.get("cus_1");
        await admin.customers.update("cus_1", { tags: ["vip"], note: null });
        expect(calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`)).toEqual([
            "GET /v1/projects/prj_demo/store/summary", "GET /v1/projects/prj_demo/store/categories", "POST /v1/projects/prj_demo/store/categories",
            "PATCH /v1/projects/prj_demo/store/categories/cat_1", "DELETE /v1/projects/prj_demo/store/categories/cat_1", "GET /v1/projects/prj_demo/store/tags",
            "GET /v1/projects/prj_demo/store/discounts?status=active&automatic=false&limit=10", "GET /v1/projects/prj_demo/store/discounts/dsc_1",
            "POST /v1/projects/prj_demo/store/discounts", "PATCH /v1/projects/prj_demo/store/discounts/dsc_1", "DELETE /v1/projects/prj_demo/store/discounts/dsc_1",
            "GET /v1/projects/prj_demo/store/customers?q=ay%C5%9Fe&marketing=true&sort=-spent&offset=50", "GET /v1/projects/prj_demo/store/customers/cus_1",
            "PATCH /v1/projects/prj_demo/store/customers/cus_1"
        ]);
        expect(calls.every((c) => c.init.cache === "no-store")).toBe(true);
    });

    test("store admin: orders; refund and paid cancel carry the Idempotency-Key", async () => {
        const { fetch, calls } = fakeFetch({ body: { data: [], total: 0, limit: 50, offset: 0 } }, { body: { id: "ord_1" } });
        const orders = client(fetch, { token: TOKEN }).store.admin.orders;
        await orders.list({ view: "unfulfilled", paymentStatus: ["paid", "partially_refunded"], status: "paid", attention: true, from: "2026-12-01T00:00:00Z" });
        await orders.get("ord_1");
        await orders.fulfill("ord_1", { lines: [{ line: "l1", quantity: 1 }], carrier: "Kargo", notify: false });
        await orders.cancel("ord_1");
        await orders.cancel("ord_1", { reason: "Müşteri vazgeçti", restock: true }, { idempotencyKey: "cancel-ord_1-1" });
        await orders.refund("ord_1", { amountMinor: 1500, restock: [{ line: "l1", quantity: 1 }] }, { idempotencyKey: "refund-ord_1-1" });
        await orders.note("ord_1", "Aradı");
        await orders.export({ view: "fulfilled" });
        expect(calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`)).toEqual([
            "GET /v1/projects/prj_demo/store/orders?view=unfulfilled&paymentStatus=paid%2Cpartially_refunded&status=paid&attention=true&from=2026-12-01T00%3A00%3A00Z",
            "GET /v1/projects/prj_demo/store/orders/ord_1/details", "POST /v1/projects/prj_demo/store/orders/ord_1/fulfill",
            "POST /v1/projects/prj_demo/store/orders/ord_1/cancel", "POST /v1/projects/prj_demo/store/orders/ord_1/cancel",
            "POST /v1/projects/prj_demo/store/orders/ord_1/refund", "POST /v1/projects/prj_demo/store/orders/ord_1/notes", "POST /v1/projects/prj_demo/store/orders/export"
        ]);
        expect(calls.map((c) => c.headers.get("idempotency-key"))).toEqual([null, null, null, null, "cancel-ord_1-1", "refund-ord_1-1", null, null]);
        expect(calls[3]!.body).toEqual({});
        expect(calls[6]!.body).toEqual({ text: "Aradı" });
        expect(calls.every((c) => c.init.cache === "no-store" && c.headers.get("authorization") === `Bearer ${TOKEN}`)).toBe(true);
    });

    test("store admin: a refund without a usable Idempotency-Key is refused before any request", async () => {
        const { fetch, calls } = fakeFetch({ body: {} });
        const orders = client(fetch, { token: TOKEN }).store.admin.orders;
        await expect(orders.refund("ord_1", {}, { idempotencyKey: "" })).rejects.toThrow(/idempotencyKey/);
        await expect(orders.refund("ord_1", {}, undefined as never)).rejects.toThrow(/idempotencyKey/);
        await expect(orders.cancel("ord_1", {}, { idempotencyKey: "short" })).rejects.toThrow(/idempotencyKey/);
        await expect(async () => orders.get("")).rejects.toThrow(/order is required/);
        expect(calls).toHaveLength(0);
    });

    test("store errors come through with their extras", async () => {
        const { fetch } = fakeFetch(problem(409, "store_cart_invalid", { errors: [{ index: 1, product: "prd_b", variant: null, code: "variant_required" }] }));
        const error = await client(fetch).store.checkout({ lines: [{ product: "prd_b", quantity: 1 }], email: "a@b.co", name: "A" }).catch((e: unknown) => e);
        expect(isPeraflyError(error, "store_cart_invalid")).toBe(true);
        expect((error as PeraflyError).problem).toMatchObject({ errors: [{ code: "variant_required" }] });
    });

    test("extensions and assistant connections", async () => {
        const { fetch, calls } = fakeFetch(
            { body: { data: [{ slug: "webhooks" }] } }, { body: { slug: "webhooks" } }, { body: { slug: "webhooks", secret: "pfw_once" } }, { body: { ok: true, message: null } },
            { body: { data: [{ id: "d1" }], total: 41, limit: 20, offset: 40 } }, { status: 204 }, { body: { url: "https://api.test/mcp/sites/prj_demo", enabled: true, data: [] } }, { status: 204 }
        );
        const perafly = client(fetch, { token: TOKEN });
        expect(await perafly.extensions.list()).toEqual([{ slug: "webhooks" }]);
        await perafly.extensions.get("webhooks");
        expect((await perafly.extensions.connect("webhooks", { url: "https://shop.example/hook", events: ["order.paid"] })).secret).toBe("pfw_once");
        await perafly.extensions.action("webhooks", "rotate-secret");
        expect(await perafly.extensions.deliveries("webhooks", { limit: 20, offset: 40 })).toEqual({ data: [{ id: "d1" }], total: 41, limit: 20, offset: 40 });
        await perafly.extensions.disconnect("webhooks");
        expect((await perafly.assistant.connections()).url).toBe("https://api.test/mcp/sites/prj_demo");
        await perafly.assistant.revoke("sac_1");
        expect(calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`)).toEqual([
            "GET /v1/projects/prj_demo/extensions", "GET /v1/projects/prj_demo/extensions/webhooks", "PUT /v1/projects/prj_demo/extensions/webhooks",
            "POST /v1/projects/prj_demo/extensions/webhooks/actions/rotate-secret", "GET /v1/projects/prj_demo/extensions/webhooks/deliveries?limit=20&offset=40",
            "DELETE /v1/projects/prj_demo/extensions/webhooks", "GET /v1/projects/prj_demo/assistant/connections", "DELETE /v1/projects/prj_demo/assistant/connections/sac_1"
        ]);
        expect(calls[2]!.body).toEqual({ settings: { url: "https://shop.example/hook", events: ["order.paid"] } });
        expect(calls.every((c) => c.init.cache === "no-store")).toBe(true);
    });

    test("traffic summary: range in the query, never cached", async () => {
        const { fetch, calls } = fakeFetch({ body: { range: "30d", measured: true, pageViews: 3 } }, { body: { range: "7d" } });
        const perafly = client(fetch, { token: TOKEN });
        expect((await perafly.analytics()).pageViews).toBe(3);
        await perafly.analytics({ range: "7d" });
        expect(calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`)).toEqual(["GET /v1/projects/prj_demo/analytics", "GET /v1/projects/prj_demo/analytics?range=7d"]);
        expect(calls.every((c) => c.init.cache === "no-store")).toBe(true);
    });

    test("upload: a ticket, then the bytes to the signed address without a credential", async () => {
        const { fetch, calls } = fakeFetch(
            { status: 201, body: { uploadUrl: "http://api.test/v1/storage-uploads/signed", method: "PUT", expiresAt: "t" } },
            { body: { path: "public/a.txt", size: 5, contentType: "text/plain", url: "https://x/_files/a.txt" } }
        );
        const object = await client(fetch, { token: TOKEN }).media.upload("public/a.txt", "héllo", { contentType: "text/plain" });
        expect(object.url).toBe("https://x/_files/a.txt");
        // "héllo" is six bytes in UTF-8
        expect(calls[0]!.body).toEqual({ path: "public/a.txt", size: 6, contentType: "text/plain" });
        expect(calls[1]!.method).toBe("PUT");
        expect(calls[1]!.url.href).toBe("http://api.test/v1/storage-uploads/signed");
        expect(calls[1]!.headers.get("authorization")).toBeNull();
        expect(calls[1]!.headers.get("content-type")).toBe("text/plain");
        expect((calls[1]!.body as Blob).size).toBe(6);
    });

    test("upload: a view covers only its own bytes; a failed upload is an error", async () => {
        const { fetch, calls } = fakeFetch({ status: 201, body: { uploadUrl: "http://api.test/v1/storage-uploads/s", method: "PUT" } }, problem(413, "file_too_large", { limit: 10 }));
        const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]).subarray(2, 5);
        await expect(client(fetch, { token: TOKEN }).media.upload("public/b.bin", bytes)).rejects.toMatchObject({ code: "file_too_large", status: 413 });
        expect(calls[0]!.body).toEqual({ path: "public/b.bin", size: 3 });
        expect([...new Uint8Array(await (calls[1]!.body as Blob).arrayBuffer())]).toEqual([3, 4, 5]);
    });

    test("list, file, move and delete", async () => {
        const { fetch, calls } = fakeFetch({ body: { data: [], folders: [], nextCursor: null, usage: { bytes: 0, limit: 1 } } }, { body: {} }, { body: { moved: 1 } }, { body: { deleted: 2 } });
        const media = client(fetch, { token: TOKEN }).media;
        await media.list({ prefix: "public/images/", limit: 10 });
        await media.file("public/a b.png");
        await media.move({ from: "public/a.png", to: "public/b.png", overwrite: true });
        expect(await media.delete({ prefix: "public/old/" })).toEqual({ deleted: 2 });
        expect(calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`)).toEqual([
            "GET /v1/projects/prj_demo/storage?prefix=public%2Fimages%2F&limit=10",
            "GET /v1/projects/prj_demo/storage/file?path=public%2Fa%20b.png",
            "POST /v1/projects/prj_demo/storage/move",
            "DELETE /v1/projects/prj_demo/storage?prefix=public%2Fold%2F"
        ]);
    });
});
