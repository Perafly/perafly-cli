/*
 * Panelin çerçevesinin verisi: kenar çubuğunun satırları, adresten hangi satırın etkin olduğu, arama penceresinin
 * hedefleri ve ana sayfanın kısa yolları.
 *
 * Saf hesaplardır (React ve Next.js yok): çerçeve veriyi sunucuda toplar (../../next/panel/layout.tsx), istemci
 * bileşenleri (./Sidebar.tsx, ./SearchDialog.tsx) ve ana sayfa (../../next/panel/home.tsx) aynı kurallarla çizer. Hangi
 * satırın görüneceği rolün izinlerine ve sayfa düzenleyicisinin açık olup olmadığına göredir; neye izin verildiğini API
 * denetler. Tarayıcıya da gittiği ve testleri React'siz koştuğu için burada yalnız saf modüller içe aktarılır: paketin
 * çekirdeği ve simgelerin verisi (./model.test.ts). Ekranların adları ve açıklamaları arayüzün dilindedir: çağıran
 * `UI_LANG`'ı geçirir (../../core/lang.ts).
 */
import { pendingText, sectionOf, type NavGroup, type PendingCount, type ResolvedItem, type ResolvedSection } from "../../core/admin";
import { pick, upperIn, type UiLang } from "../../core/lang";
import type { IconName } from "../../editor/iconPaths";
import { storeAllows, type StoreAccess, type StoreAreaValue } from "../lib/store";

const TEXT = {
    tr: {
        home: "Ana sayfa",
        website: "Web sitesi",
        pages: "Sayfalar",
        pagesText: "Sayfaları ekleyin, düzenleyin ve yayınlayın; menüyü kurun.",
        styles: "Stiller",
        stylesText: "Renkler, yazı tipleri ve düğmeler: sitenin görünüşü.",
        files: "Dosyalar",
        filesText: "Görselleri ve belgeleri yükleyin, düzenleyin.",
        seo: "SEO",
        seoText: "Sayfaların arama motorlarındaki görünümü.",
        settings: "Ayarlar",
        settingsText: "Site bilgileri, kullanıcılar ve hesabınız.",
        analytics: "Ölçüm",
        analyticsText: "Sitenizin trafiği: sayfa görüntülemeleri, ziyaretçiler, en çok bakılan sayfalar.",
        panel: "Panel",
        section: "Bölüm",
        siteStatus: "Site durumu",
        store: "Mağaza",
        users: "Kullanıcılar",
        roles: "Roller",
        account: "Hesabım",
        waiting: (count: string) => `${count} bekleyen kayıt`,
        storeHome: "Mağazaya genel bakış",
        products: "Ürünler",
        newProduct: "Ürün ekle",
        importProducts: "Ürünleri içe aktar",
        categories: "Kategoriler",
        orders: "Siparişler",
        customers: "Müşteriler",
        discounts: "İndirimler",
        newDiscount: "İndirim ekle",
        sellingTools: "Satış araçları",
        storeSettings: "Mağaza ayarları",
        storeGeneral: "İşletme bilgileri",
        storePayments: "Ödemeler",
        storeCheckout: "Ödeme adımı",
        storeShipping: "Gönderim",
        storeTaxes: "Vergiler",
        storeCart: "Sepet",
        storeLowStock: "Düşük stok uyarıları",
        storeProductFields: "Ürün alanları",
        extensions: "Uzantılar",
        assistant: "Yapay zekâ asistanı",
    },
    en: {
        home: "Home",
        website: "Website",
        pages: "Pages",
        pagesText: "Add, edit and publish pages; set up the menu.",
        styles: "Styles",
        stylesText: "Colors, fonts and buttons: how the site looks.",
        files: "Files",
        filesText: "Upload and organize images and documents.",
        seo: "SEO",
        seoText: "How the pages appear in search engines.",
        settings: "Settings",
        settingsText: "Site details, users and your account.",
        analytics: "Analytics",
        analyticsText: "Your site's traffic: page views, visitors and top pages.",
        panel: "Panel",
        section: "Section",
        siteStatus: "Site status",
        store: "Store",
        users: "Users",
        roles: "Roles",
        account: "My account",
        waiting: (count: string) => `${count} pending records`,
        storeHome: "Store overview",
        products: "Products",
        newProduct: "Add product",
        importProducts: "Import products",
        categories: "Categories",
        orders: "Orders",
        customers: "Customers",
        discounts: "Discounts",
        newDiscount: "Add discount",
        sellingTools: "Selling tools",
        storeSettings: "Store settings",
        storeGeneral: "Business information",
        storePayments: "Payments",
        storeCheckout: "Checkout",
        storeShipping: "Shipping",
        storeTaxes: "Taxes",
        storeCart: "Cart",
        storeLowStock: "Low stock alerts",
        storeProductFields: "Product fields",
        extensions: "Extensions",
        assistant: "AI assistant",
    },
};

