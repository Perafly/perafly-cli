/*
 * `@site/templates`: "Bölüm ekle" ve "Sayfa ekle" pencerelerinin hazır bölümleri, sayfaları ve kategorileri.
 *
 * Başlangıç hâlinde hepsi boştur: şablonlar sitenin bloklarından kurulur, yalnız panel olan sitenin bloğu yoktur.
 * Bloklar yazıldıktan sonra: node_modules/@perafly/admin/docs/adapters.md (`@site/templates`), docs/site-guide.md §6.
 */
import type { SiteTemplates } from "@perafly/admin/contract";

export const SECTION_TEMPLATES: SiteTemplates["SECTION_TEMPLATES"] = [];

export const SECTION_CATEGORIES: SiteTemplates["SECTION_CATEGORIES"] = [];

export const PAGE_TEMPLATES: SiteTemplates["PAGE_TEMPLATES"] = [];

export const PAGE_CATEGORIES: SiteTemplates["PAGE_CATEGORIES"] = [];
