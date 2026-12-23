/**
 * Faz 14: ticaret komutları sahte fetch ile (gerçek ağ ve anahtar zinciri yok): ürünler, stok, CSV içe ve dışa aktarma,
 * kategoriler, indirimler, müşteriler, siparişler (kısmi kargo, iptal, iade: onay, `Idempotency-Key`, 403'te kişinin
 * girişi), uzantılar (imza sırrı stdout'a ve `--json` verisine hiç girmez) ve yerel MCP sınıflandırması.
 */
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Writable } from "node:stream";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { run } from "../src/cli.js";
import { setKeyringLoaderForTests } from "../src/auth/store.js";
import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, money, parseLines } from "../src/commands/store.js";
import { shellArg } from "../src/commands/shared.js";
import { parseSettings } from "../src/commands/extensions.js";
import { COMMAND_OPERATIONS, UNMAPPED_OPERATIONS } from "../src/commands/operations-map.js";
import { HIDDEN_OPERATIONS, OPERATION_PERMISSION, operationSpecs } from "../src/mcp/tools.js";

const API = "https://api.perafly.test";
const KEY = `pfa_${"A1b2C3d4".repeat(4)}`;
const SECRET = `pfw_${"W1e2B3h4K5".repeat(4)}`;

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

const cli = async (argv: string[], handler: Handler, opts: { env?: Record<string, string>; stdin?: string } = {}) => {
    const stdout = new Sink();
    const stderr = new Sink();
    const stdin = Object.assign(Readable.from(opts.stdin !== undefined ? [Buffer.from(opts.stdin)] : []), { isTTY: false }) as any;
    const code = await run(argv, {
        env: { PERAFLY_HOME: home, PERAFLY_API_URL: API, PERAFLY_CREDENTIAL_STORE: "plaintext", PERAFLY_TOKEN: KEY, NO_COLOR: "1", ...opts.env },
        fetch: fakeFetch(handler), sleep: async () => undefined, stdout, stderr, stdin, openUrl: async () => undefined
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

const S = "/v1/projects/acme/store";
const writes = () => calls.filter((c) => c.method !== "GET");
const header = (c: Call, name: string) => Object.entries(c.headers).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1];

const product = (over: Record<string, unknown> = {}) => ({
    id: "prd_1", type: "physical", name: "Mug", slug: "mug", visibility: "public", optionNames: [],
    variants: [{ id: "var_1", priceMinor: 24900, salePriceMinor: null, stock: 10, sku: "MUG-1", label: null }],
    price: { minMinor: 24900, maxMinor: 24900, onSale: false }, stockSummary: { total: 10, unlimited: false }, tags: [], categories: [], url: "https://acme.test/urun/mug", ...over
});
const order = (over: Record<string, unknown> = {}) => ({
    id: "ord_1", number: 1001, status: "paid", paymentStatus: "paid", fulfillmentStatus: "unfulfilled", currency: "TRY", totalMinor: 54800, subtotalMinor: 49800, refundableMinor: 54800,
    customer: { id: "cus_1", email: "ada@example.com", name: "Ada" }, lines: [{ id: "l1", title: "Mug", quantity: 2, totalMinor: 49800, fulfilledQuantity: 0 }], refunds: [], createdAt: "2026-12-20T10:00:00Z", ...over
});

beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), "pf-home-"));
    process.env.PERAFLY_HOME = home;
    dir = await mkdtemp(join(tmpdir(), "pf-store-"));
    calls = [];
    setKeyringLoaderForTests(async () => null);
});
afterEach(async () => {
    if (savedHome === undefined) delete process.env.PERAFLY_HOME;
    else process.env.PERAFLY_HOME = savedHome;
    setKeyringLoaderForTests(null);
    await rm(home, { recursive: true, force: true });
    await rm(dir, { recursive: true, force: true });
});

describe("para ve girdi yardımcıları", () => {
    test("money tamsayı bölmeyle biçimler; para birimi yoksa simgesiz ondalık", () => {
        expect(money(24900, "USD")).toBe("$249.00");
        expect(money(5, "EUR")).toBe("€0.05");
        expect(money(-1234567, null)).toBe("-12345.67");
        expect(money(null, "TRY")).toBe("—");
        expect(money(1.5, "TRY")).toBe("—");
    });

    test("parseLines satır=adet alır; bozuk ya da sıfır adet validation_error", () => {
        expect(parseLines(["l1=2", "l2=1"], "--line")).toEqual([{ line: "l1", quantity: 2 }, { line: "l2", quantity: 1 }]);
        expect(parseLines([], "--line")).toBeUndefined();
        expect(() => parseLines(["l1"], "--line")).toThrow(/<line id>=<quantity>, e\.g\. l1=2/);
        expect(() => parseLines(["l1=0"], "--line")).toThrow();
    });

    test("parseSettings ayar formundaki türe göre çevirir; bilinmeyen ad reddedilir", () => {
        const schema = [{ name: "url", type: "url" }, { name: "events", type: "multiselect" }, { name: "includeOutOfStock", type: "checkbox" }];
        expect(parseSettings(["url=https://x.test/h?a=b", "events=order.paid, order.fulfilled", "includeOutOfStock=true"], schema))
            .toEqual({ url: "https://x.test/h?a=b", events: ["order.paid", "order.fulfilled"], includeOutOfStock: true });
        expect(() => parseSettings(["nope=1"], schema)).toThrow(/Unknown setting/);
        expect(() => parseSettings(["includeOutOfStock=maybe"], schema)).toThrow(/true or false/);
    });
});

describe("store summary ve settings", () => {
    test("summary getStoreSummary'yi okur; tutarlar para birimiyle", async () => {
        const r = await cli(["store", "summary", "--project", "acme"], () => ({ status: 200, json: { setUp: true, currency: "TRY", payments: { connected: false }, products: { total: 3, public: 2, lowStock: 1, outOfStock: 0 }, orders: { toFulfill: 2, today: { count: 1, totalMinor: 54800 }, last30Days: { count: 9, totalMinor: 1000000 } }, checklist: [{ key: "payments", done: false }, { key: "product", done: true }] } }));
        expect(r.code).toBe(0);
        expect([calls[0]!.method, calls[0]!.path]).toEqual(["GET", `${S}/summary`]);
        expect(r.stdout).toContain("To fulfil");
        expect(r.stdout).toMatch(/1 order, TRY\s?548\.00/);
        expect(r.stdout).toMatch(/Still to do\s+payments/);
    });

    test("settings --data grupları gönderir, bayraklar üstüne yazar; okuma yalnız --shipping/--free-above ile", async () => {
        const file = join(dir, "settings.json");
        await writeFile(file, JSON.stringify({ tax: { included: true, defaultRateBps: 2000 }, currency: "usd" }));
        const r = await cli(["store", "settings", "--data", file, "--currency", "eur", "--project", "acme", "--json"], (c) => ({ status: 200, json: { currency: "EUR", ...c.body } }));
        expect(r.code).toBe(0);
        expect(calls.map((c) => c.method)).toEqual(["PATCH"]);
        expect(calls[0]!.body).toEqual({ tax: { included: true, defaultRateBps: 2000 }, currency: "EUR" });
        const bad = await cli(["store", "settings", "--data", "-", "--project", "acme"], () => undefined, { stdin: "[1,2]" });
        expect(bad.code).toBe(2);
    });
});