/** Çerçevenin bildiği izinler ve durum (./data.ts `accessOf`) */
export interface Access {
    /** Sayfa düzenleyicisi açık (`SITE_BUILDER=off` değil) */
    builder: boolean;
    /** Rol dosyaları görebiliyor */
    media: boolean;
    /** Rol site stillerini kaydedebiliyor: düzenleyicinin stiller paneli ancak o zaman açılır */
    styles: boolean;
    /** Rol kullanıcıları ve rolleri yönetebiliyor */
    users: boolean;
    /** Rol sitenin trafik özetini okuyabiliyor: "Ölçüm" ancak o zaman görünür */
    analytics: boolean;
    /**
     * Rolün mağaza izinleri (../lib/store.ts `StoreAccess`, ../lib/storeAccess.ts). Herhangi biri varsa kenar çubuğunda
     * yerleşik "Mağaza" bölümü ve Ayarlar'da mağaza sayfaları görünür; mağazanın kurulu olup olmadığına bakılmaz (kurulmamış
     * mağaza, mağazanın ana sayfasında bir durumdur).
     */
    store: StoreAccess;
}

/** Bekleyen kayıtlar (../lib/home.ts `loadPending`) */
export type Waiting = PendingCount;

/** Arama penceresinin bildiği sayfa: düzenleyicinin adresi bundan çıkar (`queryOf`) */
export interface PageRef {
    name: string;
    path: string;
    builtin: boolean;
    recordId: string | null;
}

/** Panelin sabit bir ekranı: kenar çubuğunda ve aramada aynıdır */
export interface Screen {
    key: string;
    label: string;
    href: string;
    icon: IconName;
}

/** Ana sayfanın kısa yollarında da duran ekran: kartında bir cümle */
export interface Destination extends Screen {
    description: string;
}

export const HOME_KEY = "home";
export const WEBSITE_KEY = "website";

export const ANALYTICS_KEY = "analytics";
/** Kenar çubuğundaki yerleşik mağaza bölümünün satırı */
export const STORE_KEY = "store";
/** Ayarlar'ın mağaza sayfası: mağaza ayarlarının dağıtım sayfası */
export const STORE_SETTINGS_HREF = "/admin/settings/store";

/**
 * Mağazanın ekranlarının adresleri (dilden bağımsız). Rota dosyaları ../../routes.json'dadır; ekranların gövdeleri
 * ../../next/store/ ve ../../next/settings/ altındadır.
 */
export const STORE_HREF = {
    home: "/admin/store",
    products: "/admin/store/products",
    newProduct: "/admin/store/products/new",
    importProducts: "/admin/store/products/import",
    exportProducts: "/admin/store/products/export",
    categories: "/admin/store/categories",
    orders: "/admin/store/orders",
    exportOrders: "/admin/store/orders/export",
    customers: "/admin/store/customers",
    discounts: "/admin/store/discounts",
    newDiscount: "/admin/store/discounts/new",
    sellingTools: "/admin/store/selling-tools",
    settings: STORE_SETTINGS_HREF,
    extensions: "/admin/settings/extensions",
    assistant: "/admin/settings/assistant",
} as const;

