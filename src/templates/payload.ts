/**
 * Site şablonlarının paketteki yükü (`dist/templates.json`; `scripts/templates-pack.mjs` `examples/`'tan üretir).
 *
 * Yük npm paketinin içindedir: ağ yok, şablondan hiçbir şey çalıştırılmaz. Okunan yük güvenilmez sayılır: her yol
 * `safeTemplatePath` ile denetlenir, paketlenmemesi gereken bir ad (kurulum ve derleme çıktısı, kilit dosyası, ortam
 * dosyası, arşiv, `perafly.jsonc`) yükte görünürse yük bütünüyle reddedilir. Dışlama kuralları betikteki kurallarla
 * aynıdır (test/templates.test.ts ikisini birlikte sınar).
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CliError } from "../errors.js";

export const PAYLOAD_FORMAT = 1;
export const PAYLOAD_FILE = "templates.json";

/** Bir şablonda en çok dosya, dosya başına ve toplamda en çok bayt (yük bozuksa belleği ve diski korur) */
export const MAX_FILES = 2000;
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 32 * 1024 * 1024;
const MAX_PATH_LENGTH = 400;
const MAX_SEGMENT_LENGTH = 200;

export interface TemplateFile {
    /** Şablon köküne göre, `/` ayraçlı yol */
    path: string;
    bytes: Buffer;
}

export interface TemplatePayload {
    format: number;
    templates: Record<string, TemplateFile[]>;
}

/** Her yerde dışlanan klasörler */
const EXCLUDED_DIRS_ANYWHERE = new Set(["node_modules", ".next", ".git", ".perafly", ".vercel", ".turbo", ".cache"]);
/** Yalnız kökte dışlanan derleme çıktısı klasörleri */
const EXCLUDED_DIRS_AT_ROOT = new Set(["out", "build", "dist", ".output", "coverage"]);
/** Adıyla dışlanan dosyalar: kilit dosyaları, üretilen tipler, sır taşıyabilen ayarlar, işletim sistemi artığı */
const EXCLUDED_FILES = new Set([
    "package-lock.json",
    "npm-shrinkwrap.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "bun.lock",
    "bun.lockb",
    "next-env.d.ts",
    ".npmrc",
    ".yarnrc",
    ".yarnrc.yml",
    ".DS_Store",
    "Thumbs.db"
]);
/** Yalnız kökte dışlanan dosyalar: `init` `perafly.jsonc`'yi kendisi yazar */
const EXCLUDED_FILES_AT_ROOT = new Set(["perafly.jsonc"]);
/** Ortam dosyaları (`.env`, `.env.*`, örnek dosyası da), derleme önbelleği, arşivler */
const EXCLUDED_FILE_PATTERNS = [/^\.env($|\.)/i, /\.tsbuildinfo$/i, /\.(tgz|tar|tar\.gz|zip)$/i];

/** Yol paketlenmez mi: `/` ayraçlı, şablon köküne göre yol */
export const isExcludedTemplatePath = (path: string): boolean => {
    const segments = path.split("/");
    const name = segments[segments.length - 1] ?? "";
    for (let i = 0; i < segments.length - 1; i++) {
        const seg = segments[i]!;
        if (EXCLUDED_DIRS_ANYWHERE.has(seg)) return true;
        if (i === 0 && EXCLUDED_DIRS_AT_ROOT.has(seg)) return true;
    }
    if (EXCLUDED_FILES.has(name)) return true;
    if (segments.length === 1 && EXCLUDED_FILES_AT_ROOT.has(name)) return true;
    return EXCLUDED_FILE_PATTERNS.some((re) => re.test(name));
};

/**
 * Şablonun kökündeki `.env.example`: kaynaktaki dosya hiç okunmaz ve paketlenmez; paketleme betiği yalnız değişken
 * adlarından yenisini üretir (`ADI=`, değer yok). Yükte yalnız bu yol ve yalnız bu biçim kabul edilir: boş satır, `#`
 * ile başlayan açıklama, ya da değeri boş `ADI=`. Değer taşıyan bir satır yükü bütünüyle reddettirir.
 */
