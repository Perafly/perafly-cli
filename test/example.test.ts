/**
 * Örnek site (`examples/content-site`): repodaki sözleşmelerle uyumu. Ağ, derleme ve tarayıcı yok; yalnız dosyalar okunur.
 *
 *  - taşıdığı `@perafly/site` kopyası paketin bugünkü kaynağından derlenmiş (`npm run example:sync`)
 *  - `content/schema.json` içerik şemasına ve `perafly data apply`'ın ayrıştırıcısına uyuyor
 *  - `content/seed.json`'daki her alan ve blok türü şemada var, zorunlu alanlar dolu, ilişkiler ve görseller yerinde
 *  - `perafly.jsonc` geçerli; sır dosyaları yüklemeye de depoya da girmiyor
 *  - admin paneli proje anahtarı kullanmıyor ve oturum belirtecini tarayıcıya taşıyan bir yol açmıyor
 */
import { readdir, readFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, test } from "vitest";
import { parseContentSchema } from "../src/commands/data.js";
import { parsePeraflyConfig } from "../src/config/jsonc.js";
import contentSchema from "../schemas/content.json" with { type: "json" };
import { ENTRIES, SDK_DIR, SOURCE_FILE, VENDOR_DIR, sdkSourceHash } from "../scripts/lib/example-sdk.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = join(ROOT, "examples/content-site");
const VENDOR = join(ROOT, VENDOR_DIR);

const text = (...parts: string[]) => readFile(join(SITE, ...parts), "utf8");
const json = async (...parts: string[]) => JSON.parse(await text(...parts));