/** Bir ürünün, siparişin, müşterinin, indirimin ve uzantının sayfası */
export const storeItemHref = (kind: "product" | "order" | "customer" | "discount" | "extension", id: string): string => {
    const base = { product: STORE_HREF.products, order: STORE_HREF.orders, customer: STORE_HREF.customers, discount: STORE_HREF.discounts, extension: STORE_HREF.extensions }[kind];
    return `${base}/${encodeURIComponent(id)}`;
};

/** Ayarlar → Mağaza'nın alt sayfaları, dağıtım sayfasındaki sırayla (başvuru panelin "Satış" satırları) */
export const STORE_SETTINGS_PAGES = ["general", "payments", "checkout", "shipping", "taxes", "cart", "low-stock", "product-fields"] as const;
export type StoreSettingsPage = (typeof STORE_SETTINGS_PAGES)[number];

/** Bir mağaza ayarları sayfasının adı ve adresi */
export const storeSettingsPage = (page: StoreSettingsPage, lang: UiLang = "tr"): { key: string; label: string; href: string } => {
    const T = pick(TEXT, lang);
    const label = {
        general: T.storeGeneral,
        payments: T.storePayments,
        checkout: T.storeCheckout,
        shipping: T.storeShipping,
        taxes: T.storeTaxes,
        cart: T.storeCart,
        "low-stock": T.storeLowStock,
        "product-fields": T.storeProductFields,
    }[page];
    return { key: `settings:store:${page}`, label, href: `${STORE_SETTINGS_HREF}/${page}` };
};

/**
 * Yerleşik "Mağaza" bölümünün ögeleri, başvuru panelin ticaret bölümünün sırasıyla (Ürünler, Siparişler, İndirimler,
 * Satış araçları; Müşteriler siparişlerin yanında): her biri rolün o alanı okuyabildiği kadar. Satış araçları mağazada
 * herhangi bir izni olana görünür. Mağazada hiçbir izni olmayana boş.
 */
export const storeItems = (store: StoreAccess, lang: UiLang = "tr"): NavLeaf[] => {
    if (!store.any) return [];
    const T = pick(TEXT, lang);
    const leaf = (key: string, label: string, href: string): NavLeaf => ({ key: `store:${key}`, label, href, badge: null });
    const can = (area: StoreAreaValue) => storeAllows(store, area);
    return [
        can("products") && leaf("products", T.products, STORE_HREF.products),
        can("orders") && leaf("orders", T.orders, STORE_HREF.orders),
        can("customers") && leaf("customers", T.customers, STORE_HREF.customers),
        can("discounts") && leaf("discounts", T.discounts, STORE_HREF.discounts),
        leaf("selling-tools", T.sellingTools, STORE_HREF.sellingTools),
    ].filter((entry): entry is NavLeaf => entry !== false);
};

/** Ekranların adresleri: dilden bağımsız (`currentOf` bunlarla bakar) */
const HREF = { home: "/admin", website: "/admin/website", files: "/admin/files", seo: "/admin/seo", analytics: "/admin/analytics" } as const;

interface Screens {
    home: Screen;
    website: Screen;
    pages: Destination;
    styles: Destination;
    files: Destination;
    seo: Destination;
    analytics: Destination;
    settings: Destination;
}