describe("store products", () => {
    test("ls: filtreler sorguya gider; --json { data, pagination: { total, limit, offset, nextOffset } }", async () => {
        const r = await cli(["store", "products", "ls", "-q", "kupa", "--visibility", "public,hidden", "--stock", "low", "--on-sale", "--sort", "-price", "--limit", "1", "--offset", "0", "--project", "acme", "--json"],
            () => ({ status: 200, json: { data: [product()], total: 3, limit: 1, offset: 0 } }));
        expect(r.code).toBe(0);
        const q = calls[0]!.query;
        expect([calls[0]!.path, q.get("q"), q.get("visibility"), q.get("stock"), q.get("onSale"), q.get("sort"), q.get("limit"), q.get("offset"), q.has("featured")])
            .toEqual([`${S}/products`, "kupa", "public,hidden", "low", "true", "-price", "1", "0", false]);
        expect(r.json.data[0].id).toBe("prd_1");
        expect(r.json.pagination).toEqual({ total: 3, limit: 1, offset: 0, nextOffset: 1 });
        const human = await cli(["store", "products", "ls", "--project", "acme"], () => ({ status: 200, json: { data: [product()], total: 1, limit: 50, offset: 0 } }));
        expect(human.stdout).toMatch(/prd_1\s+Mug\s+249\.00\s+10\s+public/);
        const bad = await cli(["store", "products", "ls", "--limit", "500", "--project", "acme"], () => undefined);
        expect(bad.code).toBe(2);
    });

    test("create: bayraklardan basit ürün; --data ile birleşir (bayrak kazanır); adsız ürün ağa gitmeden reddedilir", async () => {
        const ok = await cli(["store", "products", "create", "--name", "Mug", "--price", "24900", "--stock", "10", "--sku", "MUG-1", "--project", "acme", "--json"], (c) => ({ status: 201, json: product(c.body) }));
        expect(ok.code).toBe(0);
        expect([calls[0]!.method, calls[0]!.path, calls[0]!.body]).toEqual(["POST", `${S}/products`, { name: "Mug", priceMinor: 24900, stock: 10, sku: "MUG-1" }]);
        const file = join(dir, "p.json");
        await writeFile(file, JSON.stringify({ name: "Shirt", optionNames: ["Size"], variants: [{ options: { Size: "M" }, priceMinor: 50000, stock: 3 }] }));
        await cli(["store", "products", "create", "--data", file, "--visibility", "hidden", "--project", "acme"], (c) => ({ status: 201, json: product(c.body) }));
        expect(calls.at(-1)!.body).toEqual({ name: "Shirt", optionNames: ["Size"], variants: [{ options: { Size: "M" }, priceMinor: 50000, stock: 3 }], visibility: "hidden" });
        calls = [];
        const noName = await cli(["store", "products", "create", "--price", "100", "--project", "acme", "--json"], () => undefined);
        expect([noName.code, noName.err.error.code, noName.err.error.pointer, calls.length]).toEqual([2, "validation_error", "/name", 0]);
        const floaty = await cli(["store", "products", "create", "--name", "X", "--price", "249.90", "--project", "acme"], () => undefined);
        expect([floaty.code, calls.length]).toEqual([2, 0]);
    });

    test("update: --stock reddedilir; gövdedeki stok için uyarı; yalnız gönderilen alanlar PATCH'e gider", async () => {
        const refused = await cli(["store", "products", "update", "prd_1", "--stock", "5", "--project", "acme"], () => undefined);
        expect([refused.code, calls.length]).toEqual([2, 0]);
        expect(refused.stderr).toContain("perafly store products stock");
        const r = await cli(["store", "products", "update", "prd_1", "--data", "-", "--project", "acme"], (c) => ({ status: 200, json: product(c.body) }), { stdin: '{"name":"Big mug","stock":3}' });
        expect(r.code).toBe(0);
        expect([calls[0]!.method, calls[0]!.path, calls[0]!.body]).toEqual(["PATCH", `${S}/products/prd_1`, { name: "Big mug", stock: 3 }]);
        expect(r.stderr).toContain("Stock in an update is ignored");
        const badId = await cli(["store", "products", "get", "rec_1", "--project", "acme"], () => undefined);
        expect(badId.code).toBe(2);
    });

    test("stock: --delta ya da --set (biri); --expected yalnız --set ile; 409 store_stock_conflict çıkış 30 ve available details'te", async () => {
        await cli(["store", "products", "stock", "prd_1", "--delta", "-2", "--reason", "broken", "--project", "acme"], () => ({ status: 200, json: product() }));
        expect([calls[0]!.method, calls[0]!.path, calls[0]!.body]).toEqual(["POST", `${S}/products/prd_1/stock`, { delta: -2, reason: "broken" }]);
        await cli(["store", "products", "stock", "prd_1", "--variant", "var_1", "--set", "none", "--project", "acme"], () => ({ status: 200, json: product() }));
        expect(calls.at(-1)!.body).toEqual({ variant: "var_1", set: null });
        calls = [];
        for (const argv of [["--delta", "1", "--set", "2"], [], ["--delta", "1", "--expected", "3"], ["--delta", "0"]]) {
            const r = await cli(["store", "products", "stock", "prd_1", ...argv, "--project", "acme"], () => undefined);
            expect([argv.join(" "), r.code]).toEqual([argv.join(" "), 2]);
        }
        expect(calls).toHaveLength(0);
        const conflict = await cli(["store", "products", "stock", "prd_1", "--set", "0", "--expected", "3", "--project", "acme", "--json"],
            () => ({ status: 409, json: { status: 409, code: "store_stock_conflict", title: "Stock changed", available: 1 } }));
        expect([conflict.code, conflict.err.error.code, conflict.err.error.details.available]).toEqual([30, "store_stock_conflict", 1]);
    });

    test("rm onay ister (ajan kipi --yes sayılmaz); --yes ile DELETE; duplicate POST", async () => {
        const no = await cli(["store", "products", "rm", "prd_1", "--project", "acme", "--json"], () => undefined, { env: { PERAFLY_AGENT: "1" } });
        expect([no.code, no.err.error.code, writes().length]).toEqual([2, "confirmation_required", 0]);
        const yes = await cli(["store", "products", "rm", "prd_1", "--project", "acme", "--yes"], () => ({ status: 204 }));
        expect([yes.code, calls.at(-1)!.method, calls.at(-1)!.path]).toEqual([0, "DELETE", `${S}/products/prd_1`]);
        const dup = await cli(["store", "products", "duplicate", "prd_1", "--project", "acme"], () => ({ status: 201, json: product({ id: "prd_2", visibility: "hidden" }) }));
        expect([dup.code, calls.at(-1)!.method, calls.at(-1)!.path]).toEqual([0, "POST", `${S}/products/prd_1/duplicate`]);
        expect(dup.stdout).toContain("prd_2");
    });

    test("import: CSV dosyası { csv, dryRun, mode } olarak gider; satır hatası sonucu yazar ve çıkış 2 import_rows_invalid (kuru çalıştırmada da)", async () => {
        const file = join(dir, "products.csv");
        const csv = "slug,name,price\nmug,Mug,249.00\n";
        await writeFile(file, csv);
        const withErrors = { dryRun: true, rows: 2, created: 1, updated: 0, skipped: 0, errors: [{ row: 3, field: "price", message: "Not a price" }] };
        const r = await cli(["store", "products", "import", file, "--dry-run", "--mode", "create", "--project", "acme"], () => ({ status: 200, json: withErrors }));
        expect(r.code).toBe(2);
        expect(r.stderr).toContain("1 row of");
        expect(r.stderr).toContain("dry run: nothing was written");
        // `recovery` koşulan komutun kuru çalıştırmasıdır (proje ve `--mode` ile); düzeltme işi iletidedir
        expect(r.stderr).toContain(`perafly store products import ${shellArg(file)} --project acme --mode create --dry-run`);
        expect([calls[0]!.method, calls[0]!.path, calls[0]!.body]).toEqual(["POST", `${S}/products/import`, { csv, dryRun: true, mode: "create" }]);
        expect(r.stdout).toContain("Dry run: would create 1, would update 0, skipped 0 (2 rows).");
        expect(r.stdout).toMatch(/3\s+price\s+Not a price/);
        // --json: sonuç stdout'ta olduğu gibi, hata stderr'de; gerçek içe aktarmada da çıkış 2
        const jbad = await cli(["store", "products", "import", file, "--project", "acme", "--json"], () => ({ status: 200, json: { ...withErrors, dryRun: false } }));
        expect([jbad.code, jbad.json.data.errors.length, jbad.json.data.created, jbad.err.error.code, jbad.err.error.details]).toEqual([2, 1, 1, "import_rows_invalid", { rowErrors: 1, dryRun: false }]);
        expect(jbad.err.error.recovery).toBe(`perafly store products import ${shellArg(file)} --project acme --dry-run`);
        // `--cwd` ile verilen göreli dosya: `recovery` klasörü de taşır, boşluklu ad tırnaklanır
        await writeFile(join(dir, "my products.csv"), csv);
        const rel = await cli(["store", "products", "import", "my products.csv", "--cwd", dir, "--project", "acme", "--json"], () => ({ status: 200, json: { ...withErrors, dryRun: false } }));
        expect(rel.err.error.recovery).toBe(`perafly store products import 'my products.csv' --project acme --cwd ${shellArg(dir)} --dry-run`);
        expect(jbad.err.error.message).toContain("Fix the row listed above in the file, then check it with a dry run.");
        expect(jbad.err.error.message).toContain("1 row of");
        expect(jbad.err.error.message).toContain("has problems and was not imported; the other rows were written (1 created or updated)");
        // Sunucu dosyayı bütünüyle reddeder (eksik sütunlar, hepsi 1. satırda): iki hata tek satırdır, hiçbir şey yazılmamıştır
        const header = { dryRun: false, rows: 0, created: 0, updated: 0, skipped: 0, errors: [{ row: 1, field: "name", message: "Missing column" }, { row: 1, field: "price", message: "Missing column" }] };
        const hbad = await cli(["store", "products", "import", file, "--project", "acme"], () => ({ status: 200, json: header }));
        expect(hbad.code).toBe(2);
        expect(hbad.stderr).toContain("1 row of");
        expect(hbad.stderr).toContain("has problems; nothing was written.");
        expect(hbad.stderr).not.toContain("other rows were written");
        // Ayrı satırlar sayılır, fiil çoğul
        const two = { dryRun: false, rows: 3, created: 0, updated: 1, skipped: 0, errors: [{ row: 2, field: "price", message: "Not a price" }, { row: 3, field: "price", message: "Not a price" }, { row: 3, field: "name", message: "Required" }] };
        const tbad = await cli(["store", "products", "import", file, "--project", "acme"], () => ({ status: 200, json: two }));
        expect([tbad.code, tbad.stderr.includes("2 rows of"), tbad.stderr.includes("have problems and were not imported")]).toEqual([2, true, true]);
        const j = await cli(["store", "products", "import", file, "--project", "acme", "--json"], () => ({ status: 200, json: { dryRun: false, rows: 1, created: 1, updated: 0, skipped: 0, errors: [] } }));
        expect(calls.at(-1)!.body).toEqual({ csv, dryRun: false, mode: "upsert" });
        expect([j.code, j.json.data.created, j.stderr]).toEqual([0, 1, ""]);
        const clean = await cli(["store", "products", "import", file, "--dry-run", "--project", "acme"], () => ({ status: 200, json: { dryRun: true, rows: 1, created: 1, updated: 0, skipped: 0, errors: [] } }));
        expect([clean.code, clean.stdout.includes("Run again without --dry-run")]).toEqual([0, true]);
        const missing = await cli(["store", "products", "import", join(dir, "nope.csv"), "--project", "acme"], () => undefined);
        expect(missing.code).toBe(2);
    });

    test("import: dosya sınırı sunucununki gibi 1.5 MB (1,572,864 bayt); büyük dosya ağa gitmez", async () => {
        expect(IMPORT_MAX_BYTES).toBe(1572864);
        expect(IMPORT_MAX_ROWS).toBe(2000);
        const atLimit = join(dir, "at.csv");
        await writeFile(atLimit, `slug,name,price\n${"x".repeat(IMPORT_MAX_BYTES - 16)}`);
        const ok = await cli(["store", "products", "import", atLimit, "--dry-run", "--project", "acme"], () => ({ status: 200, json: { dryRun: true, rows: 0, created: 0, updated: 0, skipped: 0, errors: [] } }));
        expect([ok.code, calls.length]).toEqual([0, 1]);
        const over = join(dir, "over.csv");
        await writeFile(over, `slug,name,price\n${"x".repeat(IMPORT_MAX_BYTES - 15)}`);
        calls = [];
        const big = await cli(["store", "products", "import", over, "--project", "acme", "--json"], () => undefined);
        expect([big.code, big.err.error.code, calls.length]).toEqual([2, "validation_error", 0]);
        expect(big.err.error.message).toContain("1.5 MB");
    });

    test("bulk: eylem ve gövde backend'in BULK_ACTIONS'ı; delete onaylı; eyleme ait olmayan bayrak ağa gitmez", async () => {
        const reply = (c: Call) => ({ status: 200, json: { updated: c.body.ids.length - 1, results: c.body.ids.map((id: string, i: number) => (i === 0 ? { id, ok: false, code: "not_found" } : { id, ok: true })) } });
        const vis = await cli(["store", "products", "bulk", "set-visibility", "prd_1", "prd_2", "prd_2", "--visibility", "hidden", "--project", "acme"], reply);
        expect([vis.code, calls[0]!.method, calls[0]!.path, calls[0]!.body]).toEqual([0, "POST", `${S}/products/bulk`, { action: "set_visibility", ids: ["prd_1", "prd_2"], visibility: "hidden" }]);
        expect(vis.stdout).toContain("Changed the visibility of 1 of 2 products.");
        expect(vis.stdout).toMatch(/prd_1\s+not_found/);
        await cli(["store", "products", "bulk", "set_featured", "prd_1", "--no-featured", "--project", "acme"], reply);
        expect(calls.at(-1)!.body).toEqual({ action: "set_featured", ids: ["prd_1"], featured: false });
        await cli(["store", "products", "bulk", "add-tags", "prd_1", "prd_2", "--tags", "summer, sale", "--project", "acme"], reply);
        expect(calls.at(-1)!.body).toEqual({ action: "add_tags", ids: ["prd_1", "prd_2"], tags: ["summer", "sale"] });
        await cli(["store", "products", "bulk", "remove-categories", "prd_1", "--categories", "cat_1,cat_2", "--project", "acme"], reply);
        expect(calls.at(-1)!.body).toEqual({ action: "remove_categories", ids: ["prd_1"], categoryIds: ["cat_1", "cat_2"] });
        const j = await cli(["store", "products", "bulk", "remove-tags", "prd_1", "prd_2", "--tags", "old", "--project", "acme", "--json"], reply);
        expect(j.json.data).toEqual({ updated: 1, results: [{ id: "prd_1", ok: false, code: "not_found" }, { id: "prd_2", ok: true }] });
        calls = [];
        const no = await cli(["store", "products", "bulk", "delete", "prd_1", "prd_2", "--project", "acme", "--json"], reply, { env: { PERAFLY_AGENT: "1" } });
        expect([no.code, no.err.error.code, calls.length]).toEqual([2, "confirmation_required", 0]);
        expect(no.err.error.recovery).toBe("perafly store products bulk delete prd_1 prd_2 --project acme --yes");
        for (const argv of [
            ["explode", "prd_1"], ["set-visibility", "prd_1"], ["set-visibility", "prd_1", "--visibility", "hidden", "--tags", "x"], ["set-featured", "prd_1"],
            ["add-tags", "prd_1"], ["add-categories", "prd_1", "--categories", "mugs"], ["delete", "1"], ["delete", "prd_1", "--featured", "--yes"],
            ["add-tags", ...Array.from({ length: 101 }, (_, i) => `prd_${i}`), "--tags", "x"]
        ]) {
            const r = await cli(["store", "products", "bulk", ...argv, "--project", "acme"], reply);
            expect([argv.slice(0, 3).join(" "), r.code]).toEqual([argv.slice(0, 3).join(" "), 2]);
        }
        expect(calls).toHaveLength(0);
        const del = await cli(["store", "products", "bulk", "delete", "prd_1", "prd_2", "--yes", "--project", "acme"], reply);
        expect([del.code, calls.at(-1)!.body]).toEqual([0, { action: "delete", ids: ["prd_1", "prd_2"] }]);
        expect(del.stdout).toContain("Deleted 1 of 2 products.");
    });

    test("export: --out dosyaya yazar; --out yoksa CSV stdout'a, --json'da nesne", async () => {
        const reply = { filename: "products.csv", csv: "slug,name\nmug,Mug\n", count: 1 };
        const out = join(dir, "out.csv");
        const r = await cli(["store", "products", "export", "--out", out, "--ids", "prd_1,prd_2", "--stock", "out", "--project", "acme", "--json"], () => ({ status: 200, json: reply }));
        expect(r.code).toBe(0);
        expect([calls[0]!.method, calls[0]!.path, calls[0]!.body]).toEqual(["POST", `${S}/products/export`, { ids: ["prd_1", "prd_2"], stock: "out" }]);
        // --on-sale / --no-on-sale, --featured / --no-featured: verilmezse gövdede yok, verilirse true ya da false
        await cli(["store", "products", "export", "--on-sale", "--no-featured", "--project", "acme", "--json"], () => ({ status: 200, json: reply }));
        expect(calls.at(-1)!.body).toEqual({ onSale: true, featured: false });
        await cli(["store", "products", "export", "--no-on-sale", "--featured", "--project", "acme", "--json"], () => ({ status: 200, json: reply }));
        expect(calls.at(-1)!.body).toEqual({ onSale: false, featured: true });
        expect(await readFile(out, "utf8")).toBe(reply.csv);
        expect(r.json.data).toMatchObject({ file: out, count: 1 });
        const raw = await cli(["store", "products", "export", "--project", "acme"], () => ({ status: 200, json: reply }));
        expect(raw.stdout).toBe(reply.csv);
        const json = await cli(["store", "products", "export", "--project", "acme", "--json"], () => ({ status: 200, json: reply }));
        expect(json.json.data).toEqual(reply);
    });
});

