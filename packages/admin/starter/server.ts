/*
 * `@site/server`: yönetim paketinin sunucuda siteden okudukları (yalnız sunucu).
 *
 * Panel kendi verisini oturumdaki kullanıcının belirteciyle okur; buradaki okuyucular sitenin sayfaları ve sayfa
 * düzenleyicisi içindir. Başlangıç hâli Perafly'dan hiçbir şey okumaz ve anahtar istemez: kodda sayfa, kaydedilmiş
 * sayfa, menü, üst ve alt bilgi, tema yok. Düzenleyiciyi eklerken `getPageRecords`, `getRawChrome` ve `getRawTheme`
 * `pages` koleksiyonunu ve `settings` kaydını okumalıdır: node_modules/@perafly/admin/docs/adapters.md
 * (`@site/server`), docs/install.md adım 4.
 */
import "server-only";
import type { SiteServer } from "@perafly/admin/contract";
import { siteData } from "./data";

/** Site bir Perafly projesine bağlı mı: `PERAFLY_PROJECT_ID` yoksa panel kapalıdır, giriş ekranı bunu söyler */
export const isConfigured: SiteServer["isConfigured"] = () => Boolean(process.env.PERAFLY_PROJECT_ID);

export const getSiteSource: SiteServer["getSiteSource"] = async () => ({});

export const getContent: SiteServer["getContent"] = async () => siteData(await getSiteSource());

export const getClientData: SiteServer["getClientData"] = async () => ({});

/** `pages` koleksiyonunun kayıtları: düzenleyici yok, okunmaz */
export const getPageRecords: SiteServer["getPageRecords"] = async () => [];

/** `settings` kaydının düzenleyici alanları: hiç kaydedilmemiş sayılır (site koddaki hâlini çizer) */
export const getRawChrome: SiteServer["getRawChrome"] = async () => ({ nav: null, header: null, footer: null });

export const getRawTheme: SiteServer["getRawTheme"] = async () => null;

/** Kodda duran sayfalar (adres → sayfa): yok */
export const BUILTIN: SiteServer["BUILTIN"] = new Map();

export const NOT_FOUND_METADATA: SiteServer["NOT_FOUND_METADATA"] = { robots: { index: false, follow: false } };

/** Düzenleyiciyle kurulan sayfanın arama motoru etiketleri: sayfanın kendi ayarlarından */
export const pageMetadata: SiteServer["pageMetadata"] = (page, data) => {
    // Koddaki sayfa hiç kaydedilmemişse etiketleri kodda yazıldığı gibidir
    const base = page.builtin?.metadata(data) ?? {};
    if (page.builtin && page.recordId === null) return base;
    const { title, description, image, noindex } = page.settings;
    return {
        ...base,
        ...(title ? { title } : {}),
        ...(description ? { description } : {}),
        alternates: { canonical: page.path },
        ...(noindex ? { robots: { index: false, follow: false } } : {}),
        ...(image.src ? { openGraph: { images: [{ url: image.src, alt: image.alt || title }] } } : {}),
    };
};

/** Sayfanın yapısal verisi (JSON-LD): yok. Boş metni `JsonLd` hiç çizmez (./chrome.tsx) */
export const pageJsonLd: SiteServer["pageJsonLd"] = () => "";

/** Hiç kaydedilmemiş menünün hâli: kodda menü yok */
export const codeNav: SiteServer["codeNav"] = () => ({ links: [], extra: [] });

/** Alt bilgiyi çizen bloklar için kaynağa eklenenler: yok */
export const footerSource: SiteServer["footerSource"] = (source) => source;

/** Adres alanlarının, sitenin sayfaları dışındaki önerileri: yok */
export const extraLinks: SiteServer["extraLinks"] = () => [];
