/*
 * `@site/data`: sitenin içerik modeli (sunucuda ve tarayıcıda). Paket bu tipleri ve işlevleri olduğu gibi taşır.
 *
 * Başlangıç hâlinde içerik yok: kaynak ve istemci içeriği yalnız paketin yazdığı alanları taşır, blokların `data`'sı
 * kaynağın kendisidir. Site bloklarına içerik verdikçe (telefon, adres, hizmetler) alanlar buraya eklenir:
 * node_modules/@perafly/admin/docs/adapters.md (`@site/data`), docs/site-guide.md §4.
 */
import type { SiteDataModule } from "@perafly/admin/contract";
import type { HeaderSettings } from "@perafly/admin/core/header";
import type { NavView } from "@perafly/admin/core/nav";

/** Sunucudan tarayıcıya giden düz kaynak (JSON'a çevrilebilir) */
export interface SiteSource {
    /** Sayfa düzenleyicisinde kaydedilmiş menü, çözülmüş hâliyle (paket yazar) */
    nav?: NavView[];
}

/** Blokların `data` olarak aldığı içerik: başlangıçta kaynağın kendisi */
export type SiteData = SiteSource;

/** İstemci bileşenlerine giden küçük içerik; üç alanı paket yazar */
export interface ClientSiteData {
    nav?: NavView[];
    header?: HeaderSettings;
    social?: string[];
}

export const siteData = (source: SiteSource): SiteData => source;

/** Sitenin sosyal medya adresleri (üst bilginin "Sosyal bağlantılar" ayarı çizer): yok */
export const socialLinks: SiteDataModule["socialLinks"] = () => [];

const TURKISH: Readonly<Record<string, string>> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };

/** Addan adres parçası: "Kiralama Rehberi" → "kiralama-rehberi" (yeni sayfanın adresi) */
export const slugify = (value: string): string =>
    value
        .toLocaleLowerCase("tr")
        .replace(/[çğıöşü]/g, (letter) => TURKISH[letter] ?? letter)
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

/**
 * Görsel Next'in görsel iyileştiricisinden geçebilir mi: yalnız sitenin kendi dosyaları (`public/`). Panelden
 * yüklenenler (`/_files/…`) ve dış adresler olduğu gibi sunulur.
 */
export const isOptimizable = (src: string): boolean => src.startsWith("/") && !src.startsWith("//") && !src.startsWith("/_files/");
