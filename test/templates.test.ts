/**
 * Site şablonları (`perafly templates`, `perafly init --template`): paketleme betiği (`scripts/templates-pack.mjs`)
 * derleme çıktısını, kilit ve ortam dosyalarını dışarıda bırakır ve kayıtla aynı adları üretir; yük okunurken her yol
 * yeniden denetlenir (kökten çıkan, mutlak, `..`, dışlanan ad reddedilir); kopya yalnız hedef klasöre yazar, var olan
 * dosyada `--force` olmadan hiçbir şey yazmaz, bağlantı izlemez, çalıştırılabilir bit bırakmaz; `--json` biçimi.
 * Ağ yok: CLI düzeyindeki sınamalar paketteki yük yerine küçük bir sahte yük okur.
 */
import { execFile } from "node:child_process";
import { lstat, mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile, chmod } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const FAKE = vi.hoisted(() => ({
    format: 1,
    templates: {
        shop: {
            files: [
                { path: "package.json", encoding: "utf8", data: JSON.stringify({ name: "shop", dependencies: { next: "^16.0.0" } }) },
                { path: "app/page.tsx", encoding: "utf8", data: "export default function Page() { return null; }\n" },
                { path: "content/products.csv", encoding: "utf8", data: "slug,name\nkupa,Kupa\n" },
                { path: "public/images/dot.bin", encoding: "base64", data: Buffer.from([0, 1, 2, 255]).toString("base64") }
            ]
        },
        content: { files: [{ path: "package.json", encoding: "utf8", data: JSON.stringify({ name: "content", dependencies: { next: "^16.0.0" } }) }] }
    }
}));

vi.mock("../src/templates/payload.js", async (importOriginal) => {
    const mod = await importOriginal<typeof import("../src/templates/payload.js")>();
    return { ...mod, loadPayload: async () => mod.parsePayload(JSON.stringify(FAKE)) };
});

import { run } from "../src/cli.js";
import { setKeyringLoaderForTests } from "../src/auth/store.js";
import { copyTemplate } from "../src/templates/copy.js";
import { ENV_EXAMPLE_PATH, isExcludedTemplatePath, isSafeEnvExample, parsePayload, safeTemplatePath, type TemplateFile } from "../src/templates/payload.js";
import { TEMPLATES } from "../src/templates/registry.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const exec = promisify(execFile);

class Sink extends Writable {
    text = "";
    isTTY = false;
    override _write(chunk: any, _enc: string, cb: () => void) {
        this.text += chunk.toString();
        cb();
    }
}

let home: string;
let work: string;
const savedHome = process.env.PERAFLY_HOME;

beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), "pf-home-"));
    process.env.PERAFLY_HOME = home;
    work = await mkdtemp(join(tmpdir(), "pf-tpl-"));
    setKeyringLoaderForTests(async () => null);
});
afterEach(async () => {
    if (savedHome === undefined) delete process.env.PERAFLY_HOME;
    else process.env.PERAFLY_HOME = savedHome;
    setKeyringLoaderForTests(null);
    await rm(home, { recursive: true, force: true });
    await rm(work, { recursive: true, force: true });
});

const cli = async (argv: string[]) => {
    const stdout = new Sink();
    const stderr = new Sink();
    const stdin = Object.assign(new Sink(), { isTTY: false }) as any;
    const fetch = (async () => {
        throw new Error("no network in template tests");
    }) as unknown as typeof globalThis.fetch;
    const code = await run(argv, { env: { PERAFLY_HOME: home, PERAFLY_API_URL: "https://api.perafly.test", PERAFLY_CREDENTIAL_STORE: "plaintext" }, fetch, sleep: async () => undefined, stdout, stderr, stdin });
    const parse = (text: string) => {
        try {
            return JSON.parse(text.trim().split("\n").pop()!);
        } catch {
            return null;
        }
    };
    return { code, stdout: stdout.text, stderr: stderr.text, json: parse(stdout.text), err: parse(stderr.text) };
};

const file = (path: string, text = "x"): TemplateFile => ({ path, bytes: Buffer.from(text) });
const exists = (path: string) => stat(path).then(() => true, () => false);
const payloadWith = (path: unknown) => JSON.stringify({ format: 1, templates: { shop: { files: [{ path: "package.json", encoding: "utf8", data: "{}" }, { path, encoding: "utf8", data: "x" }] } } });