/** Kaynak dosyalar (kurulum, derleme çıktısı ve taşınan kopya dışında), örnek klasörüne göre yollarıyla */
const sources = async (dir: string, out: string[] = []): Promise<string[]> => {
    for (const entry of await readdir(join(SITE, dir), { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) await sources(path, out);
        else if (/\.(ts|tsx|mjs)$/.test(entry.name)) out.push(path.split(sep).join("/"));
    }
    return out;
};

interface FieldDef { name: string; type: string; required?: boolean; collection?: string; fields?: FieldDef[]; item?: Omit<FieldDef, "name">; blocks?: { name: string; fields: FieldDef[] }[] }
interface CollectionDef { name: string; kind?: string; drafts?: boolean; fields: FieldDef[] }

describe("taşınan @perafly/site kopyası", () => {
    test("paketin bugünkü kaynağından derlenmiş (değilse: npm run example:sync)", async () => {
        const source = JSON.parse(await readFile(join(VENDOR, SOURCE_FILE), "utf8"));
        const pkg = JSON.parse(await readFile(join(ROOT, SDK_DIR, "package.json"), "utf8"));
        expect(source.package).toBe(pkg.name);
        expect(source.version).toBe(pkg.version);
        expect(source.sha256, "packages/site/src changed after the copy was made: run `npm run example:sync`").toBe(await sdkSourceHash(ROOT));
    });

    test("SOURCE.json klasördeki dosyaları sayar; üç girişin betiği ve tipleri var", async () => {
        const source = JSON.parse(await readFile(join(VENDOR, SOURCE_FILE), "utf8"));
        const files = (await readdir(VENDOR)).filter((name) => name !== SOURCE_FILE).sort();
        expect(source.files).toEqual(files);
        for (const entry of ENTRIES) {
            expect(files).toContain(`${entry}.js`);
            expect(files).toContain(`${entry}.d.ts`);
        }
        // Kopya yalnız derleme çıktısıdır: kaynak haritası ya da başka bir şey taşımaz
        expect(files.filter((name) => !/\.(js|d\.ts)$/.test(name))).toEqual([]);
    });

    test("React girişi istemci bileşenidir; diğer girişler değildir", async () => {
        expect(await readFile(join(VENDOR, "react.js"), "utf8")).toMatch(/^["']use client["'];?\s/);
        for (const entry of ["index", "next"]) expect(await readFile(join(VENDOR, `${entry}.js`), "utf8")).not.toMatch(/^["']use client["']/);
    });

    test("tsconfig paket adlarını kopyaya bağlar; paket bağımlılıklarda yok", async () => {
        const tsconfig = await json("tsconfig.json");
        expect(tsconfig.compilerOptions.paths["@perafly/site"]).toEqual(["./vendor/perafly-site/index"]);
        expect(tsconfig.compilerOptions.paths["@perafly/site/next"]).toEqual(["./vendor/perafly-site/next"]);
        expect(tsconfig.compilerOptions.paths["@perafly/site/react"]).toEqual(["./vendor/perafly-site/react"]);
        const pkg = await json("package.json");
        expect(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })).not.toContain("@perafly/site");
        // Kopyanın tek dış bağımlılığı örneğin zaten kurduğu paketlerdir
        const imports = new Set<string>();
        for (const name of (await readdir(VENDOR)).filter((file) => file.endsWith(".js"))) {
            for (const match of (await readFile(join(VENDOR, name), "utf8")).matchAll(/from\s+["']([^"'.][^"']*)["']/g)) imports.add(match[1]!.split("/")[0]!);
        }
        for (const name of imports) expect(Object.keys(pkg.dependencies)).toContain(name);
    });
});

describe("içerik şeması ve örnek içerik", () => {
    const load = async () => {
        const schema = (await json("content", "schema.json")) as { collections: CollectionDef[] };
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
        const files = [...(await sources("app")), ...(await sources("components")), ...(await sources("lib")), ...(await sources("scripts")), "next.config.ts"];
        expect(files.length).toBeGreaterThan(30);
        for (const file of files) {
            const body = await text(file);
            expect(body, file).not.toMatch(/pf[a-z]_[0-9A-Za-z]{20,}/);
            expect(body, file).not.toContain("PERAFLY_SECRET_KEY");
        }
    });
});

describe("admin paneli: oturum sunucuda kalır", () => {
    const isClient = (body: string) => /^\s*(\/\*[\s\S]*?\*\/\s*)*["']use client["']/.test(body);

    test("oturum çerezi HttpOnly'dir, /admin'e kapsanır ve yalnız site kullanıcısının oturumunu kabul eder", async () => {
        const session = await text("lib", "admin", "session.ts");
        expect(session).toContain("httpOnly: true");
        expect(session).toContain('sameSite: "lax"');
        expect(session).toContain("path: ADMIN");
        expect(session).toContain('session.kind === "user"');
        // Belirteç yanıt gövdesine, başlığa ya da adrese yazılmaz: tek yeri çerezdir
        expect(session.match(/session\.token/g)).toHaveLength(1);
    });

    test("tarayıcıya giden bileşenler oturuma, çereze ve sunucu ortamına dokunmaz", async () => {
        const files = [...(await sources("app")), ...(await sources("components"))];
        const client: string[] = [];
        for (const file of files) {
            const body = await text(file);
            if (!isClient(body)) continue;
            client.push(file);
            expect(body, file).not.toMatch(/from\s+["'](next\/headers|@\/lib\/admin\/(session|load)|@perafly\/site\/next)["']/);
            expect(body, file).not.toMatch(/process\.env\.PERAFLY_/);
            expect(body, file).not.toMatch(/createClient|\.auth\.|document\.cookie|localStorage|sessionStorage/);
        }
        // Formların durumunu taşıyan bileşenler istemcidedir; sayfaların kendisi değil
        expect(client).toContain("components/admin/ActionForm.tsx");
        expect(client.filter((file) => file.startsWith("app/admin/") && file.endsWith("page.tsx"))).toEqual([]);
    });

    test("panelin her sayfası ve eylemi oturumu sunucuda sorar", async () => {
        const pages = (await sources("app/admin/(panel)")).filter((file) => file.endsWith("page.tsx") || file.endsWith("layout.tsx"));
        expect(pages.length).toBeGreaterThanOrEqual(8);
        for (const file of pages) expect(await text(file), file).toMatch(/requireSession\(\)|readableCollections?\(/);
        const actions = await text("app", "admin", "actions.ts");
        expect(actions).toMatch(/^\s*(\/\*[\s\S]*?\*\/\s*)*["']use server["']/);
        // Girişten önceki eylemler dışında hepsi oturum ister
        const exported = [...actions.matchAll(/export async function (\w+)\(/g)].map((match) => match[1]!);
        const open = ["signIn", "requestPasswordReset", "setPassword", "signOut"];
        for (const name of open) expect(exported).toContain(name);
        for (const name of exported.filter((entry) => !open.includes(entry))) {
            const body = actions.slice(actions.indexOf(`export async function ${name}(`)).split(/\nexport async function /)[0]!;
            expect(body, name).toContain("await requireSession()");
        }
    });

    test("yardımcılar yalnız örneğin içindekileri ve paketi içe aktarır", async () => {
        for (const file of [...(await sources("app")), ...(await sources("components")), ...(await sources("lib"))]) {
            for (const match of (await text(file)).matchAll(/from\s+["']([^"']+)["']/g)) {
                const from = match[1]!;
                if (from.startsWith("@/") || from.startsWith(".")) continue;
                expect(["react", "react-dom", "next", "@perafly/site"], `${file} imports ${from}`).toContain(from.startsWith("@") ? from.split("/").slice(0, 2).join("/") : from.split("/")[0]);
            }
        }
        // Klasörün dışını gösteren yol yok: örnek tek başına yayınlanır
        for (const file of [...(await sources("app")), ...(await sources("components")), ...(await sources("lib"))]) {
            for (const match of (await text(file)).matchAll(/from\s+["'](\.[^"']*)["']/g)) {
                const target = resolve(dirname(join(SITE, file)), match[1]!);
                expect(relative(SITE, target).startsWith(".."), `${file} → ${match[1]}`).toBe(false);
            }
        }
    });
});
