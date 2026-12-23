#!/usr/bin/env node
/**
 * Site şablonlarının yükü: `examples/` altındaki başlangıç sitelerini tek JSON dosyasına paketler (varsayılan
 * `dist/templates.json`; `npm run build` tsup'tan sonra çalıştırır, npm paketine `dist` ile girer).
 *
 *   node scripts/templates-pack.mjs [--out <dosya>]
 *
 * Paketlenmeyenler: `node_modules`, `.next`, `.git`, `.perafly`, `.vercel`, kökteki derleme çıktısı (`out`, `build`,
 * `dist`, `.output`, `coverage`), kilit dosyaları, `next-env.d.ts`, `*.tsbuildinfo`, `.env` ve `.env.*` (örnek dosyası
 * da), `.npmrc`, arşivler (`.tgz`, `.tar`, `.tar.gz`, `.zip`), kökteki `perafly.jsonc` (`init` kendisi yazar). Kurallar
 * `src/templates/payload.ts` `isExcludedTemplatePath` ile aynıdır; CLI yükü okurken yeniden denetler.
 *
 * Kaynaktaki `.env.example` okunmaz; yerine yalnız değişken adlarından (`ENV_NAMES`, örneklerin README'lerindeki
 * tablolar) değersiz bir `.env.example` üretilir: kopyalanan README'nin `cp .env.example .env.local` adımı çalışsın.
 * CLI yükte bu dosyayı yalnız kökte ve yalnız `ADI=` / açıklama satırlarıyla kabul eder (`isSafeEnvExample`).
 *
 * Bağlantı (symlink) ya da düzenli dosya olmayan bir girdi bulunursa betik durur: şablon yalnız düz dosyalardır.
 * Çalıştırılabilir bit taşınmaz. Dosyalar adlarına göre sıralanır: aynı kaynak aynı yükü verir.
 */
import { lstat, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Şablon adı → kaynak klasör; `src/templates/registry.ts` ile aynı */
const TEMPLATES = { shop: "examples/shop-site", content: "examples/content-site" };

/** Şablonun ortam değişkenleri: yalnız adlar (değer yazılmaz); `optional` olanlar açıklama satırıdır */
const ENV_NAMES = {
    shop: { required: ["PERAFLY_PROJECT_ID", "PERAFLY_API_URL", "PERAFLY_PUBLISHABLE_KEY"], optional: ["SITE_LOCALE", "SITE_URL", "LIVE_SITE_URL", "STUDIO_ORIGIN"] },
    content: { required: ["PERAFLY_PROJECT_ID", "PERAFLY_API_URL", "PERAFLY_PUBLISHABLE_KEY"], optional: ["LIVE_SITE_URL", "STUDIO_ORIGIN"] }
};

const envExample = ({ required, optional }) => [
    "# Names only. Copy this file to .env.local and fill in the values: perafly env ls shows them.",
    "# .env.local stays on this computer (.gitignore); perafly publish never uploads .env files.",
    ...required.map((n) => `${n}=`),
    "",
    "# Optional (see README.md)",
    ...optional.map((n) => `# ${n}=`),
    ""
].join("\n");

const EXCLUDED_DIRS_ANYWHERE = new Set(["node_modules", ".next", ".git", ".perafly", ".vercel", ".turbo", ".cache"]);
const EXCLUDED_DIRS_AT_ROOT = new Set(["out", "build", "dist", ".output", "coverage"]);
const EXCLUDED_FILES = new Set(["package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml", "bun.lock", "bun.lockb", "next-env.d.ts", ".npmrc", ".yarnrc", ".yarnrc.yml", ".DS_Store", "Thumbs.db"]);
const EXCLUDED_FILES_AT_ROOT = new Set(["perafly.jsonc"]);
const EXCLUDED_FILE_PATTERNS = [/^\.env($|\.)/i, /\.tsbuildinfo$/i, /\.(tgz|tar|tar\.gz|zip)$/i];

const fail = (message) => {
    process.stderr.write(`templates:pack: ${message}\n`);
    process.exit(1);
};

const excludedDir = (name, depth) => EXCLUDED_DIRS_ANYWHERE.has(name) || (depth === 0 && EXCLUDED_DIRS_AT_ROOT.has(name));
const excludedFile = (name, depth) => EXCLUDED_FILES.has(name) || (depth === 0 && EXCLUDED_FILES_AT_ROOT.has(name)) || EXCLUDED_FILE_PATTERNS.some((re) => re.test(name));

/** UTF-8 olarak geri dönüşen ve NUL içermeyen içerik metin yazılır, gerisi base64 */
const encode = (bytes) => {
    const text = bytes.toString("utf8");
    return !text.includes("\u0000") && Buffer.from(text, "utf8").equals(bytes) ? { encoding: "utf8", data: text } : { encoding: "base64", data: bytes.toString("base64") };
};

const walk = async (base, dir, depth, out) => {
    const entries = (await readdir(dir)).sort();
    for (const name of entries) {
        const abs = join(dir, name);
        const rel = relative(base, abs).split("\\").join("/");
        const st = await lstat(abs);
        if (st.isSymbolicLink()) {
            if (excludedDir(name, depth) || excludedFile(name, depth)) continue;
            fail(`${rel} is a symbolic link; templates hold plain files only`);
        }
        if (st.isDirectory()) {
            if (excludedDir(name, depth)) continue;
            await walk(base, abs, depth + 1, out);
        } else if (st.isFile()) {
            if (excludedFile(name, depth)) continue;
            out.push({ path: rel, ...encode(await readFile(abs)) });
        } else {
            fail(`${rel} is not a regular file`);
        }
    }
    return out;
};

const { values } = parseArgs({ options: { out: { type: "string" } } });
const out = resolve(values.out ?? join(root, "dist", "templates.json"));

const templates = {};
for (const [name, source] of Object.entries(TEMPLATES)) {
    const dir = join(root, source);
    const st = await lstat(dir).catch(() => null);
    if (!st?.isDirectory()) fail(`${source} is missing`);
    const files = await walk(dir, dir, 0, []);
    if (!files.some((f) => f.path === "package.json")) fail(`${source} has no package.json`);
    if (!ENV_NAMES[name]) fail(`${name} has no ENV_NAMES entry`);
    files.unshift({ path: ".env.example", encoding: "utf8", data: envExample(ENV_NAMES[name]) });
    templates[name] = { source, files };
}

await mkdir(dirname(out), { recursive: true });
await writeFile(out, `${JSON.stringify({ format: 1, templates })}\n`, { mode: 0o644 });
const shown = relative(process.cwd(), out);
process.stdout.write(`${!shown || shown.startsWith("..") ? out : shown}: ${Object.entries(templates).map(([name, t]) => `${name} ${t.files.length} files`).join(", ")}\n`);
