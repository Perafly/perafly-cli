/**
 * Örnek site (`examples/content-site`): repodaki sözleşmelerle uyumu. Ağ, derleme ve tarayıcı yok; yalnız dosyalar okunur.
 *
 *  - yönetim paneli `@perafly/admin`'dir: iki pakete repodaki sürümleriyle bağlıdır; `app/admin` altındaki her dosya
 *    paketin rota haritasının (`routes.json`) beklediği tek satırdır; `next.config.ts` eklentiyle sarılıdır;
 *    bağdaştırıcılar İngilizce arayüzü ve yalnız paneli seçer, tarifi şemadaki koleksiyon ve alanları gösterir; eski
 *    elle yazılmış panelden (`lib/admin`, `components/admin`) iz kalmamıştır
 *  - `content/schema.json` içerik şemasına ve `perafly data apply`'ın ayrıştırıcısına uyuyor
 *  - `content/seed.json`'daki her alan ve blok türü şemada var, zorunlu alanlar dolu, ilişkiler ve görseller yerinde
 *  - `perafly.jsonc` geçerli; sır dosyaları yüklemeye de depoya da girmiyor; tarayıcıya giden bileşenler oturuma dokunmuyor
 */
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, test } from "vitest";
import { parseContentSchema } from "../src/commands/data.js";
import { parsePeraflyConfig } from "../src/config/jsonc.js";
import contentSchema from "../schemas/content.json" with { type: "json" };

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = join(ROOT, "examples/content-site");
const ADMIN_PACKAGE = join(ROOT, "packages/admin");
const SITE_PACKAGE = join(ROOT, "packages/site");

const text = (...parts: string[]) => readFile(join(SITE, ...parts), "utf8");
const json = async (...parts: string[]) => JSON.parse(await text(...parts));

/** Klasördeki bütün dosyalar, örnek klasörüne göre yollarıyla */
const files = async (dir: string, out: string[] = []): Promise<string[]> => {
    for (const entry of await readdir(join(SITE, dir), { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) await files(path, out);
        else if (entry.isFile()) out.push(path.split(sep).join("/"));
    }
    return out;
};

/** Kaynak dosyalar (kurulum ve derleme çıktısı dışında), örnek klasörüne göre yollarıyla */
const sources = async (dir: string): Promise<string[]> => (await files(dir)).filter((file) => /\.(ts|tsx|mjs)$/.test(file));

/** Sitenin kendi kodu: sayfalar, bileşenler, yardımcılar ve panelin bağdaştırıcıları */
const siteCode = async () => [...(await sources("app")), ...(await sources("components")), ...(await sources("lib")), ...(await sources("site"))];

interface FieldDef { name: string; type: string; required?: boolean; collection?: string; fields?: FieldDef[]; item?: Omit<FieldDef, "name">; blocks?: { name: string; fields: FieldDef[] }[] }
interface CollectionDef { name: string; kind?: string; drafts?: boolean; fields: FieldDef[] }

const loadSchema = async () => (await json("content", "schema.json")) as { collections: CollectionDef[] };

/** Paketin rota haritasının bir satırı (packages/admin/routes.json) */
interface RouteEntry { file: string; from: string; exports: string[]; client?: boolean; feature?: string }

/** `init`'in bir rota için yazdığı dosya: paketteki gövdenin tek satırlık yeniden dışa aktarımı (bin/cli.mjs `routeSource`) */
const routeSource = (route: RouteEntry) => `${route.client ? '"use client";\n\n' : ""}export { ${route.exports.join(", ")} } from "@perafly/admin/${route.from}";\n`;

/** `^x.y.z` aralığı `version`'ı kapsıyor mu: npm'in kuralıyla 0.x'te küçük sürüm (0.0.x'te yama), sonra ana sürüm sabittir */
const caretCovers = (range: string, version: string): boolean => {
    const base = /^\^(\d+)\.(\d+)\.(\d+)$/.exec(range)?.slice(1).map(Number);
    const have = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)?.slice(1).map(Number);
    if (!base || !have) return false;
    const fixed = base[0] !== 0 ? 1 : base[1] !== 0 ? 2 : 3;
    for (let index = 0; index < 3; index += 1) {
        if (have[index] === base[index]) continue;
        return index >= fixed && have[index]! > base[index]!;
    }
    return true;
};

