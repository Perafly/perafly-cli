/*
 * Panelin çerçevesinin verisi: kenar çubuğunun satırları, adresten hangi satırın etkin olduğu, arama penceresinin
 * hedefleri ve ana sayfanın kısa yolları.
 *
 * Saf hesaplardır (React ve Next.js yok): çerçeve veriyi sunucuda toplar (../../next/panel/layout.tsx), istemci
 * bileşenleri (./Sidebar.tsx, ./SearchDialog.tsx) ve ana sayfa (../../next/panel/home.tsx) aynı kurallarla çizer. Hangi
 * satırın görüneceği rolün izinlerine ve sayfa düzenleyicisinin açık olup olmadığına göredir; neye izin verildiğini API
 * denetler. Tarayıcıya da gittiği ve testleri React'siz koştuğu için burada yalnız saf modüller içe aktarılır: paketin
 * çekirdeği ve simgelerin verisi (./model.test.ts).
 */
import { pendingText, sectionOf, type NavGroup, type PendingCount, type ResolvedItem, type ResolvedSection } from "../../core/admin";
import type { IconName } from "../../editor/iconPaths";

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

const HOME: Screen = { key: HOME_KEY, label: "Ana sayfa", href: "/admin", icon: "home" };
const WEBSITE: Screen = { key: WEBSITE_KEY, label: "Web sitesi", href: "/admin/website", icon: "globe" };
const PAGES: Destination = { key: "pages", label: "Sayfalar", href: "/admin/pages", description: "Sayfaları ekleyin, düzenleyin ve yayınlayın; menüyü kurun.", icon: "page" };
const STYLES: Destination = { key: "styles", label: "Stiller", href: "/admin/pages/edit?path=%2F&panel=styles", description: "Renkler, yazı tipleri ve düğmeler: sitenin görünüşü.", icon: "brush" };
const FILES: Destination = { key: "files", label: "Dosyalar", href: "/admin/files", description: "Görselleri ve belgeleri yükleyin, düzenleyin.", icon: "folder" };
const SEO: Destination = { key: "seo", label: "SEO", href: "/admin/seo", description: "Sayfaların arama motorlarındaki görünümü.", icon: "seo" };
export const SETTINGS: Destination = { key: "settings", label: "Ayarlar", href: "/admin/settings", description: "Site bilgileri, kullanıcılar ve hesabınız.", icon: "gear" };

/**
 * Web sitesinin araçları: düzenleyici açıkken Sayfalar, Stiller (rol stilleri kaydedebiliyorsa), Dosyalar (rol dosyaları
 * görebiliyorsa) ve SEO. Düzenleyici kapalıyken yalnız Dosyalar kalır; kenar çubuğunda o zaman tek başına bir satırdır.
 */
export const websiteTools = (access: Access): Destination[] =>
    [access.builder && PAGES, access.builder && access.styles && STYLES, access.media && FILES, access.builder && SEO].filter((entry): entry is Destination => entry !== false);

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

/** Bekleyenlerin toplamı; hiç yoksa `null`. 99'dan fazlası "99+" yazılır */
const badgeOf = (entries: readonly Waiting[]): Badge | null => {
    if (entries.length === 0) return null;
    if (entries.length === 1) return { text: `${entries[0].count}${entries[0].capped ? "+" : ""}`, label: pendingText(entries[0]) };
    const count = entries.reduce((sum, entry) => sum + entry.count, 0);
    const text = count > 99 ? "99+" : `${count}${entries.some((entry) => entry.capped) ? "+" : ""}`;
    const words = new Set(entries.map((entry) => entry.word));
    return { text, label: `${text} ${words.size === 1 ? entries[0].word : "bekleyen kayıt"}` };
};