describe("store categories, tags, discounts, customers", () => {
    test("categories: ağaç girintili; create/update gövdesi; rm onaylı", async () => {
        const ls = await cli(["store", "categories", "ls", "--project", "acme"], () => ({ status: 200, json: { data: [{ id: "cat_2", name: "Mugs", slug: "mugs", parentId: "cat_1", productCount: 2 }, { id: "cat_1", name: "Kitchen", slug: "kitchen", parentId: null, productCount: 5 }] } }));
        expect(ls.stdout).toMatch(/cat_1\s+Kitchen[\s\S]*cat_2\s+ {2}Mugs/);
        await cli(["store", "categories", "create", "--name", "Cups", "--parent", "cat_1", "--project", "acme"], (c) => ({ status: 201, json: { id: "cat_3", ...c.body } }));
        expect([calls.at(-1)!.method, calls.at(-1)!.path, calls.at(-1)!.body]).toEqual(["POST", `${S}/categories`, { name: "Cups", parentId: "cat_1" }]);
        await cli(["store", "categories", "update", "cat_3", "--parent", "none", "--position", "2", "--project", "acme"], (c) => ({ status: 200, json: { id: "cat_3", name: "Cups", ...c.body } }));
        expect([calls.at(-1)!.method, calls.at(-1)!.path, calls.at(-1)!.body]).toEqual(["PATCH", `${S}/categories/cat_3`, { parentId: null, position: 2 }]);
        const no = await cli(["store", "categories", "rm", "cat_3", "--project", "acme"], () => undefined);
        expect(no.code).toBe(2);
        await cli(["store", "categories", "rm", "cat_3", "--yes", "--project", "acme"], () => ({ status: 204 }));
        expect([calls.at(-1)!.method, calls.at(-1)!.path]).toEqual(["DELETE", `${S}/categories/cat_3`]);
        const t = await cli(["store", "tags", "--project", "acme", "--json"], () => ({ status: 200, json: { data: [{ tag: "new", count: 3 }] } }));
        expect([calls.at(-1)!.path, t.json.data]).toEqual([`${S}/tags`, [{ tag: "new", count: 3 }]]);
    });

    test("discounts: bayraklar kind/value'ya çevrilir; çelişen bayraklar ağa gitmez; --no-automatic sorguda false", async () => {
        await cli(["store", "discounts", "create", "--name", "Welcome", "--code", "WELCOME10", "--percent", "10", "--min-subtotal", "50000", "--project", "acme"], (c) => ({ status: 201, json: { id: "dsc_1", status: "active", ...c.body } }));
        expect(calls.at(-1)!.body).toEqual({ name: "Welcome", code: "WELCOME10", automatic: false, kind: "percent", value: 10, minSubtotalMinor: 50000 });
        await cli(["store", "discounts", "create", "--name", "Ship", "--automatic", "--free-shipping", "--project", "acme"], (c) => ({ status: 201, json: { id: "dsc_2", ...c.body } }));
        expect(calls.at(-1)!.body).toEqual({ name: "Ship", code: null, automatic: true, kind: "free_shipping", value: 0 });
        calls = [];
        for (const argv of [["--percent", "10", "--amount", "100"], ["--code", "X", "--automatic", "--percent", "5"], ["--percent", "101"], []]) {
            const r = await cli(["store", "discounts", "create", "--name", "Bad", ...argv, "--project", "acme"], () => undefined);
            expect([argv.join(" "), r.code]).toEqual([argv.join(" "), 2]);
        }
        expect(calls).toHaveLength(0);
        await cli(["store", "discounts", "ls", "--no-automatic", "--status", "active", "--project", "acme"], () => ({ status: 200, json: { data: [], total: 0, limit: 50, offset: 0 } }));
        expect([calls.at(-1)!.query.get("automatic"), calls.at(-1)!.query.get("status")]).toEqual(["false", "active"]);
        await cli(["store", "discounts", "update", "dsc_1", "--enabled", "off", "--project", "acme"], (c) => ({ status: 200, json: { id: "dsc_1", name: "Welcome", ...c.body } }));
        expect([calls.at(-1)!.method, calls.at(-1)!.path, calls.at(-1)!.body]).toEqual(["PATCH", `${S}/discounts/dsc_1`, { enabled: false }]);
        await cli(["store", "discounts", "rm", "dsc_1", "--yes", "--project", "acme"], () => ({ status: 204 }));
        expect(calls.at(-1)!.method).toBe("DELETE");
    });

    test("customers: liste ve düzenleme; etiketler tam liste", async () => {
        const ls = await cli(["store", "customers", "ls", "--marketing", "--project", "acme", "--json"], () => ({ status: 200, json: { data: [{ id: "cus_1", name: "Ada", email: "ada@example.com", orderCount: 2, totalSpentMinor: 100000 }], total: 1, limit: 50, offset: 0 } }));
        expect([calls[0]!.query.get("marketing"), ls.json.pagination.nextOffset]).toEqual(["true", null]);
        await cli(["store", "customers", "update", "cus_1", "--tags", "vip, wholesale", "--phone", "none", "--marketing", "off", "--project", "acme"], (c) => ({ status: 200, json: { id: "cus_1", name: "Ada", ...c.body } }));
        expect([calls.at(-1)!.method, calls.at(-1)!.path, calls.at(-1)!.body]).toEqual(["PATCH", `${S}/customers/cus_1`, { phone: null, tags: ["vip", "wholesale"], acceptsMarketing: false }]);
    });
});