/** Panelin sabit ekranları, `lang` dilinde */
const screens = (lang: UiLang): Screens => {
    const T = pick(TEXT, lang);
    return {
        home: { key: HOME_KEY, label: T.home, href: HREF.home, icon: "home" },
        website: { key: WEBSITE_KEY, label: T.website, href: HREF.website, icon: "globe" },
        pages: { key: "pages", label: T.pages, href: "/admin/pages", description: T.pagesText, icon: "page" },
        styles: { key: "styles", label: T.styles, href: "/admin/pages/edit?path=%2F&panel=styles", description: T.stylesText, icon: "brush" },
        files: { key: "files", label: T.files, href: HREF.files, description: T.filesText, icon: "folder" },
        seo: { key: "seo", label: T.seo, href: HREF.seo, description: T.seoText, icon: "seo" },
        analytics: { key: ANALYTICS_KEY, label: T.analytics, href: HREF.analytics, description: T.analyticsText, icon: "stat" },
        settings: { key: "settings", label: T.settings, href: "/admin/settings", description: T.settingsText, icon: "gear" },
    };
};

/** Ayarlar'ın kısa yol kartı (ana sayfanın kısa yollarının sonuncusu) */
export const settingsShortcut = (lang: UiLang = "tr"): Destination => screens(lang).settings;

/** "Ölçüm"ün kısa yol kartı: rol trafik özetini okuyabiliyorsa, yoksa `null` */
export const analyticsShortcut = (access: Access, lang: UiLang = "tr"): Destination | null => (access.analytics ? screens(lang).analytics : null);

/**
 * Web sitesinin araçları: düzenleyici açıkken Sayfalar, Stiller (rol stilleri kaydedebiliyorsa), Dosyalar (rol dosyaları
 * görebiliyorsa) ve SEO. Düzenleyici kapalıyken yalnız Dosyalar kalır; kenar çubuğunda o zaman tek başına bir satırdır.
 */
export const websiteTools = (access: Access, lang: UiLang = "tr"): Destination[] => {
    const screen = screens(lang);
    return [access.builder && screen.pages, access.builder && access.styles && screen.styles, access.media && screen.files, access.builder && screen.seo].filter(
        (entry): entry is Destination => entry !== false
    );
};

/** Bölümler kenar çubuğundaki sırayla: üst grup (`site`) önce, gelen kutuları (`audience`) sonra */
export const inSidebarOrder = <T extends Pick<ResolvedSection, "group">>(sections: readonly T[]): T[] => [
    ...sections.filter((section) => section.group === "site"),
    ...sections.filter((section) => section.group === "audience"),
];

/** Bölümün gittiği yer: tek ögeli bölüm doğrudan ögesine gider, çok ögeli bölüm açılış sayfasına */
export const sectionTarget = (section: ResolvedSection): string => (section.items.length === 1 ? section.items[0].href : section.href);

/** Bölümün kısa yol kartı: açıklaması yoksa ögelerinin adları */
export const sectionShortcut = (section: ResolvedSection): Destination => ({
    key: `section:${section.id}`,
    label: section.label,
    href: sectionTarget(section),
    description: section.description || section.items.map((item) => item.label).join(", "),
    icon: "list",
});

/* ─── Kenar çubuğu ─── */

/** Satırın yanındaki bekleyen sayısı */
export interface Badge {
    /** Görünen: "3", "99+" */
    text: string;
    /** Ekran okuyucunun okuduğu: "3 yeni" */
    label: string;
}

export interface NavLeaf {
    key: string;
    label: string;
    href: string;
    badge: Badge | null;
}

export interface NavRow extends NavLeaf {
    group: NavGroup;
    /** Satır etkinken altında açılan ögeler; tek ögeli bölümde ve düz satırda boş */
    items: NavLeaf[];
}

/**
 * Bekleyenlerin toplamı; hiç yoksa `null`. 99'dan fazlası "99+" yazılır. Sözcük sitenindir ("3 yeni"); sözcükleri
 * ayrı koleksiyonlar toplanınca panelin genel adı `lang` dilindedir.
 */