export const ENV_EXAMPLE_PATH = ".env.example";
const ENV_EXAMPLE_MAX_BYTES = 4096;
export const isSafeEnvExample = (bytes: Buffer): boolean => {
    if (bytes.length > ENV_EXAMPLE_MAX_BYTES) return false;
    const text = bytes.toString("utf8");
    if (!Buffer.from(text, "utf8").equals(bytes)) return false;
    return text.split("\n").every((line) => /^(?:#[^\r\u0000]*|[A-Z][A-Z0-9_]{0,63}=)?\r?$/.test(line));
};

/**
 * Yük içindeki bir yol güvenli mi: göreli, `/` ayraçlı, boş, `.` ya da `..` parçası yok, mutlak değil (`/x`, `C:x`,
 * `\\x`), ters bölü, denetim karakteri ve Windows'ta geçersiz karakter yok. Güvenliyse parçalarını döner.
 */
export const safeTemplatePath = (input: unknown): string[] | null => {
    if (typeof input !== "string" || !input || input.length > MAX_PATH_LENGTH) return null;
    if (input.startsWith("/") || input.includes("\\") || /^[A-Za-z]:/.test(input)) return null;
    if (/[\u0000-\u001f\u007f<>:"|?*]/.test(input)) return null;
    const segments = input.split("/");
    for (const seg of segments) {
        if (!seg || seg === "." || seg === ".." || seg.length > MAX_SEGMENT_LENGTH) return null;
        // Windows sondaki nokta ve boşluğu atar: `a.` ile `a` aynı dosya olurdu
        if (/[. ]$/.test(seg)) return null;
    }
    return segments;
};

const broken = (why: string) =>
    new CliError("invalid_install", `The site templates in this perafly package are damaged (${why}). Reinstall perafly.`, { exitCode: 1, recovery: "npm install -g perafly" });

/** JSON metnini yük olarak okur ve doğrular; bir şey uymazsa bütün yük reddedilir */
export const parsePayload = (text: string): TemplatePayload => {
    let raw: any;
    try {
        raw = JSON.parse(text);
    } catch {
        throw broken("not JSON");
    }
    if (!raw || typeof raw !== "object" || raw.format !== PAYLOAD_FORMAT || !raw.templates || typeof raw.templates !== "object" || Array.isArray(raw.templates)) throw broken("unknown format");
    const templates: Record<string, TemplateFile[]> = {};
    for (const [name, entry] of Object.entries<any>(raw.templates)) {
        if (!/^[a-z][a-z0-9-]{0,31}$/.test(name)) throw broken(`template name ${JSON.stringify(name).slice(0, 40)}`);
        const list = entry?.files;
        if (!Array.isArray(list) || !list.length || list.length > MAX_FILES) throw broken(`${name}: file list`);
        const seen = new Set<string>();
        const dirs = new Set<string>();
        const files: TemplateFile[] = [];
        let total = 0;
        for (const file of list) {
            const segments = safeTemplatePath(file?.path);
            if (!segments) throw broken(`${name}: unsafe path`);
            const path = segments.join("/");
            const envExample = path === ENV_EXAMPLE_PATH;
            if (!envExample && isExcludedTemplatePath(path)) throw broken(`${name}: ${path} must not be in a template`);
            // Büyük-küçük harf duyarsız disklerde iki ad aynı dosyadır; bir dosya başka bir yolun klasörü olamaz
            const key = path.toLowerCase();
            if (seen.has(key) || dirs.has(key)) throw broken(`${name}: ${path} twice`);
            seen.add(key);
            for (let i = 1; i < segments.length; i++) {
                const dir = segments.slice(0, i).join("/").toLowerCase();
                if (seen.has(dir)) throw broken(`${name}: ${path} is under a file`);
                dirs.add(dir);
            }
            if (typeof file.data !== "string" || (file.encoding !== "utf8" && file.encoding !== "base64")) throw broken(`${name}: ${path} content`);
            const bytes = Buffer.from(file.data, file.encoding);
            if (bytes.length > MAX_FILE_BYTES) throw broken(`${name}: ${path} is too large`);
            if (envExample && !isSafeEnvExample(bytes)) throw broken(`${name}: ${path} carries values`);
            total += bytes.length;
            if (total > MAX_TOTAL_BYTES) throw broken(`${name}: too large`);
            files.push({ path, bytes });
        }
        templates[name] = files;
    }
    return { format: PAYLOAD_FORMAT, templates };
};

/** Tek dosya ikilide derlemede gömülebilecek yük (scripts/build-binary.mjs); npm paketinde tanımsız */
declare const __PERAFLY_EMBEDDED_TEMPLATES__: string | undefined;
declare const __PERAFLY_BINARY__: boolean | undefined;

/** Paketteki yükün yeri: `dist/cli.js`'in yanında; kaynaktan çalışırken (`src/templates/`) derlenmiş `dist/` */
const payloadCandidates = (): string[] => {
    // İkilide paket klasörü yoktur: ikilinin yanındaki ya da üstündeki dosyalara bakılmaz
    if (typeof __PERAFLY_BINARY__ === "boolean" && __PERAFLY_BINARY__) return [];
    let here: string;
    try {
        here = dirname(fileURLToPath(import.meta.url));
    } catch {
        return [];
    }
    return [join(here, PAYLOAD_FILE), join(here, "..", "..", "dist", PAYLOAD_FILE)];
};

let cache: TemplatePayload | null = null;

/** Paketteki yükü okur ve doğrular (bir kez) */
export const loadPayload = async (): Promise<TemplatePayload> => {
    if (cache) return cache;
    if (typeof __PERAFLY_EMBEDDED_TEMPLATES__ === "string") return (cache = parsePayload(__PERAFLY_EMBEDDED_TEMPLATES__));
    const file = payloadCandidates().find((candidate) => existsSync(candidate));
    if (!file) {
        throw new CliError("templates_unavailable", "This perafly build has no site templates. Run init from the npm package instead: npx perafly init --template <name> (or npm install -g perafly).", {
            exitCode: 1,
            recovery: "npx perafly init --template <name>"
        });
    }
    return (cache = parsePayload(await readFile(file, "utf8")));
};
