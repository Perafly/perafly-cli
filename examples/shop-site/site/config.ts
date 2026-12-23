/*
 * `@site/config`: what the admin panel (`@perafly/admin`, at /admin) knows about this site. Read on the server and in
 * the browser.
 *
 * The panel builds its lists and forms from the collections in content/schema.json, and it has the store's own
 * screens (products, orders, discounts, customers, store settings) for a project whose store is set up. This file only
 * says where the site's collections sit in the sidebar (`NAV`), how their lists and forms look (`VIEWS`) and which page
 * of the site shows a record (`publicPath`). What a person may do is decided by their role, on the API; nothing in this
 * file grants anything.
 *
 * Reference: node_modules/@perafly/admin/docs/adapters.md (`@site/config`), docs/architecture.md §4 (`NAV`, `VIEWS`).
 */
import type { CollectionView, NavSection } from "@perafly/admin/core/admin";
import type { SiteConfig } from "@perafly/admin/contract";

/*
 * The site as the panel shows it. `lang` is the panel's language ("tr" or "en"), separate from the shop's
 * (`SITE_LOCALE`). `timeZone` is the zone the panel shows dates and order times in.
 *
 * No logo or mark: the sign-in page writes the name and the sidebar draws its first letter. To add them, put the files
 * in `public/` and give their real sizes (both must be readable on white):
 *
 *     logo: { src: "/logo.svg", width: 240, height: 48 },    wide logo: the sign-in page
 *     mark: { src: "/mark.png", width: 512, height: 512 },   square mark: the sidebar
 */
export const ADMIN: SiteConfig["ADMIN"] = {
    name: "Nilva",
    url: "",
    lang: "tr",
    timeZone: "Europe/Istanbul",
};

/** No page editor: the shop's pages are its own components (app/(site)), not editor blocks */
export const BUILDER = false;

/**
 * The first parts of the addresses that this site's code owns: the panel, the API routes, the shop's routes and the
 * pictures in `public/images`. Only the page editor reads this list (it refuses to put a page there); the shop's own
 * pages (`info_pages`) must not take these slugs either.
 */
export const PATH_RULES: SiteConfig["PATH_RULES"] = {
    builtin: [],
    reserved: ["admin", "api", "images", "urunler", "urun", "kategori", "sepet", "odeme", "siparis"],
    templateParents: {},
};

/** The page of the site that shows a record ("View live", and where "Preview draft" opens); `null` when there is none */
export const publicPath: SiteConfig["publicPath"] = (collection, record) => {
    switch (collection) {
        // Site settings are the header and the footer of every page
        case "settings":
        case "home":
            return "/";
        case "info_pages": {
            const slug = record?.slug;
            return typeof slug === "string" && slug ? `/${encodeURIComponent(slug)}` : null;
        }
        default:
            return null;
    }
};

/** Shortcuts at the top of a record's page: none */
export const quickLinks: SiteConfig["quickLinks"] = () => [];

/** Records counted apart on the panel's home page: none (orders to fulfil come from the store's own summary) */
export const pending: SiteConfig["pending"] = () => null;

/*
 * The sidebar's sections for the site's own content: the home page, then the shop's pages. Site settings (a single
 * in no section) stays under Settings; the store's screens are the panel's own. Labels are in the panel's language.
 */
export const NAV: readonly NavSection[] = [
    // Not "Ana sayfa": that is the name of the panel's own first page, and the sidebar would list it twice
    { id: "home-page", label: "Site ana sayfası", description: "Ziyaretçinin ilk gördüğü sayfa: üst bölüm, öne çıkanlar, kategoriler.", items: [{ collection: "home" }] },
    { id: "shop-pages", label: "Sayfalar", description: "Hakkımızda, iletişim ve ödemenin bağlantı verdiği politikalar.", items: [{ collection: "info_pages" }] },
];

/** How each collection looks in the panel: list columns and the cards of its form. Field names are content/schema.json's */
export const VIEWS: Readonly<Record<string, CollectionView>> = {
    home: {
        description: "Ana sayfanın metinleri. Ürünler ve kategoriler mağazadan gelir: öne çıkanlar, ürünün \"Öne çıkar\" seçeneğidir.",
        groups: [
            { label: "Üst bölüm", fields: ["eyebrow", "title", "lead", "cta", "secondaryCta", "hero"] },
            { label: "Güvenceler", fields: ["promises"] },
            { label: "Ürünler ve kategoriler", fields: ["featuredHeading", "featuredCount", "showCategories", "categoriesHeading"] },
            { label: "Duyuru bandı", fields: ["bannerTitle", "bannerText", "bannerLink", "bannerImage"] },
        ],
    },
    info_pages: {
        description: "Mağazanın sayfaları. Yayımlanan sayfa /<adres> adresindedir; politikalar alt bilgide \"Yardım\" altında listelenir.",
        columns: ["title", "slug", "kind"],
        tabs: "kind",
        createLabel: "Sayfa ekle",
        empty: { title: "Henüz sayfa yok", text: "Yeni sayfa siz yayımlayana kadar taslak kalır." },
        groups: [
            { label: "Sayfa", fields: ["title", "summary", "body"] },
            { label: "Ayrıntılar", fields: ["slug", "kind", "position", "showContact"] },
        ],
    },
    settings: {
        description: "Mağazanın adı, duyuru satırı, üst menü, alt bilgi ve iletişim bilgileri.",
        groups: [
            { label: "Mağaza", fields: ["storeName", "tagline", "announcement"] },
            { label: "Üst menü", fields: ["navigation"] },
            { label: "İletişim", fields: ["email", "phone", "address", "social"] },
            { label: "Alt bilgi", fields: ["footerLinks", "footerNote"] },
        ],
    },
};