/** Kenar çubuğunun satırları, yukarıdan aşağı: Ana sayfa, Web sitesi (ya da tek başına Dosyalar), sitenin bölümleri */
export const navRows = (sections: readonly ResolvedSection[], waiting: readonly Waiting[], access: Access): NavRow[] => {
    const leaf = (entry: Screen): NavLeaf => ({ key: entry.key, label: entry.label, href: entry.href, badge: null });
    const rows: NavRow[] = [{ ...leaf(HOME), group: "site", items: [] }];
    const tools = websiteTools(access);
    if (access.builder) rows.push({ ...leaf(WEBSITE), group: "site", items: tools.map(leaf) });
    else rows.push(...tools.map((tool) => ({ ...leaf(tool), group: "site" as const, items: [] })));
    for (const section of sections) {
        const items = section.items.map((item) => ({
            key: `collection:${item.collection}`,
            label: item.label,
            href: item.href,
            badge: badgeOf(waiting.filter((entry) => entry.collection === item.collection)),
        }));
        const single = items.length === 1;
        rows.push({
            key: `section:${section.id}`,
            label: section.label,
            href: sectionTarget(section),
            group: section.group,
            items: single ? [] : items,
            badge: badgeOf(waiting.filter((entry) => section.items.some((item) => item.collection === entry.collection))),
        });
    }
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
 * o alt öge); `/admin/sections/<bölüm>` o bölüm; `/admin/content/<koleksiyon>…` koleksiyonun durduğu bölüm, çok ögeli
 * bölümde ayrıca o koleksiyonun ögesi.
 */
export const currentOf = (path: string, sections: ResolvedSection[], access: Access): Current => {
    const under = (prefix: string): boolean => path === prefix || path.startsWith(`${prefix}/`);
    if (path === HOME.href || path === `${HOME.href}/`) return { row: HOME_KEY, item: null };
    if (under(WEBSITE.href)) return { row: WEBSITE_KEY, item: null };
    for (const tool of [FILES, SEO]) {
        if (under(tool.href)) return access.builder ? { row: WEBSITE_KEY, item: tool.key } : { row: tool.key, item: null };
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
 * görebildiği bölümler ve koleksiyonlar, Ayarlar ve sayfaları. Aynı adrese giden ikinci hedef atılır.
 */
export const searchTargets = (sections: readonly ResolvedSection[], settings: readonly ResolvedItem[], access: Access): Target[] => {
    const list: Target[] = [];
    const add = (target: Target) => {
        if (!list.some((entry) => entry.href === target.href)) list.push(target);
    };
    const fixed = (entry: Screen, where: string): Target => ({ key: entry.key, label: entry.label, where, href: entry.href, icon: entry.icon });
    add(fixed(HOME, "Panel"));
    if (access.builder) add(fixed(WEBSITE, "Panel"));
    for (const tool of websiteTools(access)) add(fixed(tool, access.builder ? WEBSITE.label : "Panel"));
    for (const section of inSidebarOrder(sections)) {
        const single = section.items.length === 1;
        if (!single) add({ key: `section:${section.id}`, label: section.label, where: "Bölüm", href: section.href, icon: "layers" });
        for (const item of section.items) add({ key: `collection:${item.collection}`, label: item.label, where: single ? "Bölüm" : section.label, href: item.href, icon: item.single ? "page" : "list" });
    }
    add(fixed(SETTINGS, "Panel"));
    add({ key: "settings:site", label: "Site durumu", where: SETTINGS.label, href: "/admin/settings/site", icon: "info" });
    for (const item of settings) add({ key: `collection:${item.collection}`, label: item.label, where: SETTINGS.label, href: item.href, icon: "page" });
    if (access.users) {
        add({ key: "settings:users", label: "Kullanıcılar", where: SETTINGS.label, href: "/admin/settings/users", icon: "users" });
        add({ key: "settings:roles", label: "Roller", where: SETTINGS.label, href: "/admin/settings/roles", icon: "lock" });
    }
    add({ key: "settings:account", label: "Hesabım", where: SETTINGS.label, href: "/admin/settings/account", icon: "user" });
    return list;
};

/** Karşılaştırma biçimi: küçük harf, Türkçe harfler düz karşılıklarıyla (İ/ı → i, ş → s, ç → c, ğ → g, ö → o, ü → u) */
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

/** Hesap dairesindeki harfler: adın ilk iki sözcüğünün baş harfleri ("Ayşe Yılmaz" → "AY"); ad yoksa e-postanın ilk harfi */
export const initialsOf = (name: string, email: string): string =>
    (
        name
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part.charAt(0))
            .join("") || email.charAt(0)
    ).toLocaleUpperCase("tr");