const badgeOf = (entries: readonly Waiting[], lang: UiLang): Badge | null => {
    if (entries.length === 0) return null;
    if (entries.length === 1) return { text: `${entries[0].count}${entries[0].capped ? "+" : ""}`, label: pendingText(entries[0]) };
    const count = entries.reduce((sum, entry) => sum + entry.count, 0);
    const text = count > 99 ? "99+" : `${count}${entries.some((entry) => entry.capped) ? "+" : ""}`;
    const words = new Set(entries.map((entry) => entry.word));
    return { text, label: words.size === 1 ? `${text} ${entries[0].word}` : pick(TEXT, lang).waiting(text) };
};

/**
 * Kenar çubuğunun satırları, yukarıdan aşağı: Ana sayfa, Web sitesi (ya da tek başına Dosyalar), rolün mağazada izni
 * varsa yerleşik Mağaza (ögeleri `storeItems`), sitenin bölümleri ve en sonda, rol trafik özetini okuyabiliyorsa Ölçüm
 * (alt grupta, gelen kutularından sonra; Ayarlar altta ayrıdır).
 */
export const navRows = (sections: readonly ResolvedSection[], waiting: readonly Waiting[], access: Access, lang: UiLang = "tr"): NavRow[] => {
    const screen = screens(lang);
    const leaf = (entry: Screen): NavLeaf => ({ key: entry.key, label: entry.label, href: entry.href, badge: null });
    const rows: NavRow[] = [{ ...leaf(screen.home), group: "site", items: [] }];
    const tools = websiteTools(access, lang);
    if (access.builder) rows.push({ ...leaf(screen.website), group: "site", items: tools.map(leaf) });
    else rows.push(...tools.map((tool) => ({ ...leaf(tool), group: "site" as const, items: [] })));
    if (access.store.any) rows.push({ key: STORE_KEY, label: pick(TEXT, lang).store, href: STORE_HREF.home, group: "site", badge: null, items: storeItems(access.store, lang) });
    for (const section of sections) {
        const items = section.items.map((item) => ({
            key: `collection:${item.collection}`,
            label: item.label,
            href: item.href,
            badge: badgeOf(
                waiting.filter((entry) => entry.collection === item.collection),
                lang
            ),
        }));
        const single = items.length === 1;
        rows.push({
            key: `section:${section.id}`,
            label: section.label,
            href: sectionTarget(section),
            group: section.group,
            items: single ? [] : items,
            badge: badgeOf(
                waiting.filter((entry) => section.items.some((item) => item.collection === entry.collection)),
                lang
            ),
        });
    }
    if (access.analytics) rows.push({ ...leaf(screen.analytics), group: "audience", items: [] });
    return rows;
};

/** Etkin satır ve (açılmış bölümde) etkin alt öge */
export interface Current {
    row: string | null;
    item: string | null;
}

const NOWHERE: Current = { row: null, item: null };

/**
 * Adresin kenar çubuğundaki karşılığı. `/admin` Ana sayfa; `/admin/website`, `/admin/files`, `/admin/seo` Web sitesi (ve
 * o alt öge); `/admin/store…` Mağaza (ürünler, kategoriler ve içe aktarma Ürünler ögesi; siparişler, müşteriler,
 * indirimler, satış araçları kendi ögeleri); `/admin/sections/<bölüm>` o bölüm; `/admin/content/<koleksiyon>…`
 * koleksiyonun durduğu bölüm, çok ögeli bölümde ayrıca o koleksiyonun ögesi; `/admin/analytics` Ölçüm.
 */