/** Örneğin `site/config.ts`'i: yalnız tip içe aktarır, kurulum olmadan yüklenir */
interface ExampleConfig {
    ADMIN: { name: string; url: string; lang?: string; timeZone?: string };
    BUILDER?: boolean;
    PATH_RULES: { builtin: readonly string[]; reserved: readonly string[]; templateParents: Readonly<Record<string, string>> };
    publicPath: (collection: string, record: Record<string, unknown> | null | undefined) => string | null;
    NAV?: readonly { id: string; label: string; items: readonly { collection: string; label?: string }[] }[];
    VIEWS?: Readonly<Record<string, { image?: string; columns?: readonly string[]; tabs?: string; groups?: readonly { label: string; fields: readonly string[] }[]; hidden?: readonly string[] }>>;
}
const loadConfig = async () => (await import(pathToFileURL(join(SITE, "site", "config.ts")).href)) as ExampleConfig;

describe("yönetim paneli: @perafly/admin", () => {
    test("iki pakete repodaki sürümleriyle bağlıdır; paketin taşınan kopyası ve yol yönlendirmesi yok", async () => {
        const pkg = await json("package.json");
        for (const dir of [ADMIN_PACKAGE, SITE_PACKAGE]) {
            const { name, version } = JSON.parse(await readFile(join(dir, "package.json"), "utf8")) as { name: string; version: string };
            const range = pkg.dependencies?.[name];
            expect(range, `examples/content-site depends on ${name}`).toMatch(/^\^\d+\.\d+\.\d+$/);
            expect(caretCovers(range, version), `examples/content-site depends on ${name}@${range}, but ${relative(ROOT, dir)}/package.json is ${version}: the range must cover it`).toBe(true);
        }
        // Paketler node_modules'tan çözülür: tsconfig'te yalnız sitenin kendi yolu ve bağdaştırıcıların yolu var
        const tsconfig = await json("tsconfig.json");
        expect(tsconfig.compilerOptions.paths).toEqual({ "@/*": ["./*"], "@site/*": ["./site/*"] });
        expect(existsSync(join(SITE, "vendor", "perafly-site"))).toBe(false);
    });

    test("app/admin altındaki her dosya routes.json'ın beklediği tek satırdır; panelin bütün rotaları var, düzenleyicininkiler yok", async () => {
        const manifest = JSON.parse(await readFile(join(ADMIN_PACKAGE, "routes.json"), "utf8")) as { version: number; routes: RouteEntry[] };
        expect(manifest.version).toBe(1);
        const byFile = new Map(manifest.routes.map((route) => [`app/${route.file}`, route]));
        const present = await files("app/admin");
        for (const file of present) {
            const route = byFile.get(file);
            expect(route, `${file} is not a route of @perafly/admin (packages/admin/routes.json)`).toBeDefined();
            expect(route!.feature, `${file}: the page editor's route; this example is panel only`).toBeUndefined();
            expect(await text(file), `${file} differs from what \`npx @perafly/admin init\` writes`).toBe(routeSource(route!));
        }
        // Paket yeni bir rota kazandıysa örnekte de olmalı (örneğin klasöründe: node ../../packages/admin/bin/cli.mjs routes)
        const missing = manifest.routes.filter((route) => route.feature !== "builder" && !present.includes(`app/${route.file}`)).map((route) => route.file);
        expect(missing, "route files missing in examples/content-site/app (run the package's `routes` command there)").toEqual([]);
    });

    test("paketin kendi denetimi (`doctor`) kurulumu eksiksiz ve yalnız panel bulur", async () => {
        const { main } = (await import(pathToFileURL(join(ADMIN_PACKAGE, "bin", "cli.mjs")).href)) as { main: (argv: string[], root: string) => { code: number; output: string } };
        const { code, output } = main(["doctor", "--json"], SITE);
        const result = JSON.parse(output) as { ok: boolean; builder: boolean; siteDir: string; nextConfig: { plugin: boolean }; remaining: string[] };
        expect(result.remaining).toEqual([]);
        expect(result).toMatchObject({ ok: true, builder: false, siteDir: "site", nextConfig: { plugin: true } });
        expect(code).toBe(0);
    });

    test("next.config.ts yapılandırmayı withPeraflyAdmin ile sarar", async () => {
        const config = await text("next.config.ts");
        expect(config).toContain('import { withPeraflyAdmin } from "@perafly/admin/plugin.js";');
        expect(config).toMatch(/^export default withPeraflyAdmin\(\w+\);$/m);
    });

    test("bağdaştırıcılar: arayüz İngilizce, sayfa düzenleyicisi kapalı", async () => {
        const config = await loadConfig();
        expect(config.ADMIN).toMatchObject({ lang: "en", timeZone: "UTC" });
        expect(config.ADMIN.name.trim()).not.toBe("");
        expect(config.BUILDER).toBe(false);
        // `init`, `routes` ve `doctor` düzenleyicinin kapalı olduğunu bu satırdan okur (bin/cli.mjs `declaresNoBuilder`)
        expect(await text("site", "config.ts")).toMatch(/^export const BUILDER(?:\s*:\s*boolean)?\s*=\s*false\b/m);
        // Sözleşme denetimi ve sekiz modül yerinde
        for (const name of ["config.ts", "data.ts", "server.ts", "client.tsx", "chrome.tsx", "text.ts", "blocks.ts", "templates.ts", "contract.ts"]) {
            expect(existsSync(join(SITE, "site", name)), `site/${name}`).toBe(true);
        }
    });

    test("kenar çubuğu ve sunum tarifi şemadaki koleksiyonları ve alanları gösterir", async () => {
        const config = await loadConfig();
        const NAV: NonNullable<ExampleConfig["NAV"]> = config.NAV ?? [];
        const VIEWS: NonNullable<ExampleConfig["VIEWS"]> = config.VIEWS ?? {};
        const { collections } = await loadSchema();
        const collection = (name: string) => collections.find((entry) => entry.name === name);
        const placed = NAV.flatMap((section) => section.items.map((item) => item.collection));
        expect(new Set(placed).size, "a collection sits in one section").toBe(placed.length);
        for (const section of NAV) expect(section.id).toMatch(/^[a-z][a-z0-9-]{0,31}$/);
        for (const name of placed) expect(collection(name), `NAV: ${name}`).toBeDefined();
        for (const [name, view] of Object.entries(VIEWS)) {
            const fields = collection(name)?.fields;
            expect(fields, `VIEWS: ${name}`).toBeDefined();
            const names = fields!.map((field) => field.name);
            for (const field of [...(view.columns ?? []), ...(view.groups ?? []).flatMap((group) => group.fields), ...(view.hidden ?? []), ...(view.tabs ? [view.tabs] : [])]) {
                expect(names, `VIEWS.${name}: ${field}`).toContain(field);
            }
            if (view.image) expect(fields!.find((field) => field.name === view.image)?.type, `VIEWS.${name}.image`).toBe("image");
        }
    });

    test("kaydın sitedeki sayfası sitenin rotalarıyla aynıdır; kodda duran adresler ayrılmıştır", async () => {
        const { publicPath, PATH_RULES } = await loadConfig();
        expect(publicPath("posts", { slug: "oil-and-wax" })).toBe("/blog/oil-and-wax");
        expect(existsSync(join(SITE, "app", "(site)", "blog", "[slug]", "page.tsx"))).toBe(true);
        expect(publicPath("home", {})).toBe("/");
        expect(publicPath("authors", { name: "Mara" })).toBeNull();
        // Sitenin kodda duran ilk adres parçaları: app'in klasörleri (rota grupları açılarak) ve public'in klasörleri
        const owned = new Set<string>();
        for (const entry of await readdir(join(SITE, "app"), { withFileTypes: true })) {
            if (!entry.isDirectory()) continue;
            if (!entry.name.startsWith("(")) owned.add(entry.name);
            else for (const inner of await readdir(join(SITE, "app", entry.name), { withFileTypes: true })) if (inner.isDirectory()) owned.add(inner.name);
        }
        for (const entry of await readdir(join(SITE, "public"), { withFileTypes: true })) if (entry.isDirectory()) owned.add(entry.name);
        for (const first of owned) expect(PATH_RULES.reserved, `site/config.ts PATH_RULES.reserved: ${first}`).toContain(first);
    });

    test("örneğin içe aktardığı her paket yolu pakette var ve npm'e giden dosyalardadır", async () => {
        const admin = JSON.parse(await readFile(join(ADMIN_PACKAGE, "package.json"), "utf8")) as { files: string[] };
        const site = JSON.parse(await readFile(join(SITE_PACKAGE, "package.json"), "utf8")) as { exports: Record<string, unknown> };
        const imports = new Set<string>();
        for (const file of [...(await siteCode()), "next.config.ts"]) {
            for (const match of (await text(file)).matchAll(/from\s+["'](@perafly\/[^"']+)["']/g)) imports.add(match[1]!);
        }
        expect([...imports].some((from) => from.startsWith("@perafly/admin/"))).toBe(true);
        for (const from of imports) {
            if (from === "@perafly/site" || from.startsWith("@perafly/site/")) {
                expect(Object.keys(site.exports), from).toContain(`.${from.slice("@perafly/site".length)}`);
                continue;
            }
            const sub = from.slice("@perafly/admin/".length);
            const file = [sub, `${sub}.ts`, `${sub}.tsx`].find((candidate) => existsSync(join(ADMIN_PACKAGE, candidate)));
            expect(file, `${from} is not a file of packages/admin`).toBeDefined();
            expect(admin.files, `${from}: packages/admin/package.json "files" leaves it out of the npm package`).toContain(file!.includes("/") ? file!.split("/")[0] : file);
        }
    });

    test("eski elle yazılmış panelden iz yok", async () => {
        expect(existsSync(join(SITE, "lib", "admin"))).toBe(false);
        expect(existsSync(join(SITE, "components", "admin"))).toBe(false);
        for (const file of [...(await siteCode()), "next.config.ts"]) {
            const body = await text(file);
            expect(body, file).not.toMatch(/["']@\/(lib|components)\/admin\b|["']@\/app\/admin\b|admin\.css/);
        }
    });
});

describe("içerik şeması ve örnek içerik", () => {
    const load = async () => {
        const schema = await loadSchema();
        const seed = (await json("content", "seed.json")) as Record<string, any>;
        const collection = (name: string) => schema.collections.find((entry) => entry.name === name)!;
        return { schema, seed, collection };
    };

    test("content/schema.json şemaya ve `data apply`'a uyar", async () => {
        const { schema } = await load();
        const validate = new Ajv2020({ allErrors: true, strict: true }).compile(contentSchema as object);
        expect(validate(schema), JSON.stringify(validate.errors)).toBe(true);
        const entries = parseContentSchema(schema);
        expect(entries.map((entry) => entry.name).sort()).toEqual(["authors", "home", "posts", "settings"]);
        // Sitenin okuduğu her koleksiyon yayınlanabilir anahtarla okunur; yazmak o anahtarla hiçbirinde açık değildir
        // (yazılmayan kural `secret`'tır): içeriği takım ve rolü izin veren site kullanıcıları yazar
        for (const entry of entries) {
            const rules = (entry.body.rules ?? {}) as Record<string, string>;
            expect(rules.read, `${entry.name}.read`).toBe("public");
            for (const action of ["create", "update", "delete"]) expect(rules[action] ?? "secret", `${entry.name}.${action}`).toBe("secret");
        }
    });

    test("değişiklik kancası örneğin kendi rotasını gösterir", async () => {
        const { schema } = await load();
        const hooks = new Set((schema.collections as any[]).map((entry) => entry.hook?.path));
        expect([...hooks]).toEqual(["/api/perafly/revalidate"]);
        await expect(text("app", "api", "perafly", "revalidate", "route.ts")).resolves.toContain("revalidateHandler");
    });

    test("örnek içerikteki her alan şemada var; zorunlu alanlar dolu", async () => {
        const { seed, collection } = await load();
        expect(Object.keys(seed).sort()).toEqual(["authors", "home", "posts", "settings"]);
        const check = (name: string, record: Record<string, unknown>, extra: string[] = []) => {
            const fields = collection(name).fields;
            for (const key of Object.keys(record)) expect([...fields.map((field) => field.name), ...extra], `${name}.${key}`).toContain(key);
            // `npm run seed` kayıtları yayınlar: yayın, zorunlu alanı boş kaydı reddeder
            for (const field of fields.filter((entry) => entry.required)) expect(record[field.name], `${name}.${field.name} is required`).toBeTruthy();
        };
        check("settings", seed.settings);
        check("home", seed.home);
        for (const author of seed.authors) check("authors", author, ["key"]);
        for (const post of seed.posts) check("posts", post);
    });

    test("ana sayfanın blokları şemadaki türlerdendir ve yalnız o türün alanlarını taşır", async () => {
        const { seed, collection } = await load();
        const types = collection("home").fields.find((field) => field.name === "sections")!.blocks!;
        expect(seed.home.sections.length).toBeGreaterThan(0);
        for (const [index, block] of (seed.home.sections as Record<string, unknown>[]).entries()) {
            const type = types.find((entry) => entry.name === block.type);
            expect(type, `sections[${index}].type = ${String(block.type)}`).toBeDefined();
            for (const key of Object.keys(block).filter((name) => name !== "type")) expect(type!.fields.map((field) => field.name), `sections[${index}].${key}`).toContain(key);
            for (const field of type!.fields.filter((entry) => entry.required)) expect(block[field.name], `sections[${index}].${field.name} is required`).toBeTruthy();
        }
        // Örnek, sitenin çizebildiği her blok türünü en az bir kez gösterir
        expect(new Set(seed.home.sections.map((block: { type: string }) => block.type))).toEqual(new Set(types.map((type) => type.name)));
    });

    test("yazıların yazarı örnekteki bir yazardır; adresler tekildir", async () => {
        const { seed, collection } = await load();
        expect(collection("posts").fields.find((field) => field.name === "author")).toMatchObject({ type: "relation", collection: "authors" });
        const keys = seed.authors.map((author: { key: string }) => author.key);
        expect(new Set(keys).size).toBe(keys.length);
        for (const post of seed.posts) expect(keys, `posts(${post.slug}).author`).toContain(post.author);
        const slugs = seed.posts.map((post: { slug: string }) => post.slug);
        expect(new Set(slugs).size).toBe(slugs.length);
        for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    });

    test("örnek içeriğin gösterdiği her görsel klasördedir ve boyutunu taşır", async () => {
        const { seed } = await load();
        const images: { src: string; width?: number; height?: number }[] = [];
        const walk = (value: unknown): void => {
            if (Array.isArray(value)) return value.forEach(walk);
            if (!value || typeof value !== "object") return;
            const node = value as Record<string, unknown>;
            if (typeof node.src === "string") images.push(node as { src: string });
            Object.values(node).forEach(walk);
        };
        walk(seed);
        expect(images.length).toBeGreaterThan(0);
        const files = new Set((await readdir(join(SITE, "public", "images"))).map((name) => `/images/${name}`));
        for (const image of images) {
            expect(files, image.src).toContain(image.src);
            // Genişlik ve yükseklik sayfanın görsel yüklenirken kaymamasını sağlar
            expect(image.width, `${image.src} width`).toBeGreaterThan(0);
            expect(image.height, `${image.src} height`).toBeGreaterThan(0);
        }
        // Klasördeki her görsel de kullanılır
        expect(new Set(images.map((image) => image.src))).toEqual(files);
    });
});

describe("yayın ayarı ve sırlar", () => {
    test("perafly.jsonc geçerlidir: klasör kaynak olarak yüklenir, Next.js olarak derlenir", async () => {
        expect(parsePeraflyConfig(await text("perafly.jsonc"))).toMatchObject({ build: { framework: "nextjs" } });
    });

    test(".gitignore sır ve oturum dosyalarını dışarıda tutar; .env.example değer taşımaz", async () => {
        const ignore = (await text(".gitignore")).split(/\r?\n/).map((line) => line.trim());
        for (const line of [".env", ".env.*", "!.env.example", ".perafly/state.json", "node_modules/", ".next/"]) expect(ignore).toContain(line);
        const example = await text(".env.example");
        expect(example).not.toMatch(/p(fk|fa|fo|fu|fw|fs|fi)_[0-9A-Za-z]{8,}/);
        for (const line of example.split(/\r?\n/).filter((entry) => /^[A-Z_]+=/.test(entry))) {
            const [name, value = ""] = line.split("=", 2);
            if (name === "PERAFLY_API_URL") expect(value).toBe("https://api.perafly.com");
            else expect(value, name).toBe("");
        }
        // Gizli anahtar örneğe hiç gerekmez: site yayınlanabilir anahtarla okur, panel kişinin oturumuyla çalışır
        expect(example).not.toContain("PERAFLY_SECRET_KEY");
    });

    test("kaynakta gömülü belirteç ya da gizli anahtar yok", async () => {
        const all = [...(await siteCode()), ...(await sources("scripts")), "next.config.ts"];
        expect(all.length).toBeGreaterThan(30);
        for (const file of all) {
            const body = await text(file);
            expect(body, file).not.toMatch(/pf[a-z]_[0-9A-Za-z]{20,}/);
            expect(body, file).not.toContain("PERAFLY_SECRET_KEY");
        }
    });

    test("tarayıcıya giden bileşenler oturuma, çereze ve sunucu ortamına dokunmaz", async () => {
        const isClient = (body: string) => /^\s*(\/\*[\s\S]*?\*\/\s*)*["']use client["']/.test(body);
        const client: string[] = [];
        for (const file of await siteCode()) {
            const body = await text(file);
            if (!isClient(body)) continue;
            client.push(file);
            expect(body, file).not.toMatch(/from\s+["'](next\/headers|@perafly\/site\/next)["']/);
            expect(body, file).not.toMatch(/process\.env\.PERAFLY_/);
            expect(body, file).not.toMatch(/createClient|\.auth\.|document\.cookie|localStorage|sessionStorage/);
        }
        expect(client).toContain("components/site/PreviewBar.tsx");
        expect(client).toContain("site/client.tsx");
    });

    test("kod yalnız örneğin içindekileri ve izin verilen paketleri içe aktarır", async () => {
        const code = await siteCode();
        for (const file of code) {
            for (const match of (await text(file)).matchAll(/from\s+["']([^"']+)["']/g)) {
                const from = match[1]!;
                if (from.startsWith("@/") || from.startsWith(".")) continue;
                expect(["react", "react-dom", "next", "@perafly/site", "@perafly/admin"], `${file} imports ${from}`).toContain(from.startsWith("@") ? from.split("/").slice(0, 2).join("/") : from.split("/")[0]);
            }
        }
        // Klasörün dışını gösteren yol yok: örnek tek başına yayınlanır
        for (const file of code) {
            for (const match of (await text(file)).matchAll(/from\s+["'](\.[^"']*)["']/g)) {
                const target = resolve(dirname(join(SITE, file)), match[1]!);
                expect(relative(SITE, target).startsWith(".."), `${file} → ${match[1]}`).toBe(false);
            }
        }
    });
});
