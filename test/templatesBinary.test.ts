/**
 * Tek dosya ikilide site şablonları: `scripts/build-binary.mjs` yükü `__PERAFLY_EMBEDDED_TEMPLATES__` olarak gömer.
 * Derleme tanımları (`define`) burada genel değişkenle taklit edilir: `typeof __PERAFLY_BINARY__` tanımsız adı
 * `globalThis`'ten okur. Gömülü yük yoksa ikili `templates_unavailable` verir ve npm paketini gösterir.
 */
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, describe, expect, test, vi } from "vitest";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const g = globalThis as Record<string, unknown>;

const freshPayload = async () => {
    vi.resetModules();
    return import("../src/templates/payload.js");
};

afterEach(() => {
    delete g.__PERAFLY_BINARY__;
    delete g.__PERAFLY_EMBEDDED_TEMPLATES__;
    vi.resetModules();
});

describe("tek dosya ikilide şablonlar", () => {
    test("gömülü yük yoksa templates_unavailable (çıkış 1) ve npx perafly init önerilir; paketin yanındaki dosyaya bakılmaz", async () => {
        g.__PERAFLY_BINARY__ = true;
        const { loadPayload } = await freshPayload();
        await expect(loadPayload()).rejects.toMatchObject({ code: "templates_unavailable", exitCode: 1, recovery: "npx perafly init --template <name>" });
        await expect(loadPayload()).rejects.toThrow(/npx perafly init --template/);
    });

    test("gömülü yük paketleme betiğinin çıktısıdır ve dosyadaki gibi doğrulanır", async () => {
        const dir = await mkdtemp(join(tmpdir(), "pf-tbin-"));
        try {
            const out = join(dir, "templates.json");
            await promisify(execFile)(process.execPath, [join(ROOT, "scripts", "templates-pack.mjs"), "--out", out], { cwd: ROOT });
            g.__PERAFLY_BINARY__ = true;
            g.__PERAFLY_EMBEDDED_TEMPLATES__ = await readFile(out, "utf8");
            const { loadPayload } = await freshPayload();
            const payload = await loadPayload();
            expect(Object.keys(payload.templates).sort()).toEqual(["content", "shop"]);
            expect(payload.templates.shop!.map((f) => f.path)).toEqual(expect.arrayContaining([".env.example", "package.json", "content/products.csv"]));
            // Bozuk gömülü yük de reddedilir
            g.__PERAFLY_EMBEDDED_TEMPLATES__ = JSON.stringify({ format: 1, templates: { shop: { files: [{ path: ".env", encoding: "utf8", data: "A=b" }] } } });
            const again = await freshPayload();
            await expect(again.loadPayload()).rejects.toMatchObject({ code: "invalid_install" });
        } finally {
            await rm(dir, { recursive: true, force: true });
        }
    });

    test("ikili derleme betiği paketleme betiğini çalıştırır ve yükü gömer", async () => {
        const script = await readFile(join(ROOT, "scripts", "build-binary.mjs"), "utf8");
        expect(script).toMatch(/templates-pack\.mjs/);
        expect(script).toMatch(/__PERAFLY_EMBEDDED_TEMPLATES__:\s*JSON\.stringify\(templates\)/);
    });
});