describe("paketleme betiği", () => {
    test("iki şablon, kayıttaki adlar ve klasörler; derleme çıktısı, kilit, ortam dosyası ve perafly.jsonc yok; CLI yükü kabul eder", async () => {
        const out = join(work, "templates.json");
        await exec(process.execPath, [join(ROOT, "scripts", "templates-pack.mjs"), "--out", out], { cwd: ROOT });
        const text = await readFile(out, "utf8");
        const raw = JSON.parse(text);
        expect(Object.keys(raw.templates).sort()).toEqual(TEMPLATES.map((t) => t.name).sort());
        for (const t of TEMPLATES) expect(raw.templates[t.name].source).toBe(t.source);
        const payload = parsePayload(text);
        for (const [name, files] of Object.entries(payload.templates)) {
            const paths = files.map((f) => f.path);
            expect(paths, name).toContain("package.json");
            expect(paths, name).toContain("content/schema.json");
            // Kökte yalnız adlardan üretilmiş .env.example (README'nin `cp .env.example .env.local` adımı için)
            const env = files.find((f) => f.path === ENV_EXAMPLE_PATH);
            expect(env, name).toBeTruthy();
            expect(isSafeEnvExample(env!.bytes), name).toBe(true);
            expect(env!.bytes.toString("utf8"), name).toMatch(/^PERAFLY_PROJECT_ID=$/m);
            expect(env!.bytes.toString("utf8"), name).toMatch(/^PERAFLY_PUBLISHABLE_KEY=$/m);
            for (const p of paths.filter((x) => x !== ENV_EXAMPLE_PATH)) {
                expect(p, name).not.toMatch(/(^|\/)(node_modules|\.next|\.git|\.perafly|\.vercel)\//);
                expect(p, name).not.toMatch(/(^|\/)\.env($|\.)/);
                expect(p, name).not.toMatch(/\.tsbuildinfo$|(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|next-env\.d\.ts)$|\.(tgz|tar|zip)$/);
                expect(p, name).not.toBe("perafly.jsonc");
                expect(isExcludedTemplatePath(p), p).toBe(false);
            }
        }
        expect(payload.templates.shop!.map((f) => f.path)).toEqual(expect.arrayContaining(["content/products.csv", "content/store-settings.json", "scripts/seed.mjs"]));
        // Kaynakta duran derleme çıktısı gerçekten atlandı
        const sourceFiles = await readdir(join(ROOT, "examples", "content-site"));
        if (sourceFiles.includes("tsconfig.tsbuildinfo")) expect(payload.templates.content!.some((f) => f.path === "tsconfig.tsbuildinfo")).toBe(false);
    });

    test("dışlama kuralları", () => {
        for (const p of ["node_modules/x/index.js", "app/node_modules/x.js", ".next/cache/a", ".env", ".env.local", ".env.example", "lib/.env.production", "tsconfig.tsbuildinfo", "package-lock.json", "sub/yarn.lock", "pnpm-lock.yaml", "next-env.d.ts", "site.tgz", "a/b.tar.gz", "x.zip", "perafly.jsonc", "out/index.html", "dist/a.js", "build/a.js", ".npmrc", ".git/config", ".perafly/project.json", ".DS_Store"]) {
            expect(isExcludedTemplatePath(p), p).toBe(true);
        }
        for (const p of ["package.json", "app/page.tsx", "lib/build/x.ts", "content/perafly.jsonc", "lib/environment.ts", "public/images/a.svg", ".gitignore"]) {
            expect(isExcludedTemplatePath(p), p).toBe(false);
        }
    });
});

describe("yük doğrulaması", () => {
    test("kökten çıkan, mutlak ve garip yollar reddedilir", () => {
        for (const p of ["../x", "a/../../x", "a/./b", "./a", "/etc/passwd", "C:x", "c:/x", "a\\b", "..\\x", "", "a//b", "a/", ".", "..", "a\u0000b", "a\nb", "a:b", "x.", "a /b", 42, null]) {
            expect(safeTemplatePath(p), String(p)).toBeNull();
            expect(() => parsePayload(payloadWith(p)), String(p)).toThrow(/damaged/);
        }
        expect(safeTemplatePath("app/(site)/[slug]/page.tsx")).toEqual(["app", "(site)", "[slug]", "page.tsx"]);
    });

    test("dışlanan ad, çift ad (harf duyarsız), dosyanın altındaki yol, bilinmeyen biçim reddedilir", () => {
        for (const p of ["node_modules/a.js", ".env", ".env.local", "perafly.jsonc", "tsconfig.tsbuildinfo", "package-lock.json"]) expect(() => parsePayload(payloadWith(p)), p).toThrow(/must not be in a template/);
        expect(() => parsePayload(payloadWith("PACKAGE.json"))).toThrow(/twice/);
        // .env.example yalnız kökte ve yalnız değersiz `ADI=` / açıklama satırlarıyla
        const envWith = (path: string, data: string) => JSON.stringify({ format: 1, templates: { shop: { files: [{ path: "package.json", encoding: "utf8", data: "{}" }, { path, encoding: "utf8", data }] } } });
        expect(parsePayload(envWith(".env.example", "# names\nPERAFLY_PROJECT_ID=\n\n# SITE_URL=\n")).templates.shop!.map((f) => f.path)).toContain(".env.example");
        for (const data of ["PERAFLY_PUBLISHABLE_KEY=pfp_x\n", "export A=\n", "a=\n", "A = \n", "A=\u0000\n", "x".repeat(5000)]) expect(() => parsePayload(envWith(".env.example", data)), data.slice(0, 30)).toThrow(/carries values/);
        for (const path of ["lib/.env.example", ".ENV.EXAMPLE", ".env.example.local"]) expect(() => parsePayload(envWith(path, "A=\n")), path).toThrow(/must not be in a template/);
        expect(() => parsePayload(payloadWith("package.json/x"))).toThrow(/under a file/);
        expect(() => parsePayload("{")).toThrow(/damaged/);
        expect(() => parsePayload(JSON.stringify({ format: 2, templates: {} }))).toThrow(/damaged/);
        expect(() => parsePayload(JSON.stringify({ format: 1, templates: { "../x": { files: [{ path: "a", encoding: "utf8", data: "" }] } } }))).toThrow(/damaged/);
        try {
            parsePayload(payloadWith("../x"));
        } catch (error: any) {
            expect(error.code).toBe("invalid_install");
            expect(error.exitCode).toBe(1);
        }
    });
});

describe("kopya", () => {
    test("boş klasöre yazar, yoksa klasörü açar; dosyalar 0644", async () => {
        const target = join(work, "new", "site");
        const res = await copyTemplate(target, [file("package.json", "{}"), file("app/(site)/page.tsx", "p"), file("bin/run.sh", "#!/bin/sh\n")]);
        expect(res.written).toEqual(["package.json", "app/(site)/page.tsx", "bin/run.sh"]);
        expect(res.overwritten).toEqual([]);
        expect(await readFile(join(target, "app", "(site)", "page.tsx"), "utf8")).toBe("p");
        if (process.platform !== "win32") expect((await stat(join(target, "bin", "run.sh"))).mode & 0o777).toBe(0o644);
    });

    test("var olan dosya: --force olmadan hiçbir şey yazılmaz (template_files_exist, çıkış 30); --force üzerine yazar, çalıştırılabilir bit gider", async () => {
        await writeFile(join(work, "package.json"), "mine");
        await chmod(join(work, "package.json"), 0o755);
        const err: any = await copyTemplate(work, [file("a.txt", "a"), file("package.json", "{}")]).catch((e) => e);
        expect(err.code).toBe("template_files_exist");
        expect(err.exitCode).toBe(30);
        expect(err.details).toEqual({ files: ["package.json"], count: 1 });
        // Üzerine yazmak kişinin kararıdır: `recovery` komut önermez, yol iletidedir
        expect(err.recovery).toBeNull();
        expect(err.message).toContain("Use an empty folder (--cwd <dir>), or pass --force to overwrite them.");
        expect(await exists(join(work, "a.txt"))).toBe(false);
        expect(await readFile(join(work, "package.json"), "utf8")).toBe("mine");

        const res = await copyTemplate(work, [file("a.txt", "a"), file("package.json", "{}")], { force: true });
        expect(res.overwritten).toEqual(["package.json"]);
        expect(await readFile(join(work, "package.json"), "utf8")).toBe("{}");
        if (process.platform !== "win32") expect((await stat(join(work, "package.json"))).mode & 0o777).toBe(0o644);
    });

    test.skipIf(process.platform === "win32")("bağlantı izlenmez: klasör ya da dosya bağlantısı --force ile bile reddedilir, dışarıya yazılmaz", async () => {
        const outside = await mkdtemp(join(tmpdir(), "pf-outside-"));
        try {
            const site = join(work, "site");
            await mkdir(site);
            await symlink(outside, join(site, "app"));
            let err: any = await copyTemplate(site, [file("package.json"), file("app/page.tsx")], { force: true }).catch((e) => e);
            expect(err.code).toBe("template_unsafe_target");
            expect(await readdir(outside)).toEqual([]);
            expect(await exists(join(site, "package.json"))).toBe(false);

            await rm(join(site, "app"));
            await writeFile(join(outside, "target.txt"), "keep");
            await symlink(join(outside, "target.txt"), join(site, "package.json"));
            err = await copyTemplate(site, [file("package.json", "{}")], { force: true }).catch((e) => e);
            expect(err.code).toBe("template_unsafe_target");
            expect(await readFile(join(outside, "target.txt"), "utf8")).toBe("keep");
            expect((await lstat(join(site, "package.json"))).isSymbolicLink()).toBe(true);
        } finally {
            await rm(outside, { recursive: true, force: true });
        }
    });

    test("güvensiz yol doğrudan verilse de yazılmaz", async () => {
        for (const p of ["../escape.txt", "/abs.txt", "a/../../escape.txt"]) {
            const err: any = await copyTemplate(join(work, "site"), [file(p)]).catch((e) => e);
            expect(err.code, p).toBe("template_unsafe_target");
        }
        expect(await exists(join(work, "escape.txt"))).toBe(false);
    });
});

describe("komutlar", () => {
    test("templates --json: ad ve iki dilli tek satırlık açıklama", async () => {
        const r = await cli(["templates", "--json"]);
        expect(r.code).toBe(0);
        expect(r.json.data.map((t: any) => t.name)).toEqual(["shop", "content"]);
        for (const t of r.json.data) {
            expect(Object.keys(t).sort()).toEqual(["description", "name"]);
            expect(typeof t.description.tr).toBe("string");
            expect(typeof t.description.en).toBe("string");
        }
    });

    test("init --template shop --json: { data: { template, files, next } }; perafly.jsonc çatıya göre yazılır", async () => {
        const target = join(work, "my-shop");
        const r = await cli(["init", "--template", "shop", "--cwd", target, "--json"]);
        expect(r.code).toBe(0);
        expect(r.json.data.template).toBe("shop");
        expect(r.json.data.files).toEqual(["package.json", "app/page.tsx", "content/products.csv", "public/images/dot.bin", "perafly.jsonc"]);
        expect(r.json.data.overwritten).toEqual([]);
        expect(r.json.data.framework).toBe("nextjs");
        expect(r.json.data.project).toBeNull();
        const commands = r.json.data.next.map((s: any) => s.command);
        for (const s of r.json.data.next) expect(Object.keys(s).sort()).toEqual(["command", "description"]);
        expect(commands[0]).toBe("npm install");
        expect(commands).toEqual(expect.arrayContaining(["perafly data apply content/schema.json", "perafly store setup", "perafly store products import content/products.csv", "npx @perafly/admin init --no-builder"]));
        // Yayından sonrası da adımlardadır: site herkese açılır, ödeme bağlanır, panele ilk kişi çağrılır (sıfırdan denemenin bulgusu)
        expect(commands.slice(commands.indexOf("perafly publish"))).toEqual(["perafly publish", "perafly share public", "perafly store payments connect", "perafly users invite <email> --role admin"]);
        expect(r.json.data.next.find((s: any) => s.command === "perafly data apply content/schema.json").description).toContain("--no-hooks");
        // İçerik şablonunun adımları README'sindeki sıradır: yayından sonra herkese açma, Stüdyo'nun taslak önizleme rotası, ilk kişi
        const content = await cli(["init", "--template", "content", "--cwd", join(work, "my-content"), "--json"]);
        const contentCommands = content.json.data.next.map((s: any) => s.command);
        expect(contentCommands.slice(contentCommands.indexOf("perafly publish"))).toEqual(["perafly publish", "perafly share public", "perafly studio --preview-path /api/perafly/preview", "perafly users invite <email> --role admin"]);
        expect(await readFile(join(target, "perafly.jsonc"), "utf8")).toContain('"framework": "nextjs"');
        expect([...(await readFile(join(target, "public", "images", "dot.bin")))]).toEqual([0, 1, 2, 255]);

        // İkinci kez: hiçbir şey yazılmaz, çıkış 30; --force ile yazılır, perafly.jsonc korunur
        const again = await cli(["init", "--template", "shop", "--cwd", target, "--json"]);
        expect(again.code).toBe(30);
        expect(again.err.error.code).toBe("template_files_exist");
        expect(again.err.error.details.count).toBe(4);
        const forced = await cli(["init", "--template", "shop", "--cwd", target, "--json", "--force"]);
        expect(forced.code).toBe(0);
        expect(forced.json.data.overwritten).toHaveLength(4);
        expect(forced.json.data.files).not.toContain("perafly.jsonc");
    });

    test("bilinmeyen şablon ve şablonsuz --force: validation_error, çıkış 2, hiçbir şey yazılmaz", async () => {
        const r = await cli(["init", "--template", "blog", "--cwd", work, "--json"]);
        expect(r.code).toBe(2);
        expect(r.err.error.code).toBe("validation_error");
        expect(r.err.error.suggestions).toEqual(["shop", "content"]);
        const f = await cli(["init", "--force", "--cwd", work, "--json"]);
        expect(f.code).toBe(2);
        expect(await readdir(work)).toEqual([]);
    });

    test("şablonsuz init eskisi gibi: yalnız perafly.jsonc", async () => {
        const r = await cli(["init", "--cwd", work, "--json"]);
        expect(r.code).toBe(0);
        expect(Object.keys(r.json.data).sort()).toEqual(["created", "file", "framework", "project"]);
        expect(await readdir(work)).toEqual(["perafly.jsonc"]);
    });
});
