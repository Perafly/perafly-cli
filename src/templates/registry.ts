/**
 * Site şablonları: ad, kaynak klasör (`examples/`), tek satırlık açıklama ve kopyadan sonraki adımlar.
 * `scripts/templates-pack.mjs` aynı adları aynı klasörlerden paketler (test/templates.test.ts eşliği sınar).
 * Adımlar örneklerin README'lerindeki kurulum sırasıdır; komutlar şablonun kopyalandığı klasörde çalışır.
 */

export interface NextStep {
    command: string;
    description: string;
}

export interface TemplateInfo {
    name: string;
    /** Depodaki kaynak klasör (yalnız bilgi; yük derlemede üretilir) */
    source: string;
    description: { tr: string; en: string };
    /** `linked`: klasör zaten bir projeye bağlıysa (ya da `--create` verildiyse) proje açma adımı atlanır */
    next: (opts: { linked: boolean }) => NextStep[];
}

const install: NextStep = { command: "npm install", description: "Install Next.js, React and the two Perafly packages" };
const createProject: NextStep = { command: "perafly projects create --name <name> --link", description: "Create an empty project and link this folder (or: perafly init --create)" };
const adminRoutes: NextStep = { command: "npx @perafly/admin init --no-builder", description: "Write the admin panel's route files in app/admin (files that exist are left alone)" };
const publish: NextStep = { command: "perafly publish", description: "Upload the source; Perafly installs, builds and runs the site" };
/** Yeni takımda proje özel açılır (backend docs/API.md §19): yayınlanan siteyi ziyaretçi ancak bu adımdan sonra açar */
const sharePublic: NextStep = { command: "perafly share public", description: "Open the site to everyone when it is ready: a new project is private at first" };
/** İçerik şablonunun taslak önizleme rotası (app/api/perafly/preview): Stüdyo'nun önizlemesi taslağı bu sitede açar */
const studioPreview: NextStep = { command: "perafly studio --preview-path /api/perafly/preview", description: "Tell Studio where this site previews drafts" };
const inviteAdmin: NextStep = { command: "perafly users invite <email> --role admin", description: "Invite the first person to the admin panel at /admin (they get a link to set a password)" };
/** Değişiklik kancası plana bağlıdır (ücretsiz planda yoktur): `--no-hooks` dosyanın geri kalanını uygular */
const NO_HOOKS = "On a plan without change hooks add --no-hooks";

export const TEMPLATES: readonly TemplateInfo[] = [
    {
        name: "shop",
        source: "examples/shop-site",
        description: {
            tr: "Mağaza: katalog, ürün sayfası, sepet, ödeme ve sipariş sayfası; örnek ürünler ve mağaza ayarları",
            en: "Shop: catalogue, product pages, cart, checkout and order page, with sample products and store settings"
        },
        next: ({ linked }) => [
            install,
            ...(linked ? [] : [createProject]),
            { command: "perafly data apply content/schema.json", description: `Create the content collections (settings, home, info_pages). ${NO_HOOKS}` },
            { command: "npm run seed", description: "Add the sample settings, home page and pages" },
            { command: "perafly store setup", description: "Turn the store on with default settings" },
            { command: "perafly store settings --data content/store-settings.json", description: "Currency, tax, shipping, pickup and checkout settings" },
            { command: "perafly store products import content/products.csv --dry-run", description: "See what the import would do" },
            { command: "perafly store products import content/products.csv", description: "Add the sample products and their categories" },
            adminRoutes,
            publish,
            sharePublic,
            { command: "perafly store payments connect", description: "Connect the Efespay secret key to take payments (read from a hidden prompt or stdin, never from an argument)" },
            inviteAdmin
        ]
    },
    {
        name: "content",
        source: "examples/content-site",
        description: {
            tr: "İçerik sitesi: ana sayfa blokları, yazarlar ve blog yazıları; örnek içerik",
            en: "Content site: home page blocks, authors and blog posts, with sample content"
        },
        next: ({ linked }) => [
            install,
            ...(linked ? [] : [createProject]),
            { command: "perafly data apply content/schema.json", description: `Create the content collections (settings, home, authors, posts). ${NO_HOOKS}` },
            { command: "npm run seed", description: "Add the sample content (skip it to start empty)" },
            adminRoutes,
            publish,
            sharePublic,
            studioPreview,
            inviteAdmin
        ]
    }
];

export const findTemplate = (name: string): TemplateInfo | undefined => TEMPLATES.find((t) => t.name === name);
