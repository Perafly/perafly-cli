/**
 * Faz 12: içerik komutları sahte fetch ile (gerçek ağ ve anahtar zinciri yok): taslak ve yayın sorguları, sürüm
 * geçmişi, içerik şeması dosyası (`data apply`: sıra, birbirini gösteren koleksiyonlar, --dry-run, hiçbir şey silinmez),
 * site kullanıcıları (parola bağlantısı `--json`'a ve ajan kipine hiç girmez), roller (izinler her zaman tam nesne
 * gider), Stüdyo adresi, karartma ve yerel MCP sınıflandırması.
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Writable } from "node:stream";
import { Ajv2020 } from "ajv/dist/2020.js";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { run } from "../src/cli.js";
import { redact, redactDeep, REDACTED } from "../src/auth/redact.js";
import { setKeyringLoaderForTests } from "../src/auth/store.js";
import { assertNoSecretInArgv } from "../src/auth/token.js";
import { parseContentSchema } from "../src/commands/data.js";
import { shellArg } from "../src/commands/shared.js";
import { localOrigin, parseContentFlags } from "../src/commands/site.js";
import { HIDDEN_OPERATIONS, OPERATION_PERMISSION, operationSpecs } from "../src/mcp/tools.js";
import contentSchema from "../schemas/content.json" with { type: "json" };

const API = "https://api.perafly.test";
const KEY = `pfa_${"A1b2C3d4".repeat(4)}`;
const PFI = `pfi_${"I1n2V3t4E5".repeat(4)}`;
const PFU = `pfu_${"U1s2E3r4S5".repeat(4)}`;
const LINK = `https://perafly.test/studio/prj_abcdefghjkmnpqrstvwxyz01/set-password?token=${PFI}`;
const STUDIO = "https://perafly.test/studio/prj_abcdefghjkmnpqrstvwxyz01?team=tm_1";

class Sink extends Writable {
    text = "";
    isTTY = false;
    override _write(chunk: any, _e: string, cb: () => void) {
        this.text += chunk.toString();
        cb();
    }
}

interface Call { method: string; path: string; query: URLSearchParams; headers: Record<string, string>; body: any }
type Reply = { status: number; json?: unknown } | undefined;
type Handler = (c: Call) => Reply;

let home: string;
let dir: string;
let calls: Call[];
let opened: string[];
const savedHome = process.env.PERAFLY_HOME;

const fakeFetch = (handler: Handler) => (async (input: any, init: any = {}) => {
    const url = new URL(String(input));
    const body = typeof init.body === "string" ? JSON.parse(init.body) : init.body;
    const call: Call = { method: init.method ?? "GET", path: url.pathname, query: url.searchParams, headers: (init.headers ?? {}) as Record<string, string>, body };
    calls.push(call);
    const r = handler(call);
    if (!r) return new Response(JSON.stringify({ status: 404, code: "not_found", title: "Not found" }), { status: 404, headers: { "Content-Type": "application/problem+json" } });
    if (r.status === 204) return new Response(null, { status: 204 });
    return new Response(JSON.stringify(r.json ?? {}), { status: r.status, headers: { "Content-Type": r.status >= 400 ? "application/problem+json" : "application/json" } });
}) as typeof fetch;

const cli = async (argv: string[], handler: Handler, opts: { env?: Record<string, string>; stdin?: string; tty?: boolean } = {}) => {
    const stdout = new Sink();
    const stderr = new Sink();
    stdout.isTTY = !!opts.tty;
    const stdin = Object.assign(Readable.from(opts.stdin !== undefined ? [Buffer.from(opts.stdin)] : []), { isTTY: !!opts.tty }) as any;
    const code = await run(argv, {
        env: { PERAFLY_HOME: home, PERAFLY_API_URL: API, PERAFLY_CREDENTIAL_STORE: "plaintext", PERAFLY_TOKEN: KEY, NO_COLOR: "1", ...opts.env },
        fetch: fakeFetch(handler), sleep: async () => undefined, stdout, stderr, stdin, openUrl: async (url) => void opened.push(url)
    });
    const parse = (t: string) => {
        try {
            return JSON.parse(t.trim().split("\n").pop()!);
        } catch {
            return null;
        }
    };
    return { code, stdout: stdout.text, stderr: stderr.text, json: parse(stdout.text), err: parse(stderr.text) };
};

const P = "/v1/projects/acme";
const writes = () => calls.filter((c) => c.method !== "GET");

beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), "pf-home-"));
    process.env.PERAFLY_HOME = home;
    dir = await mkdtemp(join(tmpdir(), "pf-content-"));
    calls = [];
    opened = [];
    setKeyringLoaderForTests(async () => null);
});
afterEach(async () => {
    if (savedHome === undefined) delete process.env.PERAFLY_HOME;
    else process.env.PERAFLY_HOME = savedHome;
    setKeyringLoaderForTests(null);
    await rm(home, { recursive: true, force: true });
    await rm(dir, { recursive: true, force: true });
});

describe("data: taslak, yayın ve sürümler", () => {
    const rec = (over: Record<string, unknown> = {}) => ({ id: "rec_1", createdAt: "2026-12-01T10:00:00Z", updatedAt: "2026-12-01T10:00:00Z", title: "Hello", _status: "draft", _publishedAt: null, ...over });

    test("--draft sorguya draft=true olarak gider; durum sütunu yalnız taslaklı koleksiyonda; sistem alanları sütun olmaz", async () => {
        const ls = await cli(["data", "ls", "posts", "--draft", "--project", "acme"], () => ({ status: 200, json: { data: [rec(), rec({ id: "rec_2", _status: "changed" })], nextCursor: null } }));
        expect(ls.code).toBe(0);
        expect(calls[0]!.query.get("draft")).toBe("true");
        expect(ls.stdout).toMatch(/ID\s+TITLE\s+STATUS\s+CREATED/);
        expect(ls.stdout).toContain("Published, unpublished changes");
        expect(ls.stdout).not.toContain("_STATUS");
        const plain = await cli(["data", "ls", "posts", "--project", "acme"], () => ({ status: 200, json: { data: [{ id: "rec_1", createdAt: "2026-12-01T10:00:00Z", title: "Hello" }], nextCursor: null } }));
        expect(calls.at(-1)!.query.has("draft")).toBe(false);
        expect(plain.stdout).toMatch(/ID\s+TITLE\s+CREATED/);
        await cli(["data", "get", "home", "single", "--draft", "--project", "acme"], () => ({ status: 200, json: rec({ id: "single" }) }));
        expect([calls.at(-1)!.path, calls.at(-1)!.query.get("draft")]).toEqual([`${P}/data/home/single`, "true"]);
    });

    test("--publish aynı istekte yayınlar; yoksa taslak kalır ve nasıl yayınlanacağı söylenir", async () => {
        const draft = await cli(["data", "add", "posts", "--project", "acme"], () => ({ status: 201, json: rec() }), { stdin: '{"title":"Hello"}' });
        expect(calls[0]!.query.has("publish")).toBe(false);
        expect(draft.stdout).toContain("It is a draft: perafly data publish posts rec_1");
        const live = await cli(["data", "add", "posts", "--publish", "--project", "acme"], () => ({ status: 201, json: rec({ _status: "published" }) }), { stdin: '{"title":"Hello"}' });
        expect(calls.at(-1)!.query.get("publish")).toBe("true");
        expect(live.stdout).toContain("It is live.");
        await cli(["data", "update", "home", "single", "--publish", "--project", "acme"], () => ({ status: 200, json: rec({ id: "single", _status: "published" }) }), { stdin: '{"title":"Hi"}' });
        expect([calls.at(-1)!.method, calls.at(-1)!.path, calls.at(-1)!.query.get("publish"), calls.at(-1)!.body]).toEqual(["PATCH", `${P}/data/home/single`, "true", { title: "Hi" }]);
        // Taslaksız koleksiyonda `_status` dönmez: yayın notu yazılmaz
        const none = await cli(["data", "add", "notes", "--project", "acme"], () => ({ status: 201, json: { id: "rec_9", createdAt: "2026-12-01T10:00:00Z" } }), { stdin: "{}" });
        expect(none.stdout.trim()).toBe("Added rec_9 to notes.");
    });

    test("publish doğrudan çalışır; unpublish ve sürümü geri yükleme onay ister (ajan kipi --yes sayılmaz)", async () => {
        const pub = await cli(["data", "publish", "posts", "rec_1", "--project", "acme"], () => ({ status: 200, json: rec({ _status: "published" }) }));
        expect(pub.code).toBe(0);
        expect([calls[0]!.method, calls[0]!.path]).toEqual(["POST", `${P}/data/posts/rec_1/publish`]);
        calls = [];
        const noYes = await cli(["data", "unpublish", "posts", "rec_1", "--project", "acme"], () => ({ status: 200, json: rec() }), { env: { PERAFLY_AGENT: "1" } });
        expect([noYes.code, noYes.err.error.code]).toEqual([2, "confirmation_required"]);
        expect((await cli(["data", "revisions", "restore", "posts", "rec_1", "rev_1", "--project", "acme"], () => ({ status: 200, json: rec() }))).code).toBe(2);
        expect(calls).toHaveLength(0);
        await cli(["data", "unpublish", "posts", "rec_1", "--project", "acme", "--yes"], () => ({ status: 200, json: rec() }));
        expect([calls.at(-1)!.method, calls.at(-1)!.path]).toEqual(["POST", `${P}/data/posts/rec_1/unpublish`]);
        const restored = await cli(["data", "revisions", "restore", "posts", "rec_1", "rev_1", "--project", "acme", "--yes"], () => ({ status: 200, json: rec({ _status: "changed" }) }));
        expect([calls.at(-1)!.method, calls.at(-1)!.path]).toEqual(["POST", `${P}/data/posts/rec_1/revisions/rev_1/restore`]);
        expect(restored.stdout).toContain("The live site is unchanged until you publish");
    });

    test("sürüm listesi ve tek sürüm: kimin yayınladığı terminale arındırılarak yazılır", async () => {
        const REV = { id: "rev_1", createdAt: "2026-12-01T10:00:00Z", by: { kind: "siteUser", name: "Ada \u001b[31mL" }, size: 2048 };
        const ls = await cli(["data", "revisions", "ls", "posts", "rec_1", "--project", "acme"], () => ({ status: 200, json: { data: [REV] } }));
        expect(calls[0]!.path).toBe(`${P}/data/posts/rec_1/revisions`);
        expect(ls.stdout).toMatch(/REVISION\s+PUBLISHED\s+BY\s+SIZE/);
        expect(ls.stdout).toContain("2.0 KB");
        expect(ls.stdout).not.toContain("\u001b");
        const get = await cli(["data", "revisions", "get", "posts", "rec_1", "rev_1", "--project", "acme", "--json"], () => ({ status: 200, json: { ...REV, record: { title: "Old" } } }));
        expect(calls.at(-1)!.path).toBe(`${P}/data/posts/rec_1/revisions/rev_1`);
        expect(get.json.data.record).toEqual({ title: "Old" });
    });
});

describe("data apply: içerik şeması dosyası", () => {
    const FIELDS = [{ name: "title", type: "text", required: true }];
    const existing = (names: string[]) => (c: Call): Reply => {
        if (c.method === "GET" && c.path === `${P}/collections`) return { status: 200, json: { data: names.map((name) => ({ name, fields: [] })) } };
        if (c.method === "POST" && c.path === `${P}/collections`) return { status: 201, json: { name: c.body.name } };
        if (c.method === "PATCH") return { status: 200, json: {} };
        return undefined;
    };
    const schema = (collections: unknown[]) => writeFile(join(dir, "content.schema.json"), JSON.stringify({ $schema: "https://perafly.com/schemas/content.json", collections }));

    test("olmayan oluşturulur (ilişki hedefi önce), olan güncellenir, dosyada olmayana dokunulmaz", async () => {
        await schema([
            { name: "posts", label: "Posts", drafts: true, fields: [...FIELDS, { name: "author", type: "relation", collection: "authors" }, { name: "body", type: "blocks", blocks: [{ name: "quote", fields: [{ name: "by", type: "relation", collection: "authors" }] }] }] },
            { name: "authors", fields: FIELDS },
            { name: "home", kind: "single", fields: FIELDS, extra: "dropped" }
        ]);
        const r = await cli(["data", "apply", "content.schema.json", "--project", "acme", "--cwd", dir, "--json"], existing(["home", "legacy"]));
        expect(r.code).toBe(0);
        expect(writes().map((c) => [c.method, c.path, c.body.name])).toEqual([
            ["POST", `${P}/collections`, "authors"],
            ["POST", `${P}/collections`, "posts"],
            ["PATCH", `${P}/collections/home`, undefined]
        ]);
        // Yalnız şema anahtarları gider; `name` yolda, bilinmeyen anahtar düşer
        expect(writes()[2]!.body).toEqual({ kind: "single", fields: FIELDS });
        expect(writes()[1]!.body).toMatchObject({ name: "posts", label: "Posts", drafts: true });
        expect(writes()[0]!.headers["Idempotency-Key"]).toBeTruthy();
        expect(r.json.data).toEqual({ project: "acme", created: ["authors", "posts"], updated: ["home"], untouched: ["legacy"], hooksSkipped: [], dryRun: false });
        expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    });

    test("birbirini gösteren yeni koleksiyonlar önce alansız açılır, sonra alanları yazılır", async () => {
        await schema([
            { name: "a", fields: [{ name: "b", type: "relation", collection: "b" }], hook: { path: "/api/hook", events: ["create"] } },
            { name: "b", fields: [{ name: "a", type: "list", item: { type: "relation", collection: "a" } }] }
        ]);
        const r = await cli(["data", "apply", "content.schema.json", "--project", "acme", "--cwd", dir], existing([]));
        expect(r.code).toBe(0);
        expect(writes().map((c) => [c.method, c.path, c.body.fields?.length, "hook" in c.body])).toEqual([
            ["POST", `${P}/collections`, 0, false],
            ["POST", `${P}/collections`, 0, false],
            ["PATCH", `${P}/collections/a`, 1, true],
            ["PATCH", `${P}/collections/b`, 1, false]
        ]);
        expect(r.stdout).toContain("Created a");
    });

    test("--dry-run yalnız okur; ilişki hedefi hiçbir yerde yoksa ve dosya bozuksa yazma olmaz", async () => {
        await schema([{ name: "posts", fields: FIELDS }, { name: "home", fields: FIELDS }]);
        const dry = await cli(["data", "apply", "content.schema.json", "--dry-run", "--project", "acme", "--cwd", dir], existing(["home"]));
        expect(dry.code).toBe(0);
        expect(dry.stdout).toContain("Would create posts");
        expect(dry.stdout).toContain("Would update home");
        expect(dry.stdout).toContain("Nothing was changed");
        expect(writes()).toHaveLength(0);

        await schema([{ name: "posts", fields: [{ name: "author", type: "relation", collection: "ghosts" }] }]);
        const missing = await cli(["data", "apply", "content.schema.json", "--project", "acme", "--cwd", dir], existing([]));
        expect(missing.code).toBe(2);
        expect(missing.stderr).toContain("ghosts");
        expect(writes()).toHaveLength(0);

        calls = [];
        expect((await cli(["data", "apply", "-", "--project", "acme"], existing([]), { stdin: JSON.stringify({ collections: [{ name: "a", fields: [] }, { name: "a", fields: [] }] }) })).code).toBe(2);
        expect((await cli(["data", "apply", "-", "--project", "acme"], existing([]), { stdin: JSON.stringify({ collections: [{ name: "Bad Name", fields: [] }] }) })).code).toBe(2);
        expect((await cli(["data", "apply", "-", "--project", "acme"], existing([]), { stdin: JSON.stringify({ collections: [{ name: "a" }] }) })).code).toBe(2);
        expect((await cli(["data", "apply", "-", "--project", "acme"], existing([]), { stdin: "{}" })).code).toBe(2);
        expect(calls).toHaveLength(0);
        // Kendini gösteren koleksiyon hedef aramaz (sunucu da kabul eder); dizi de dosya biçimidir
        expect(parseContentSchema([{ name: "tree", fields: [{ name: "parent", type: "relation", collection: "tree" }] }])[0]!.targets.size).toBe(0);
    });

    test("yarıda kalırsa yapılanlar söylenir ve hata olduğu gibi döner", async () => {
        await schema([{ name: "a", fields: FIELDS }, { name: "b", fields: FIELDS }]);
        const r = await cli(["data", "apply", "content.schema.json", "--project", "acme", "--cwd", dir], (c) => {
            if (c.method === "GET") return { status: 200, json: { data: [] } };
            if (c.body?.name === "a") return { status: 201, json: { name: "a" } };
            return { status: 402, json: { status: 402, code: "plan_limit_reached", title: "Plan limit reached", detail: "collectionsPerProject", limit: "collectionsPerProject" } };
        });
        expect(r.code).not.toBe(0);
        expect(r.stderr).toContain("Stopped part way (created a)");
        expect(r.stderr).toContain("safe to repeat");
    });

    const HOOK = { path: "/api/perafly/revalidate", events: ["create", "update", "delete"] };
    const noHooksPlan = (c: Call): Reply => {
        if (c.method === "GET") return { status: 200, json: { data: [{ name: "home", fields: [] }] } };
        if (c.body?.hook) return { status: 402, json: { status: 402, code: "plan_feature_unavailable", title: "Not included in your plan", detail: "changeHooks is not included in your plan. The individual plan includes it.", feature: "changeHooks", upgradeTo: "individual" } };
        return { status: c.method === "POST" ? 201 : 200, json: { name: c.body?.name } };
    };

    test("plan değişiklik kancasını içermiyorsa hata çıkış yolunu söyler: aynı komut --no-hooks ile", async () => {
        await schema([{ name: "settings", kind: "single", fields: FIELDS, hook: HOOK }, { name: "home", kind: "single", fields: FIELDS, hook: HOOK }]);
        const r = await cli(["data", "apply", "content.schema.json", "--project", "acme", "--cwd", dir, "--json"], noHooksPlan);
        expect(r.code).toBe(30);
        // Öneri aynı komuttur: aynı dosya, aynı proje, aynı klasör; yalnız --no-hooks eklenir
        expect(r.err.error).toMatchObject({ code: "plan_feature_unavailable", status: 402, recovery: `perafly data apply content.schema.json --project acme --cwd ${shellArg(dir)} --no-hooks`, details: { feature: "changeHooks", upgradeTo: "individual" } });
        expect(r.err.error.message).toContain("the individual plan includes them");
        expect(r.err.error.message).toContain("--no-hooks");
        // Kancayla ilgisi olmayan plan reddi olduğu gibi kalır (öneri eklenmez)
        calls = [];
        const other = await cli(["data", "apply", "content.schema.json", "--project", "acme", "--cwd", dir, "--json"], (c) => (c.method === "GET" ? { status: 200, json: { data: [] } } : { status: 402, json: { status: 402, code: "plan_feature_unavailable", title: "Not included in your plan", feature: "dataExport", upgradeTo: "team" } }));
        expect(other.err.error.recovery).toBeNull();
        expect(other.err.error.message).not.toContain("--no-hooks");
        // Dosya stdin'den geldiyse öneri bir dosya adı uydurmaz
        calls = [];
        const piped = await cli(["data", "apply", "-", "--project", "acme", "--json"], noHooksPlan, { stdin: JSON.stringify({ collections: [{ name: "settings", fields: FIELDS, hook: HOOK }] }) });
        expect(piped.err.error.recovery).toBe("perafly data apply <file> --project acme --no-hooks");
        // Boşluklu dosya adı önerilen komutta tek bağımsız değişken kalır
        calls = [];
        await writeFile(join(dir, "my schema.json"), JSON.stringify({ collections: [{ name: "settings", fields: FIELDS, hook: HOOK }] }));
        const spaced = await cli(["data", "apply", "my schema.json", "--project", "acme", "--cwd", dir, "--json"], noHooksPlan);
        expect(spaced.err.error.recovery).toBe(`perafly data apply 'my schema.json' --project acme --cwd ${shellArg(dir)} --no-hooks`);
    });

    test("önerilen komuta konan bağımsız değişken: güvenliyse olduğu gibi, değilse tek tırnak içinde", () => {
        expect(shellArg("content/schema.json")).toBe("content/schema.json");
        expect(shellArg("prj_abcdefghjkmnpqrstvwxyz01")).toBe("prj_abcdefghjkmnpqrstvwxyz01");
        expect(shellArg("my schema.json")).toBe("'my schema.json'");
        expect(shellArg("it's.json")).toBe("'it'\\''s.json'");
        expect(shellArg("$(whoami).json")).toBe("'$(whoami).json'");
        expect(shellArg("")).toBe("''");
    });

    test("--no-hooks: kanca hiç gitmez; yeni koleksiyon kancasız açılır, var olanın kancasına dokunulmaz; atlananlar söylenir", async () => {
        await schema([
            { name: "settings", kind: "single", fields: FIELDS, hook: HOOK },
            { name: "home", kind: "single", fields: FIELDS, hook: HOOK },
            { name: "a", fields: [{ name: "b", type: "relation", collection: "b" }], hook: null },
            { name: "b", fields: [{ name: "a", type: "relation", collection: "a" }] }
        ]);
        const r = await cli(["data", "apply", "content.schema.json", "--no-hooks", "--project", "acme", "--cwd", dir, "--json"], noHooksPlan);
        expect(r.code).toBe(0);
        expect(writes().length).toBe(6);
        expect(writes().every((c) => !("hook" in c.body))).toBe(true);
        expect(writes().find((c) => c.method === "PATCH" && c.path === `${P}/collections/home`)!.body).toEqual({ kind: "single", fields: FIELDS });
        expect(r.json.data).toMatchObject({ created: ["settings", "a", "b"], updated: ["home"], hooksSkipped: ["settings", "home", "a"] });

        calls = [];
        const dry = await cli(["data", "apply", "content.schema.json", "--no-hooks", "--dry-run", "--project", "acme", "--cwd", dir], noHooksPlan);
        expect(dry.stdout).toContain("Would leave out the change hooks in the file (--no-hooks): settings, home, a");
        expect(writes()).toHaveLength(0);
        // Bayraksız çıktıda kancadan söz edilmez
        calls = [];
        await schema([{ name: "plain", fields: FIELDS }]);
        const plain = await cli(["data", "apply", "content.schema.json", "--project", "acme", "--cwd", dir], noHooksPlan);
        expect(plain.code).toBe(0);
        expect(plain.stdout).not.toContain("hooks");
    });
});

describe("users: site kullanıcıları", () => {
    const ROLE = { id: "rol_1", name: "editor", label: "Editor" };
    const USER = { id: "usr_abc", email: "ada@example.com", name: "Ada", role: ROLE, status: "invited", lastLoginAt: null, createdAt: "2026-12-01T10:00:00Z" };
    const api: Handler = (c) => {
        if (c.method === "GET" && c.path === `${P}/users`) return { status: 200, json: { data: [USER, { ...USER, id: "usr_def", email: "Grace@Example.com", name: "Evil \u001b[31mred", status: "active" }] } };
        if (c.method === "GET" && c.path === `${P}/users/usr_def`) return { status: 200, json: { ...USER, id: "usr_def", email: "grace@example.com", status: "active" } };
        if (c.method === "POST" && c.path === `${P}/users`) return { status: 201, json: { user: USER, setPasswordUrl: LINK, expiresAt: "2026-12-08T10:00:00Z" } };
        if (c.method === "POST" && c.path === `${P}/users/usr_abc/password-link`) return { status: 201, json: { setPasswordUrl: LINK, expiresAt: "2026-12-08T10:00:00Z" } };
        if (c.method === "PATCH" && c.path === `${P}/users/usr_abc`) return { status: 200, json: { ...USER, status: "disabled" } };
        if (c.method === "DELETE" && c.path === `${P}/users/usr_abc`) return { status: 204 };
        return undefined;
    };

    test("liste ve tek kullanıcı: e-posta listeden kimliğe çözülür; ad terminale arındırılarak yazılır", async () => {
        const ls = await cli(["users", "--project", "acme"], api);
        expect(ls.stdout).toMatch(/EMAIL\s+NAME\s+ROLE\s+STATUS\s+LAST SIGN-IN\s+ID/);
        expect(ls.stdout).toContain("Invited");
        expect(ls.stdout).not.toContain("\u001b");
        const get = await cli(["users", "get", "GRACE@example.com", "--project", "acme", "--json"], api);
        expect(calls.slice(-2).map((c) => c.path)).toEqual([`${P}/users`, `${P}/users/usr_def`]);
        expect(get.json.data.id).toBe("usr_def");
        calls = [];
        const unknown = await cli(["users", "get", "nobody@example.com", "--project", "acme"], api);
        expect([unknown.code, calls.length]).toEqual([20, 1]);
        expect((await cli(["users", "get", "ada", "--project", "acme"], api)).code).toBe(2);
    });

    test("davet: parola gitmez; bağlantı ne insan çıktısında ne --json'da; --show-link yalnız insan çıktısında bir kez", async () => {
        const human = await cli(["users", "invite", "ada@example.com", "--role", "editor", "--name", "Ada", "--locale", "tr", "--project", "acme"], api);
        expect(human.code).toBe(0);
        expect(calls[0]!.body).toEqual({ email: "ada@example.com", role: "editor", name: "Ada", locale: "tr" });
        expect(human.stdout).toContain("Invited ada@example.com as editor");
        expect(human.stdout + human.stderr).not.toContain(PFI);
        const json = await cli(["users", "invite", "ada@example.com", "--role", "editor", "--project", "acme", "--json"], api);
        expect(json.json.data).toEqual({ user: USER, expiresAt: "2026-12-08T10:00:00Z" });
        expect(json.stdout + json.stderr).not.toContain("pfi_");
        const shown = await cli(["users", "invite", "ada@example.com", "--role", "editor", "--show-link", "--project", "acme"], api);
        expect(shown.stdout.split(LINK).length - 1).toBe(1);
        expect(shown.stderr).not.toContain(PFI);
    });

    test("--show-link --json ve ajan kipinde istek atılmadan reddedilir; rol ve e-posta ağa gitmeden denetlenir", async () => {
        const json = await cli(["users", "invite", "ada@example.com", "--role", "editor", "--show-link", "--project", "acme", "--json"], api);
        expect([json.code, json.err.error.code]).toEqual([2, "validation_error"]);
        expect((await cli(["users", "invite", "ada@example.com", "--role", "editor", "--show-link", "--project", "acme"], api, { env: { PERAFLY_AGENT: "1" } })).code).toBe(2);
        expect((await cli(["users", "password-link", "usr_abc", "--show-link", "--project", "acme", "--json"], api)).code).toBe(2);
        expect((await cli(["users", "invite", "ada@example.com", "--project", "acme"], api)).code).toBe(2);
        expect((await cli(["users", "invite", "not-an-email", "--role", "editor", "--project", "acme"], api)).code).toBe(2);
        expect(calls).toHaveLength(0);
    });

    test("parola bağlantısı e-postayla gider; güncelleme gövdesi; silme onay ister", async () => {
        const link = await cli(["users", "password-link", "ada@example.com", "--project", "acme", "--json"], api);
        expect(calls.at(-1)!.path).toBe(`${P}/users/usr_abc/password-link`);
        expect(link.json.data).toEqual({ user: "usr_abc", expiresAt: "2026-12-08T10:00:00Z" });
        expect(link.stdout).not.toContain("pfi_");

        await cli(["users", "update", "usr_abc", "--disable", "--project", "acme"], api);
        expect([calls.at(-1)!.method, calls.at(-1)!.body]).toEqual(["PATCH", { disabled: true }]);
        await cli(["users", "update", "usr_abc", "--enable", "--role", "admin", "--name", "Ada L", "--project", "acme"], api);
        expect(calls.at(-1)!.body).toEqual({ role: "admin", name: "Ada L", disabled: false });
        calls = [];
        expect((await cli(["users", "update", "usr_abc", "--disable", "--enable", "--project", "acme"], api)).code).toBe(2);
        expect((await cli(["users", "update", "usr_abc", "--project", "acme"], api)).code).toBe(2);
        expect(calls).toHaveLength(0);

        const noYes = await cli(["users", "rm", "usr_abc", "--project", "acme"], api, { env: { PERAFLY_AGENT: "1" } });
        expect([noYes.code, noYes.err.error.code]).toEqual([2, "confirmation_required"]);
        expect(writes()).toHaveLength(0);
        const rm = await cli(["users", "rm", "ada@example.com", "--project", "acme", "--yes", "--json"], api);
        expect([calls.at(-1)!.method, calls.at(-1)!.path]).toEqual(["DELETE", `${P}/users/usr_abc`]);
        expect(rm.json.data).toEqual({ user: "usr_abc", deleted: true });
    });

    test("sunucunun reddi olduğu gibi döner (ör. kişi kendi rolünü değiştiremez)", async () => {
        const r = await cli(["users", "update", "usr_abc", "--role", "admin", "--project", "acme", "--json"], () => ({ status: 409, json: { status: 409, code: "cannot_change_self", title: "You cannot change your own role or access" } }));
        expect([r.code, r.err.error.code]).toEqual([30, "cannot_change_self"]);
    });
});

describe("roles: izinler her zaman tam nesne gider", () => {
    const ALL = ["read", "create", "update", "delete", "publish"];
    const WRITER = { id: "rol_2", name: "writer", label: "Writer", system: false, userCount: 3, grants: { content: { "*": ["read"], posts: ["read", "create", "update"], pages: [] }, media: "write", users: false } };
    const ADMIN = { id: "rol_1", name: "admin", label: "Admin", system: true, userCount: 1, grants: { content: { "*": ALL }, media: "write", users: true } };
    const api: Handler = (c) => {
        if (c.method === "GET" && c.path === `${P}/roles`) return { status: 200, json: { data: [ADMIN, WRITER] } };
        if (c.method === "POST" && c.path === `${P}/roles`) return { status: 201, json: { ...WRITER, name: c.body.name, grants: c.body.grants } };
        if (c.method === "PATCH" && c.path === `${P}/roles/writer`) return { status: 200, json: { ...WRITER, ...(c.body.grants ? { grants: c.body.grants } : {}), ...(c.body.label ? { label: c.body.label } : {}) } };
        if (c.method === "DELETE" && c.path === `${P}/roles/writer`) return { status: 204 };
        return undefined;
    };

    test("liste ve gösterim: * satırı, koleksiyon satırları, kapalı koleksiyon", async () => {
        const ls = await cli(["roles", "--project", "acme"], api);
        expect(ls.stdout).toMatch(/NAME\s+LABEL\s+USERS\s+CONTENT\s+MEDIA\s+MANAGES USERS/);
        expect(ls.stdout).toMatch(/admin\s+Admin\s+1\s+all\s+write\s+yes/);
        expect(ls.stdout).toMatch(/writer\s+Writer\s+3\s+read \(\+2 collections\)\s+write\s+no/);
        const show = await cli(["roles", "show", "writer", "--project", "acme"], api);
        expect(show.stdout).toMatch(/\*\s+read\n/);
        expect(show.stdout).toMatch(/pages\s+none/);
        expect(show.stdout).toMatch(/posts\s+read, create, update/);
        expect((await cli(["roles", "show", "rol_1", "--project", "acme"], api)).stdout).toContain("built-in, cannot be changed");
        expect((await cli(["roles", "show", "ghost", "--project", "acme"], api)).code).toBe(20);
    });

    test("create: bayraklardan tam grants; verilmeyen bölüm en dar değerle açıkça gider", async () => {
        await cli(["roles", "create", "writer", "--label", "Writer", "--content", "*=read", "--content", "posts=update,read,create", "--media", "write", "--project", "acme"], api);
        expect(calls[0]!.body).toEqual({ name: "writer", label: "Writer", grants: { content: { "*": ["read"], posts: ["read", "create", "update"] }, media: "write", users: false } });
        await cli(["roles", "create", "viewer", "--project", "acme"], api);
        expect(calls.at(-1)!.body).toEqual({ name: "viewer", grants: { content: {}, media: "none", users: false } });
        await writeFile(join(dir, "grants.json"), JSON.stringify({ content: { "*": ALL }, users: true }));
        await cli(["roles", "create", "lead", "--grants", "grants.json", "--project", "acme", "--cwd", dir], api);
        expect(calls.at(-1)!.body.grants).toEqual({ content: { "*": ALL }, media: "none", users: true });
    });

    test("update: bayraklar bugünkü izinlerin üstüne uygulanır ve bütünü yazılır; yalnız --label izinlere dokunmaz", async () => {
        await cli(["roles", "update", "writer", "--content", "posts=all", "--content", "pages=inherit", "--content", "faq=none", "--manage-users", "--project", "acme"], api);
        expect(calls.map((c) => [c.method, c.path])).toEqual([["GET", `${P}/roles`], ["PATCH", `${P}/roles/writer`]]);
        expect(calls[1]!.body).toEqual({ grants: { content: { "*": ["read"], posts: ALL, faq: [] }, media: "write", users: true } });
        calls = [];
        await cli(["roles", "update", "writer", "--media", "read", "--no-manage-users", "--project", "acme"], api);
        expect(calls[1]!.body).toEqual({ grants: { content: WRITER.grants.content, media: "read", users: false } });
        calls = [];
        await cli(["roles", "update", "writer", "--label", "Authors", "--project", "acme"], api);
        expect(calls.map((c) => [c.method, c.body])).toEqual([["PATCH", { label: "Authors" }]]);
        calls = [];
        await cli(["roles", "update", "writer", "--grants", "-", "--project", "acme"], api, { stdin: JSON.stringify({ content: { "*": ["read"] }, media: "read", users: false }) });
        expect(calls.map((c) => [c.method, c.body])).toEqual([["PATCH", { grants: { content: { "*": ["read"] }, media: "read", users: false } }]]);
    });

    test("hatalı izin ifadesi, bilinmeyen iş ve iki kaynak birlikte ağa gitmeden düşer; silme onay ister", async () => {
        expect(parseContentFlags(["*=all", "posts=inherit", "pages="])).toEqual(new Map<string, string[] | null>([["*", ALL], ["posts", null], ["pages", []]]));
        for (const bad of [["--content", "posts"], ["--content", "posts=fly"], ["--content", "*=inherit"], ["--content", "Bad Name=read"], ["--media", "admin"]]) {
            expect((await cli(["roles", "create", "writer", ...bad, "--project", "acme"], api)).code).toBe(2);
        }
        expect((await cli(["roles", "create", "rol_x", "--project", "acme"], api)).code).toBe(2);
        expect((await cli(["roles", "create", "writer", "--grants", "-", "--media", "read", "--project", "acme"], api, { stdin: "{}" })).code).toBe(2);
        expect((await cli(["roles", "create", "writer", "--grants", "-", "--project", "acme"], api, { stdin: JSON.stringify({ contents: {} }) })).code).toBe(2);
        expect((await cli(["roles", "update", "writer", "--project", "acme"], api)).code).toBe(2);
        expect((await cli(["roles", "rm", "writer", "--project", "acme"], api)).code).toBe(2);
        expect(calls).toHaveLength(0);
        await cli(["roles", "rm", "writer", "--project", "acme", "--yes"], api);
        expect([calls.at(-1)!.method, calls.at(-1)!.path]).toEqual(["DELETE", `${P}/roles/writer`]);
    });

    test("sunucunun reddi (kendi izinlerini aşan rol, kullanılan rol) kodu ve çıkış koduyla döner", async () => {
        const exceeds = await cli(["roles", "create", "boss", "--manage-users", "--project", "acme", "--json"], () => ({ status: 403, json: { status: 403, code: "grant_exceeds_own", title: "A role cannot give more than your own access" } }));
        expect(exceeds.err.error.code).toBe("grant_exceeds_own");
        const inUse = await cli(["roles", "rm", "writer", "--project", "acme", "--yes", "--json"], () => ({ status: 409, json: { status: 409, code: "role_in_use", title: "The role is assigned to users" } }));
        expect([inUse.code, inUse.err.error.code]).toEqual([30, "role_in_use"]);
    });
});

describe("studio", () => {
    const SETTINGS = { setPasswordPath: null, previewPath: "/api/perafly/preview", studioUrl: STUDIO };
    const api: Handler = (c) => {
        if (c.path !== `${P}/content-settings`) return undefined;
        if (c.method === "GET") return { status: 200, json: SETTINGS };
        return { status: 200, json: { ...SETTINGS, ...c.body } };
    };

    test("adresi sunucudan alır; etkileşimli terminalde tarayıcıyı açar, değilse yalnız yazar", async () => {
        const piped = await cli(["studio", "--project", "acme"], api);
        expect(piped.code).toBe(0);
        expect(piped.stdout).toContain(STUDIO);
        expect(piped.stdout).toContain("/api/perafly/preview");
        expect(opened).toEqual([]);
        const json = await cli(["studio", "--project", "acme", "--json"], api);
        expect(json.json.data).toEqual({ url: STUDIO, previewPath: "/api/perafly/preview", setPasswordPath: null });
        const tty = await cli(["studio", "--project", "acme"], api, { tty: true });
        expect(tty.code).toBe(0);
        expect(opened).toEqual([STUDIO]);
        expect(writes()).toHaveLength(0);
    });

    test("--local: görsel düzenleme adresi, yalnız bu bilgisayardaki http adresiyle", async () => {
        const r = await cli(["studio", "--local", "--project", "acme", "--json"], api);
        const url = new URL(r.json.data.url);
        expect([url.pathname, url.searchParams.get("team"), url.searchParams.get("site")]).toEqual(["/studio/prj_abcdefghjkmnpqrstvwxyz01/visual", "tm_1", "http://localhost:3000"]);
        expect(new URL((await cli(["studio", "--local", "4321", "--project", "acme", "--json"], api)).json.data.url).searchParams.get("site")).toBe("http://localhost:4321");
        expect(localOrigin("http://127.0.0.1:8080/blog?x=1")).toBe("http://127.0.0.1:8080");
        expect(localOrigin("http://[::1]:3000")).toBe("http://[::1]:3000");
        calls = [];
        for (const bad of ["https://localhost:3000", "http://evil.example", "http://localhost.evil.example", "http://user:pw@localhost:3000", "javascript:alert(1)", "//localhost"]) {
            expect([bad, (await cli(["studio", "--local", bad, "--project", "acme"], api)).code]).toEqual([bad, 2]);
        }
        expect(calls).toHaveLength(0);
    });

    test("ayar bayrakları PATCH atar; none null gönderir; site dışına çıkan yol ağa gitmez", async () => {
        const set = await cli(["studio", "--preview-path", "/api/perafly/preview", "--set-password-path", "none", "--project", "acme"], api);
        expect(set.code).toBe(0);
        expect(calls.map((c) => [c.method, c.body])).toEqual([["PATCH", { previewPath: "/api/perafly/preview", setPasswordPath: null }]]);
        expect(set.stdout).toContain("Updated the content settings");
        expect(opened).toEqual([]);
        calls = [];
        for (const bad of ["api/preview", "//evil.example/x", "/a b", "/x\\y", "https://evil.example/"]) {
            expect([bad, (await cli(["studio", "--preview-path", bad, "--project", "acme"], api)).code]).toEqual([bad, 2]);
        }
        expect(calls).toHaveLength(0);
    });
});

describe("karartma ve yerel MCP (Faz 12)", () => {
    test("site oturumu, parola belirteci ve bağlantısı hiçbir çıktıya girmez; argüman olarak da verilmez", async () => {
        expect(redact(`Bearer ${PFU} and ${PFI}`)).toBe(`Bearer ${REDACTED} and ${REDACTED}`);
        // Sitenin asistan bağlantısı (pfm_, pfn_) ve OAuth belirteçleri (pfo_, pfr_) de sırdır
        for (const prefix of ["pfm", "pfn", "pfo", "pfr"]) {
            const secret = `${prefix}_${"A1b2C3d4E5".repeat(4)}`;
            expect([prefix, redact(`token ${secret}.`)]).toEqual([prefix, `token ${REDACTED}.`]);
        }
        for (const prefix of ["pfm", "pfn"]) expect(() => assertNoSecretInArgv(["api", "GET", "/x", "-H", `Authorization: Bearer ${prefix}_${"A1b2C3d4E5".repeat(4)}`])).toThrow(/never passed as arguments/);
        // Yayınlanabilir veri anahtarı sır değildir
        expect(redact(`pfp_${"A1b2C3d4E5".repeat(4)}`)).toBe(`pfp_${"A1b2C3d4E5".repeat(4)}`);
        expect(redactDeep({ user: { email: "ada@example.com" }, setPasswordUrl: LINK, note: `open ${LINK}` })).toEqual({ user: { email: "ada@example.com" }, setPasswordUrl: REDACTED, note: `open https://perafly.test/studio/prj_abcdefghjkmnpqrstvwxyz01/set-password?token=${REDACTED}` });
        // Ham istek de aynı karartmadan geçer: davet yanıtındaki bağlantı ajan çıktısına düşmez
        const raw = await cli(["api", "POST", `${P}/users`, "--data", '{"email":"ada@example.com","role":"editor"}'], () => ({ status: 201, json: { user: { id: "usr_abc" }, setPasswordUrl: LINK } }));
        expect(raw.code).toBe(0);
        expect(raw.stdout).toContain("usr_abc");
        expect(raw.stdout + raw.stderr).not.toContain("pfi_");
        calls = [];
        expect((await cli(["users", "get", PFU, "--project", "acme"], () => undefined)).code).toBe(2);
        expect((await cli(["api", "GET", `/v1/x?token=${PFI}`], () => undefined)).code).toBe(2);
        expect(calls).toHaveLength(0);
    });

    test("kişi eklemek, rol vermek ve site oturumu araç değildir; taslak, yayın ve geçmiş izne göre araçtır", () => {
        for (const op of ["siteLogin", "siteLogout", "getSiteSession", "updateSiteSession", "forgotSitePassword", "setSitePassword", "createPreviewSession",
            "createSiteUser", "updateSiteUser", "deleteSiteUser", "createSitePasswordLink", "createSiteRole", "updateSiteRole", "deleteSiteRole"]) {
            expect([op, HIDDEN_OPERATIONS.has(op), op in OPERATION_PERMISSION]).toEqual([op, true, false]);
        }
        expect(OPERATION_PERMISSION).toMatchObject({
            publishRecord: "projects.write", unpublishRecord: "projects.write", restoreRecordRevision: "projects.write", updateContentSettings: "projects.write",
            listRecordRevisions: "projects.read", getRecordRevision: "projects.read", listSiteUsers: "projects.read", getSiteUser: "projects.read", listSiteRoles: "projects.read", getContentSettings: "projects.read"
        });
        const specs = new Map(operationSpecs().map((s) => [s.operationId, s]));
        expect(specs.has("publishRecord") && specs.has("listSiteRoles")).toBe(true);
        expect(specs.has("createSiteUser") || specs.has("siteLogin")).toBe(false);
        // Stüdyo adresi yanıt alanıdır: araç girdisinde görünmez
        expect(Object.keys(specs.get("updateContentSettings")!.schema.properties).sort()).toEqual(["previewPath", "project", "setPasswordPath"]);
        expect(specs.get("listRecords")!.queryParams).toContain("draft");
        expect(specs.get("createRecord")!.queryParams).toContain("publish");
    });
});

describe("schemas/content.json: içerik şeması dosyasının JSON Şeması", () => {
    const validate = new Ajv2020({ allErrors: true, strict: true }).compile(contentSchema as object);
    const field = (f: Record<string, unknown>) => ({ collections: [{ name: "posts", fields: [f] }] });
    /** 14 alan türünün hepsi, iç içe olanlarla */
    const FULL = {
        $schema: "https://perafly.com/schemas/content.json",
        collections: [
            { name: "authors", label: "Authors", fields: [{ name: "name", type: "text", required: true, indexed: true, maxLength: 120 }] },
            {
                name: "posts", kind: "list", label: "Posts", drafts: true,
                rules: { read: "public" },
                hook: { path: "/api/perafly/revalidate", events: ["publish", "unpublish", "delete"] },
                fields: [
                    { name: "title", type: "text", required: true, label: "Title", help: "Shown in lists" },
                    { name: "slug", type: "text", indexed: true },
                    { name: "views", type: "number", integer: true, min: 0, max: null },
                    { name: "featured", type: "boolean" },
                    { name: "publishedOn", type: "date", indexed: true },
                    { name: "tone", type: "select", options: ["calm", "loud"] },
                    { name: "meta", type: "json" },
                    { name: "attachment", type: "file" },
                    { name: "author", type: "relation", collection: "authors" },
                    { name: "body", type: "richtext", maxLength: 80000 },
                    { name: "cover", type: "image" },
                    { name: "cta", type: "link" },
                    { name: "seo", type: "object", fields: [{ name: "id", type: "text" }, { name: "description", type: "text" }] },
                    { name: "tags", type: "list", maxItems: 20, item: { type: "text", maxLength: 40 } },
                    { name: "gallery", type: "list", item: { type: "object", fields: [{ name: "image", type: "image" }, { name: "caption", type: "text" }] } },
                    {
                        name: "sections", type: "blocks", maxItems: 30, blocks: [
                            { name: "hero", label: "Hero", fields: [{ name: "heading", type: "text" }, { name: "image", type: "image" }] },
                            { name: "divider" },
                            { name: "quote", fields: [{ name: "by", type: "relation", collection: "authors" }] }
                        ]
                    }
                ]
            },
            { name: "home", kind: "single", hook: null, fields: [] }
        ]
    };

    test("şema taslak 2020-12 ile derlenir; yayınlanan adresi taşır; bütün alan türlerini kabul eder", () => {
        expect(contentSchema.$id).toBe("https://perafly.com/schemas/content.json");
        expect([validate(FULL), validate.errors]).toEqual([true, null]);
        // CLI'ın ayrıştırıcısı aynı dosyayı kabul eder ve ilişki hedeflerini iç içe tanımlardan da toplar
        expect(parseContentSchema(FULL).map((e) => [e.name, [...e.targets]])).toEqual([["authors", []], ["posts", ["authors"]], ["home", []]]);
    });

    test("yazım hatası ve türe uymayan seçenek reddedilir (editörde altı çizilir)", () => {
        const bad: [string, unknown][] = [
            ["kök anahtar", { collection: [] }],
            ["boş liste", { collections: [] }],
            ["alansız koleksiyon", { collections: [{ name: "posts" }] }],
            ["koleksiyon adı", { collections: [{ name: "Posts", fields: [] }] }],
            ["bilinmeyen koleksiyon anahtarı", { collections: [{ name: "posts", fields: [], draft: true }] }],
            ["tür", { collections: [{ name: "posts", kind: "page", fields: [] }] }],
            ["kural", { collections: [{ name: "posts", fields: [], rules: { read: "everyone" } }] }],
            ["kanca yolu", { collections: [{ name: "posts", fields: [], hook: { path: "https://evil.example/x" } }] }],
            ["kanca yolu //", { collections: [{ name: "posts", fields: [], hook: { path: "//evil.example/x" } }] }],
            ["kanca olayı", { collections: [{ name: "posts", fields: [], hook: { path: "/x", events: ["save"] } }] }],
            ["ayrılmış alan adı", field({ name: "id", type: "text" })],
            ["alan adı", field({ name: "Title", type: "text" })],
            ["alan türü", field({ name: "title", type: "string" })],
            ["bilinmeyen alan anahtarı", field({ name: "title", type: "text", require: true })],
            ["metinde options", field({ name: "title", type: "text", options: ["a"] })],
            ["sayıda maxLength", field({ name: "n", type: "number", maxLength: 3 })],
            ["seçeneksiz select", field({ name: "tone", type: "select" })],
            ["yinelenen seçenek", field({ name: "tone", type: "select", options: ["a", "a"] })],
            ["hedefsiz ilişki", field({ name: "author", type: "relation" })],
            ["alansız nesne", field({ name: "seo", type: "object", fields: [] })],
            ["ögesiz liste", field({ name: "tags", type: "list" })],
            ["listenin listesi", field({ name: "tags", type: "list", item: { type: "list", item: { type: "text" } } })],
            ["ögede ad", field({ name: "tags", type: "list", item: { type: "text", name: "tag" } })],
            ["çok öge", field({ name: "tags", type: "list", item: { type: "text" }, maxItems: 500 })],
            ["bloksuz blocks", field({ name: "sections", type: "blocks", blocks: [] })],
            ["blokta type alanı", field({ name: "sections", type: "blocks", blocks: [{ name: "hero", fields: [{ name: "type", type: "text" }] }] })],
            ["blokta bilinmeyen anahtar", field({ name: "sections", type: "blocks", blocks: [{ name: "hero", field: [] }] })]
        ];
        for (const [what, doc] of bad) expect([what, validate(doc)]).toEqual([what, false]);
    });
});