describe("store orders", () => {
    test("ls: görünüm ve filtreler; boş varsayılan liste bekleyenleri anlatır", async () => {
        const r = await cli(["store", "orders", "ls", "--view", "unfulfilled", "--payment-status", "paid,partially_refunded", "--attention", "--project", "acme"], () => ({ status: 200, json: { data: [order()], total: 1, limit: 50, offset: 0 } }));
        expect([calls[0]!.query.get("view"), calls[0]!.query.get("paymentStatus"), calls[0]!.query.get("attention")]).toEqual(["unfulfilled", "paid,partially_refunded", "true"]);
        expect(r.stdout).toMatch(/#1001\s+ord_1/);
        const empty = await cli(["store", "orders", "ls", "--project", "acme"], () => ({ status: 200, json: { data: [], total: 0, limit: 50, offset: 0 } }));
        expect(empty.stdout).toContain("--view pending");
        const get = await cli(["store", "orders", "get", "rec_9", "--project", "acme"], () => ({ status: 200, json: order({ id: "rec_9" }) }));
        expect([get.code, calls.at(-1)!.path]).toEqual([0, `${S}/orders/rec_9/details`]);
        expect(get.stdout).toMatch(/l1\s+Mug\s+2/);
    });

    test("fulfill (ve eski ad store fulfill): ord_ ve rec_; --line kısmi kargo; bozuk kimlik ağa gitmez", async () => {
        await cli(["store", "orders", "fulfill", "ord_1", "--line", "l1=1", "--carrier", "Aras", "--no-notify", "--project", "acme"], () => ({ status: 200, json: order({ fulfillmentStatus: "partial" }) }));
        expect([calls[0]!.method, calls[0]!.path, calls[0]!.body]).toEqual(["POST", `${S}/orders/ord_1/fulfill`, { notify: false, lines: [{ line: "l1", quantity: 1 }], carrier: "Aras" }]);
        const alias = await cli(["store", "fulfill", "rec_7", "--tracking-number", "123", "--project", "acme"], () => ({ status: 200, json: order({ number: 7, fulfillmentStatus: "fulfilled" }) }));
        expect([alias.code, calls.at(-1)!.path, calls.at(-1)!.body]).toEqual([0, `${S}/orders/rec_7/fulfill`, { notify: true, trackingNumber: "123" }]);
        expect(alias.stdout).toContain("Order #7 is marked as shipped; the customer was emailed.");
        calls = [];
        const bad = await cli(["store", "fulfill", "7", "--project", "acme"], () => undefined);
        const badLine = await cli(["store", "orders", "fulfill", "ord_1", "--line", "l1", "--project", "acme"], () => undefined);
        expect([bad.code, badLine.code, calls.length]).toEqual([2, 2, 0]);
    });

    test("refund: --yes olmadan istek yok; --yes ile Idempotency-Key ve gövde; 403'te tam giriş önerilir (çıkış 10)", async () => {
        const no = await cli(["store", "orders", "refund", "ord_1", "--amount", "4990", "--project", "acme", "--json"], () => undefined, { env: { PERAFLY_AGENT: "1" } });
        expect([no.code, no.err.error.code, calls.length]).toEqual([2, "confirmation_required", 0]);
        expect(no.err.error.recovery).toContain("--yes");
        const ok = await cli(["store", "orders", "refund", "ord_1", "--amount", "4990", "--reason", "Damaged", "--restock", "l1=1", "--yes", "--project", "acme"],
            () => ({ status: 200, json: order({ refunds: [{ id: "rfn_1", amountMinor: 4990, status: "pending" }] }) }));
        expect(ok.code).toBe(0);
        expect([calls[0]!.method, calls[0]!.path, calls[0]!.body]).toEqual(["POST", `${S}/orders/ord_1/refund`, { notify: true, amountMinor: 4990, reason: "Damaged", restock: [{ line: "l1", quantity: 1 }] }]);
        expect(header(calls[0]!, "Idempotency-Key")).toMatch(/^pf-[0-9a-f-]{36}$/);
        expect(ok.stdout).toMatch(/Refund of TRY\s?49\.90 on order #1001 is pending until Efespay confirms it\./);
        const denied = await cli(["store", "orders", "refund", "ord_1", "--yes", "--project", "acme", "--json"], () => ({ status: 403, json: { status: 403, code: "forbidden", title: "Not allowed for agent keys" } }));
        expect([denied.code, denied.err.error.code]).toEqual([10, "forbidden"]);
        expect(denied.err.error.message).toContain("full sign-in");
        // `recovery` çalıştırılabilir tek komuttur; yinelenecek komut iletidedir
        expect(denied.err.error.recovery).toBe("perafly login --access full");
        expect(denied.err.error.message).toMatch(/then run it again: perafly store orders refund ord_1 .*--yes$/);
        expect(denied.err.error.message).toContain("projects.write and billing.manage");
        // Askıdaki takım yeniden girişle çözülmez: `team_suspended` olduğu gibi geçer, giriş önerilmez
        const susp = await cli(["store", "orders", "refund", "ord_1", "--yes", "--project", "acme", "--json"], () => ({ status: 403, json: { status: 403, code: "team_suspended", title: "The team is suspended" } }));
        expect([susp.code, susp.err.error.code, susp.err.error.recovery]).toEqual([10, "team_suspended", null]);
        expect(susp.err.error.message).not.toContain("person's job");
        // Önerilen komut koşulan komutun kendisidir: tutar, neden, stoğa dönen satırlar ve `--no-notify` düşmez
        const sent = calls.length;
        const flagged = await cli(["store", "orders", "refund", "ord_1", "--amount", "4990", "--reason", "Damaged in transit", "--restock", "l1=1", "--restock", "l2=2", "--no-notify", "--project", "acme", "--json"], () => undefined);
        expect([flagged.err.error.code, calls.length]).toEqual(["confirmation_required", sent]);
        expect(flagged.err.error.recovery).toBe("perafly store orders refund ord_1 --amount 4990 --reason 'Damaged in transit' --restock l1=1 --restock l2=2 --no-notify --project acme --yes");
        const zero = await cli(["store", "orders", "refund", "ord_1", "--amount", "0", "--yes", "--project", "acme"], () => undefined);
        expect(zero.code).toBe(2);
    });

    test("cancel: siparişi okur; onay ister; Idempotency-Key gider; ödenmişte 403 kişinin girişini ister", async () => {
        const handler: Handler = (c) => (c.method === "GET" ? { status: 200, json: order() } : { status: 200, json: order({ status: "cancelled", refunds: [{ id: "rfn_1", amountMinor: 54800, status: "pending" }] }) });
        const no = await cli(["store", "orders", "cancel", "ord_1", "--project", "acme", "--json"], handler);
        expect([no.code, no.err.error.code, writes().length]).toEqual([2, "confirmation_required", 0]);
        expect(no.err.error.message).toContain("refunded to the customer first");
        const ok = await cli(["store", "orders", "cancel", "ord_1", "--reason", "Out of stock", "--no-restock", "--yes", "--project", "acme"], handler);
        expect(ok.code).toBe(0);
        const post = writes()[0]!;
        expect([post.path, post.body]).toEqual([`${S}/orders/ord_1/cancel`, { restock: false, notify: true, reason: "Out of stock" }]);
        expect(header(post, "Idempotency-Key")).toMatch(/^pf-/);
        const denied = await cli(["store", "orders", "cancel", "ord_1", "--yes", "--project", "acme", "--json"], (c) => (c.method === "GET" ? { status: 200, json: order() } : { status: 403, json: { status: 403, code: "forbidden", title: "Forbidden" } }));
        expect([denied.code, denied.err.error.recovery]).toEqual([10, "perafly login --access full"]);
        expect(denied.err.error.message).toMatch(/then run it again: perafly store orders cancel ord_1 .*--yes$/);
        // Önerilen komut koşulan komutun kendisidir: `--no-restock` ve `--no-notify` düşerse yineleyen kişi stoğu geri alır, müşteriye e-posta gider
        const flagged = await cli(["store", "orders", "cancel", "ord_1", "--reason", "Out of stock", "--no-restock", "--no-notify", "--project", "acme", "--json"], handler);
        expect([flagged.err.error.code, flagged.err.error.recovery]).toEqual(["confirmation_required", "perafly store orders cancel ord_1 --reason 'Out of stock' --no-restock --no-notify --project acme --yes"]);
        const deniedFlagged = await cli(["store", "orders", "cancel", "ord_1", "--no-notify", "--yes", "--project", "acme", "--json"], (c) => (c.method === "GET" ? { status: 200, json: order() } : { status: 403, json: { status: 403, code: "forbidden", title: "Forbidden" } }));
        expect(deniedFlagged.err.error.message).toMatch(/then run it again: perafly store orders cancel ord_1 --no-notify --project acme --yes$/);
        // Ödenmemiş siparişin 403'ü olduğu gibi geçer
        const unpaid = await cli(["store", "orders", "cancel", "ord_1", "--yes", "--project", "acme", "--json"], (c) => (c.method === "GET" ? { status: 200, json: order({ status: "pending_payment", paymentStatus: "pending" }) } : { status: 403, json: { status: 403, code: "forbidden", title: "Forbidden" } }));
        expect([unpaid.code, unpaid.err.error.recovery]).toEqual([10, null]);
    });

    test("note metni birleştirir; export --out dosyaya; 402 plan özelliği çıkış 30", async () => {
        await cli(["store", "orders", "note", "ord_1", "Called", "the", "customer", "--project", "acme"], () => ({ status: 200, json: order() }));
        expect([calls.at(-1)!.path, calls.at(-1)!.body]).toEqual([`${S}/orders/ord_1/notes`, { text: "Called the customer" }]);
        const out = join(dir, "orders.csv");
        const r = await cli(["store", "orders", "export", "--out", out, "--view", "fulfilled", "--from", "2026-12-01", "--project", "acme"], () => ({ status: 200, json: { filename: "orders.csv", csv: "number,email\n1001,ada@example.com\n", count: 1 } }));
        expect([r.code, calls.at(-1)!.body]).toEqual([0, { view: "fulfilled", from: "2026-12-01" }]);
        expect(await readFile(out, "utf8")).toContain("1001");
        expect(r.stdout).toBe(`Wrote 1 order to ${out}.\n`);
        const plan = await cli(["store", "orders", "export", "--project", "acme", "--json"], () => ({ status: 402, json: { status: 402, code: "plan_feature_unavailable", title: "Not in plan", feature: "dataExport", upgradeTo: "Team" } }));
        expect([plan.code, plan.err.error.details.feature]).toEqual([30, "dataExport"]);
    });
});

describe("extensions", () => {
    const EXT = { slug: "webhooks", name: { tr: "Kancalar", en: "Webhooks" }, tagline: { en: "Send events" }, category: "automation", connected: false, available: true, settingsSchema: [{ name: "url", type: "url", required: true }, { name: "events", type: "multiselect" }], settings: null, actions: [{ name: "test" }, { name: "rotate-secret" }] };
    const handler: Handler = (c) => {
        if (c.method === "GET") return { status: 200, json: EXT };
        if (c.method === "PUT") return { status: 200, json: { ...EXT, connected: true, settings: c.body.settings, info: { secretLast4: "WXYZ" }, secret: SECRET } };
        return undefined;
    };

    test("ls ve get İngilizce adı gösterir", async () => {
        const ls = await cli(["extensions", "ls", "--project", "acme"], () => ({ status: 200, json: { data: [EXT] } }));
        expect([calls[0]!.path, ls.code]).toEqual(["/v1/projects/acme/extensions", 0]);
        expect(ls.stdout).toMatch(/webhooks\s+Webhooks\s+automation/);
        const get = await cli(["extensions", "get", "webhooks", "--project", "acme"], () => ({ status: 200, json: EXT }));
        expect(get.stdout).toContain("perafly extensions connect webhooks --set");
    });

    test("connect: --set türüne göre gider; sır insan kipinde yalnız stderr'de, stdout'ta yok", async () => {
        const r = await cli(["extensions", "connect", "webhooks", "--set", "url=https://example.com/hook", "--set", "events=order.paid,order.fulfilled", "--project", "acme"], handler);
        expect(r.code).toBe(0);
        expect(calls.map((c) => c.method)).toEqual(["GET", "PUT"]);
        expect([calls[1]!.path, calls[1]!.body]).toEqual(["/v1/projects/acme/extensions/webhooks", { settings: { url: "https://example.com/hook", events: ["order.paid", "order.fulfilled"] } }]);
        expect(r.stdout).not.toContain(SECRET);
        expect(r.stderr).toContain(SECRET);
        expect(r.stderr).toContain("shown once");
        expect(r.stdout).toContain("Connected Webhooks (webhooks).");
    });

    test("connect --json: sır ne stdout'ta ne stderr'de; --show-secret ile yalnız stderr'de", async () => {
        const j = await cli(["extensions", "connect", "webhooks", "--data", "-", "--project", "acme", "--json"], handler, { stdin: '{"url":"https://example.com/hook"}' });
        expect(j.code).toBe(0);
        expect(calls.map((c) => c.method)).toEqual(["PUT"]);
        expect(calls[0]!.body).toEqual({ settings: { url: "https://example.com/hook" } });
        expect(j.stdout + j.stderr).not.toContain(SECRET);
        expect(j.json.data.secret).toBeUndefined();
        expect(j.json.data.secretShown).toBe(false);
        expect(j.stderr).toContain("rotate-secret --show-secret");
        const shown = await cli(["extensions", "connect", "webhooks", "--data", "-", "--show-secret", "--project", "acme", "--json"], handler, { stdin: '{"settings":{"url":"https://example.com/hook"}}' });
        expect(calls.at(-1)!.body).toEqual({ settings: { url: "https://example.com/hook" } });
        expect(shown.stdout).not.toContain(SECRET);
        expect(shown.stderr).toContain(SECRET);
        expect(shown.json.data.secretShown).toBe(true);
    });

    test("action rotate-secret onay ister; test doğrudan çalışır; disconnect onaylı; deliveries --limit", async () => {
        const no = await cli(["extensions", "action", "webhooks", "rotate-secret", "--project", "acme"], () => undefined);
        expect([no.code, calls.length]).toEqual([2, 0]);
        // `--show-secret` önerilen komutta kalır: `--json`'da onsuz yenilenen sır hiç gösterilmez
        const noShow = await cli(["extensions", "action", "webhooks", "rotate-secret", "--show-secret", "--project", "acme", "--json"], () => undefined);
        expect([noShow.err.error.code, noShow.err.error.recovery]).toEqual(["confirmation_required", "perafly extensions action webhooks rotate-secret --show-secret --project acme --yes"]);
        const rot = await cli(["extensions", "action", "webhooks", "rotate-secret", "--yes", "--project", "acme", "--json"], () => ({ status: 200, json: { ok: true, message: null, secret: SECRET } }));
        expect([rot.code, calls.at(-1)!.method, calls.at(-1)!.path]).toEqual([0, "POST", "/v1/projects/acme/extensions/webhooks/actions/rotate-secret"]);
        expect(rot.stdout + rot.stderr).not.toContain(SECRET);
        const t = await cli(["extensions", "action", "webhooks", "test", "--project", "acme"], () => ({ status: 200, json: { ok: false, message: "HTTP 500 from the receiver" } }));
        expect(t.stdout).toContain("Failed: webhooks test. HTTP 500 from the receiver");
        const d = await cli(["extensions", "disconnect", "webhooks", "--project", "acme"], () => undefined);
        expect(d.code).toBe(2);
        await cli(["extensions", "disconnect", "webhooks", "--yes", "--project", "acme"], () => ({ status: 204 }));
        expect(calls.at(-1)!.method).toBe("DELETE");
        const page = { data: [{ id: "hkd_1", event: "order.paid", status: "failed", attempts: 3, responseStatus: 500 }], total: 12, limit: 5, offset: 5 };
        const dl = await cli(["extensions", "deliveries", "webhooks", "--limit", "5", "--offset", "5", "--project", "acme"], () => ({ status: 200, json: page }));
        expect([calls.at(-1)!.path, calls.at(-1)!.query.get("limit"), calls.at(-1)!.query.get("offset")]).toEqual(["/v1/projects/acme/extensions/webhooks/deliveries", "5", "5"]);
        expect(dl.stdout).toContain("6–6 of 12 deliveries. Next page: --offset 10");
        const dj = await cli(["extensions", "deliveries", "webhooks", "--project", "acme", "--json"], () => ({ status: 200, json: page }));
        expect(dj.json).toEqual(page);
        calls = [];
        for (const bad of [["--offset", "-1"], ["--offset", "5001"], ["--limit", "0"]]) expect((await cli(["extensions", "deliveries", "webhooks", ...bad, "--project", "acme"], () => undefined)).code).toBe(2);
        expect(calls).toHaveLength(0);
        // Bağlı olmayan uzantıda iş: 409 extension_not_connected (çıkış 30), bağlama komutu önerilir; bilinmeyen 404 (çıkış 20)
        const nc = await cli(["extensions", "action", "webhooks", "test", "--project", "acme", "--json"], () => ({ status: 409, json: { status: 409, code: "extension_not_connected", title: "Not connected" } }));
        expect([nc.code, nc.err.error.code, nc.err.error.recovery]).toEqual([30, "extension_not_connected", "perafly extensions connect webhooks --project acme"]);
        const nf = await cli(["extensions", "get", "nope", "--project", "acme", "--json"], () => undefined);
        expect([nf.code, nf.err.error.code]).toEqual([20, "not_found"]);
        const bad = await cli(["extensions", "get", "Web Hooks", "--project", "acme"], () => undefined);
        expect(bad.code).toBe(2);
    });
});

describe("store setup", () => {
    test("setup created/existing listesini okur; yayınlanabilir anahtar kurulumla gelir", async () => {
        const first = await cli(["store", "setup", "--project", "acme"], () => ({ status: 200, json: { created: ["settings", "role:store-manager", "key:publishable"], existing: [], settings: {} } }));
        expect([first.code, calls[0]!.method, calls[0]!.path]).toEqual([0, "POST", `${S}/setup`]);
        expect(first.stdout).toContain("the publishable data key the storefront reads with (perafly data keys)");
        expect(first.stdout).toContain("perafly store payments connect");
        const again = await cli(["store", "setup", "--project", "acme", "--json"], () => ({ status: 200, json: { created: [], existing: ["settings", "role:store-manager", "key:publishable"], settings: {} } }));
        expect(again.json.data.existing).toContain("key:publishable");
        const human = await cli(["store", "setup", "--project", "acme"], () => ({ status: 200, json: { created: ["key:publishable"], existing: ["settings", "role:store-manager"], settings: {} } }));
        expect(human.stdout).toMatch(/Already there: the store settings, the store-manager site role\./);
    });
});

describe("yerel MCP ve eşleme", () => {
    test("ticaret araçları barındırılan MCP ile aynı ayrılır", () => {
        const names = new Set(operationSpecs().map((s) => s.operationId));
        for (const op of ["getStoreSummary", "listStoreOrders", "getStoreOrderDetails", "exportStoreProducts", "listExtensions", "getExtension", "listExtensionDeliveries"]) expect([op, OPERATION_PERMISSION[op]]).toEqual([op, "projects.read"]);
        for (const op of ["createStoreProduct", "adjustStoreStock", "bulkStoreProducts", "importStoreProducts", "createStoreDiscount", "updateStoreCustomer", "cancelStoreOrder", "addStoreOrderNote"]) expect([op, OPERATION_PERMISSION[op]]).toEqual([op, "projects.write"]);
        for (const op of ["getStorefront", "listCatalogProducts", "getCatalogProduct", "listCatalogCategories", "quoteStoreCart", "refundStoreOrder", "exportStoreOrders", "connectExtension", "disconnectExtension", "runExtensionAction", "listAssistantConnections", "revokeAssistantConnection"]) {
            expect([op, HIDDEN_OPERATIONS.has(op), names.has(op), op in OPERATION_PERMISSION]).toEqual([op, true, false, false]);
        }
        expect(names.has("adjustStoreStock")).toBe(true);
        const stock = operationSpecs().find((s) => s.operationId === "adjustStoreStock")!;
        expect([stock.method, stock.pathParams, stock.bodyKeys.includes("delta")]).toEqual(["POST", ["project", "product"], true]);
    });

    test("her yeni işlem bir komuta ya da gerekçeli komutsuz listeye düşer", () => {
        const mapped = new Set(Object.values(COMMAND_OPERATIONS).flat());
        for (const op of ["listStoreProducts", "refundStoreOrder", "exportStoreOrders", "connectExtension", "runExtensionAction", "getStoreOrderDetails"]) expect([op, mapped.has(op)]).toEqual([op, true]);
        for (const op of ["getStorefront", "quoteStoreCart", "listAssistantConnections"]) expect(UNMAPPED_OPERATIONS[op]).toBeTruthy();
        expect([COMMAND_OPERATIONS["store products bulk"], "bulkStoreProducts" in UNMAPPED_OPERATIONS]).toEqual([["bulkStoreProducts"], false]);
    });
});

describe("ödeme, uzantı yönetimi ve sipariş ayrıntısı ipuçları", () => {
    const problem = (status: number, code: string, extra: Record<string, unknown> = {}) => ({ status, json: { status, code, title: code, ...extra } });

    test("orders get: vergi, vergi ülkesi, gönderiler ve iadeler", async () => {
        const o = order({
            taxMinor: 9133, taxIncluded: true, taxCountry: "TR",
            fulfillments: [{ id: "ful_1", at: "2026-12-21T09:00:00Z", lines: [{ line: "l1", quantity: 1 }], carrier: "Kargo", trackingNumber: "TRK9" }],
            refunds: [{ id: "rfn_1", at: "2026-12-21T10:00:00Z", amountMinor: 4990, reason: "Damaged", status: "failed" }]
        });
        const r = await cli(["store", "orders", "get", "ord_1", "--project", "acme"], () => ({ status: 200, json: o }));
        expect(r.code).toBe(0);
        expect(r.stdout).toMatch(/tax TRY\s?91\.33 included/);
        expect(r.stdout).toMatch(/Tax country\s+TR/);
        expect(r.stdout).toMatch(/ful_1\s+2026-12-21 09:00\s+l1=1\s+Kargo\s+TRK9/);
        expect(r.stdout).toMatch(/rfn_1\s+2026-12-21 10:00\s+TRY\s?49\.90\s+failed\s+Damaged/);
        const old = await cli(["store", "orders", "get", "ord_1", "--project", "acme"], () => ({ status: 200, json: order({ taxCountry: null }) }));
        expect(old.stdout).not.toContain("Tax country");
        expect(old.stdout).not.toContain("SHIPMENT");
    });

    test("payments disconnect: soru bekleyen siparişlerin iptalini söyler; 409 ödeme sürüyor yeniden denenebilir, bağlantı yerinde", async () => {
        const no = await cli(["store", "payments", "disconnect", "--project", "acme", "--json"], () => undefined);
        expect(no.err.error.message).toContain("Orders awaiting payment are cancelled");
        const busy = await cli(["store", "payments", "disconnect", "--yes", "--project", "acme", "--json"], () => problem(409, "store_payment_in_progress"));
        expect([busy.code, busy.err.error.code, busy.err.error.retryable, busy.err.error.recovery]).toEqual([30, "store_payment_in_progress", true, "perafly store payments disconnect --project acme --yes"]);
        expect(busy.err.error.message).toContain("The connection stays");
        const down = await cli(["store", "payments", "disconnect", "--yes", "--project", "acme", "--json"], () => problem(503, "store_payment_unavailable", { detail: "Nothing was charged and the stock was put back. Try again shortly." }));
        expect([down.err.error.code, down.err.error.retryable]).toEqual(["store_payment_unavailable", true]);
        expect(down.err.error.message).not.toContain("stock was put back");
    });

    test("payments connect: anahtar değişiminde 409 eski bağlantının kaldığını söyler; anahtar hiçbir çıktıda yok", async () => {
        const key = `efp_live_sk_${"k".repeat(24)}`;
        const r = await cli(["store", "payments", "connect", "--project", "acme", "--json"], () => problem(409, "store_payment_in_progress"), { stdin: key });
        expect([r.code, r.err.error.retryable, r.err.error.recovery]).toEqual([30, true, "perafly store payments connect --project acme"]);
        expect(r.err.error.message).toContain("The key was not changed");
        expect(r.stdout + r.stderr).not.toContain(key);
    });

    test("orders cancel (ödenmemiş): 503 iptal edilmediğini söyler; refund: anahtar yoksa bağlama komutu", async () => {
        const unpaid = (c: Call): Reply => (c.method === "GET" ? { status: 200, json: order({ status: "pending_payment", paymentStatus: "pending" }) } : problem(503, "store_payment_unavailable"));
        const r = await cli(["store", "orders", "cancel", "ord_1", "--yes", "--project", "acme", "--json"], unpaid);
        expect([r.err.error.code, r.err.error.retryable, r.err.error.recovery]).toEqual(["store_payment_unavailable", true, "perafly store orders cancel ord_1 --project acme --yes"]);
        expect(r.err.error.message).toContain("The order is not cancelled");
        const nk = await cli(["store", "orders", "refund", "ord_1", "--yes", "--project", "acme", "--json"], () => problem(409, "store_payments_not_configured"));
        expect([nk.code, nk.err.error.recovery]).toEqual([30, "perafly store payments connect --project acme"]);
    });

    test("hata details'i variant taşır; store_importing ve store_conflict yeniden denenebilir", async () => {
        const v = await cli(["store", "products", "stock", "prd_1", "--delta", "-1", "--project", "acme", "--json"], () => problem(409, "store_stock_conflict", { available: 0, variant: "var_2" }));
        expect([v.err.error.details.variant, v.err.error.details.available]).toEqual(["var_2", 0]);
        const imp = await cli(["store", "products", "ls", "--project", "acme", "--json"], () => problem(409, "store_importing"));
        expect(imp.err.error.retryable).toBe(true);
    });

    test("extensions: manageable false get'te yazılır, --json alanı olduğu gibi; yönetme 403'ü tam girişi önerir; test 429 sınırı söyler", async () => {
        const ro = { slug: "webhooks", name: { en: "Webhooks" }, connected: true, status: "connected", manageable: false, settings: null, lastError: null, info: {}, settingsSchema: [{ name: "url", type: "url" }], actions: [{ name: "test" }], hasDeliveries: true };
        const get = await cli(["extensions", "get", "webhooks", "--project", "acme"], () => ({ status: 200, json: ro }));
        expect(get.stdout).toMatch(/Manage\s+not with this sign-in/);
        expect(get.stdout).not.toContain("perafly extensions connect webhooks --set");
        expect(get.stdout).not.toContain("perafly extensions deliveries");
        const j = await cli(["extensions", "get", "webhooks", "--project", "acme", "--json"], () => ({ status: 200, json: ro }));
        expect(j.json.data.manageable).toBe(false);
        const ls = await cli(["extensions", "ls", "--project", "acme"], () => ({ status: 200, json: { data: [ro] } }));
        expect(ls.stdout).toContain("connected (read only)");
        const denied = await cli(["extensions", "disconnect", "webhooks", "--yes", "--project", "acme", "--json"], () => problem(403, "forbidden"));
        expect([denied.code, denied.err.error.recovery]).toEqual([10, "perafly login --access full"]);
        expect(denied.err.error.message).toContain("Sign in with full access, then run it again: perafly extensions disconnect webhooks --project acme --yes");
        expect(denied.err.error.message).toContain("Read-only keys and agent profiles");
        // Bağlamanın ayarları (alıcının adresi) iletiye yazılmaz: ileti aynı komutu yinelemeyi söyler
        const noEcho = await cli(["extensions", "connect", "webhooks", "--set", "url=https://hooks.example/T0/s3cr3t-path", "--project", "acme", "--json"],
            (c) => (c.method === "GET" ? { status: 200, json: ro } : problem(403, "forbidden")));
        expect([noEcho.code, noEcho.err.error.recovery]).toEqual([10, "perafly login --access full"]);
        expect(noEcho.err.error.message).toMatch(/Sign in with full access, then run the same command again\.$/);
        expect(noEcho.stderr + noEcho.stdout).not.toContain("hooks.example");
        const paged = await cli(["extensions", "deliveries", "webhooks", "--limit", "20", "--offset", "40", "--project", "acme", "--json"], () => problem(403, "forbidden"));
        expect(paged.err.error.message).toMatch(/then run it again: perafly extensions deliveries webhooks --limit 20 --offset 40 --project acme$/);
        const susp = await cli(["extensions", "connect", "webhooks", "--project", "acme", "--json"], () => problem(403, "team_suspended"));
        expect(susp.err.error.recovery).toBeNull();
        const many = await cli(["extensions", "action", "order-report", "test", "--project", "acme", "--json"], () => problem(429, "rate_limited", { retryAfterSeconds: 7200 }));
        expect([many.code, many.err.error.retryable, many.err.error.recovery]).toEqual([40, true, "perafly extensions action order-report test --project acme"]);
        expect(many.err.error.message).toContain("5 test reports a day (UTC)");
        expect(many.err.error.message).toContain("Try again in about 2 hours.");
    });
});