export const currentOf = (path: string, sections: ResolvedSection[], access: Access): Current => {
    const under = (prefix: string): boolean => path === prefix || path.startsWith(`${prefix}/`);
    if (path === HREF.home || path === `${HREF.home}/`) return { row: HOME_KEY, item: null };
    if (under(HREF.website)) return { row: WEBSITE_KEY, item: null };
    if (under(HREF.analytics)) return access.analytics ? { row: ANALYTICS_KEY, item: null } : NOWHERE;
    if (under(STORE_HREF.home)) {
        if (!access.store.any) return NOWHERE;
        const area = /^\/admin\/store\/([^/?#]+)/.exec(path)?.[1];
        const item = area === "categories" ? "products" : area;
        return { row: STORE_KEY, item: item && storeItems(access.store).some((entry) => entry.key === `store:${item}`) ? `store:${item}` : null };
    }
    for (const tool of ["files", "seo"] as const) {
        if (under(HREF[tool])) return access.builder ? { row: WEBSITE_KEY, item: tool } : { row: tool, item: null };
    }
    const section = /^\/admin\/sections\/([^/]+)/.exec(path);
    if (section) return { row: `section:${section[1]}`, item: null };
    const content = /^\/admin\/content\/([^/]+)/.exec(path);
    if (content) {
        const owner = sectionOf({ sections }, content[1]);
        if (owner) return { row: `section:${owner.id}`, item: owner.items.length > 1 ? `collection:${content[1]}` : null };
    }
    return NOWHERE;
};

/* ─── Arama ─── */

/** Arama penceresinin bir sonucu */
export interface Target {
    key: string;
    label: string;
    /** Sonucun yanındaki gri yazı: nerede durduğu */
    where: string;
    href: string;
    icon: IconName;
}

/**
 * Aramanın bulabildiği hedefler (sayfalar hariç: onların adresi tarayıcıda kurulur): panelin sabit ekranları, rolün
 * mağazada görebildikleri, rolün görebildiği bölümler ve koleksiyonlar, (rol okuyabiliyorsa) Ölçüm, Ayarlar ve sayfaları
 * (rolün mağazada izni varsa mağaza ayarları, Uzantılar ve Yapay zekâ asistanı dahil). Aynı adrese giden ikinci hedef
 * atılır.
 */
export const searchTargets = (sections: readonly ResolvedSection[], settings: readonly ResolvedItem[], access: Access, lang: UiLang = "tr"): Target[] => {
    const T = pick(TEXT, lang);
    const screen = screens(lang);
    const list: Target[] = [];
    const add = (target: Target) => {
        if (!list.some((entry) => entry.href === target.href)) list.push(target);
    };
    const fixed = (entry: Screen, where: string): Target => ({ key: entry.key, label: entry.label, where, href: entry.href, icon: entry.icon });
    add(fixed(screen.home, T.panel));
    if (access.builder) add(fixed(screen.website, T.panel));
    for (const tool of websiteTools(access, lang)) add(fixed(tool, access.builder ? screen.website.label : T.panel));
    if (access.store.any) {
        const store = access.store;
        add({ key: "store", label: T.storeHome, where: T.store, href: STORE_HREF.home, icon: "card" });
        if (storeAllows(store, "products")) add({ key: "store:products", label: T.products, where: T.store, href: STORE_HREF.products, icon: "list" });
        if (storeAllows(store, "products", "write")) {
            add({ key: "store:new-product", label: T.newProduct, where: T.products, href: STORE_HREF.newProduct, icon: "plus" });
            add({ key: "store:import-products", label: T.importProducts, where: T.products, href: STORE_HREF.importProducts, icon: "upload" });
        }
        if (storeAllows(store, "products")) add({ key: "store:categories", label: T.categories, where: T.products, href: STORE_HREF.categories, icon: "folder" });
        if (storeAllows(store, "orders")) add({ key: "store:orders", label: T.orders, where: T.store, href: STORE_HREF.orders, icon: "list" });
        if (storeAllows(store, "customers")) add({ key: "store:customers", label: T.customers, where: T.store, href: STORE_HREF.customers, icon: "users" });
        if (storeAllows(store, "discounts")) add({ key: "store:discounts", label: T.discounts, where: T.store, href: STORE_HREF.discounts, icon: "list" });
        if (storeAllows(store, "discounts", "write")) add({ key: "store:new-discount", label: T.newDiscount, where: T.discounts, href: STORE_HREF.newDiscount, icon: "plus" });
        add({ key: "store:selling-tools", label: T.sellingTools, where: T.store, href: STORE_HREF.sellingTools, icon: "sparkle" });
    }
    for (const section of inSidebarOrder(sections)) {
        const single = section.items.length === 1;
        if (!single) add({ key: `section:${section.id}`, label: section.label, where: T.section, href: section.href, icon: "layers" });
        for (const item of section.items) add({ key: `collection:${item.collection}`, label: item.label, where: single ? T.section : section.label, href: item.href, icon: item.single ? "page" : "list" });
    }
    if (access.analytics) add(fixed(screen.analytics, T.panel));
    add(fixed(screen.settings, T.panel));
    add({ key: "settings:site", label: T.siteStatus, where: T.settings, href: "/admin/settings/site", icon: "info" });
    if (access.store.any) {
        add({ key: "settings:store", label: T.storeSettings, where: T.settings, href: STORE_SETTINGS_HREF, icon: "card" });
        for (const page of STORE_SETTINGS_PAGES) add({ ...storeSettingsPage(page, lang), where: T.storeSettings, icon: "card" });
    }
    add({ key: "settings:extensions", label: T.extensions, where: T.settings, href: STORE_HREF.extensions, icon: "layers" });
    add({ key: "settings:assistant", label: T.assistant, where: T.extensions, href: STORE_HREF.assistant, icon: "sparkle" });
    for (const item of settings) add({ key: `collection:${item.collection}`, label: item.label, where: T.settings, href: item.href, icon: "page" });
    if (access.users) {
        add({ key: "settings:users", label: T.users, where: T.settings, href: "/admin/settings/users", icon: "users" });
        add({ key: "settings:roles", label: T.roles, where: T.settings, href: "/admin/settings/roles", icon: "lock" });
    }
    add({ key: "settings:account", label: T.account, where: T.settings, href: "/admin/settings/account", icon: "user" });
    return list;
};

/**
 * Karşılaştırma biçimi: küçük harf, Türkçe harfler düz karşılıklarıyla (İ/ı → i, ş → s, ç → c, ğ → g, ö → o, ü → u).
 * Arayüzün dilinden bağımsızdır: İngilizce panelde de koleksiyonların ve sayfaların adları Türkçe olabilir.
 */
export const fold = (text: string): string =>
    text
        .toLocaleLowerCase("tr")
        .replace(/ı/g, "i")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

/**
 * Aranan sözcüklerin hepsini (adında ya da yerinde) taşıyan hedefler. Adı aranan sözcükle başlayan önce, adında geçen
 * sonra, yalnız yerinde geçen en sonda; aralarında verilen sıra korunur. Boş aramada sonuç yoktur.
 */
export const matchTargets = <T extends Pick<Target, "label" | "where">>(targets: readonly T[], query: string): T[] => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    return targets
        .flatMap((target, index) => {
            const label = fold(target.label);
            const text = `${label} ${fold(target.where)}`;
            if (!words.every((word) => text.includes(word))) return [];
            return [{ target, index, rank: label.startsWith(words[0]) ? 0 : label.includes(words[0]) ? 1 : 2 }];
        })
        .sort((a, b) => a.rank - b.rank || a.index - b.index)
        .map((entry) => entry.target);
};

/**
 * Hesap dairesindeki harfler: adın ilk iki sözcüğünün baş harfleri ("Ayşe Yılmaz" → "AY"); ad yoksa e-postanın ilk
 * harfi. Büyük harfe `lang` dilinin kuralıyla çevrilir ("ipek": Türkçede "İ", İngilizcede "I").
 */
export const initialsOf = (name: string, email: string, lang: UiLang = "tr"): string =>
    upperIn(
        name
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part.charAt(0))
            .join("") || email.charAt(0),
        lang
    );
