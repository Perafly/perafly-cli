/*
 * `@site/config`: yönetim paketinin bu site hakkında bildikleri (sunucuda ve tarayıcıda).
 *
 * Başlangıç hâli (`npx @perafly/admin init`): yalnız panel. Sayfa düzenleyicisi kapalı, kodda sayfa yok, hiçbir
 * koleksiyonun sitede sayfası, kısa yolu ya da bekleyen sayısı yok. `NAV` ve `VIEWS` yazılmadı: panel koleksiyonları
 * şemadan çizer (listeler "İçerik"te, tekiller Ayarlar'da). Site büyüdükçe: node_modules/@perafly/admin/docs/adapters.md
 * (`@site/config`), docs/architecture.md §4 (`NAV`, `VIEWS`).
 */
import type { SiteConfig } from "@perafly/admin/contract";

/*
 * Panelde görünen site. Logo ve işaret verilmedi: giriş ekranı sitenin adını yazar, kenar çubuğu adın baş harfini
 * çizer. Eklemek için dosyaları `public/`'e koyup gerçek boyutlarıyla yazın (ikisi de beyaz zeminde okunmalı):
 *
 *     logo: { src: "/logo.svg", width: 240, height: 48 },    geniş logo: giriş ekranı
 *     mark: { src: "/icon.png", width: 512, height: 512 },   kare işaret: kenar çubuğu
 *
 * `url` sitenin adresidir (`https://…`): düzenleyicinin arama önizlemesi gösterir. Panel adresi Perafly projesinden okur.
 */
export const ADMIN: SiteConfig["ADMIN"] = {
    name: "__PERAFLY_SITE_NAME__",
    url: "",
};

/**
 * Sayfa düzenleyicisi bu sitede açık mı. `false`: yalnız panel; "Web sitesi", "Sayfalar" ve "SEO" bulunamaz olur.
 * Düzenleyiciyi eklemek: node_modules/@perafly/admin/docs/install.md, adım 4.
 */
export const BUILDER = false;

/** Sitenin kodda duran rotaları. `reserved`: kodda rotası olan ilk adres parçaları; site `api`, `blog`… ekledikçe yazın */
export const PATH_RULES: SiteConfig["PATH_RULES"] = {
    builtin: [],
    reserved: ["admin"],
    templateParents: {},
};

/** Kaydın sitedeki sayfası ("Sitede gör"): henüz hiçbir koleksiyonun sitede sayfası yok */
export const publicPath: SiteConfig["publicPath"] = () => null;

/** Kayıt sayfasının başındaki kısa yollar ("Ara", "E-posta gönder"): yok */
export const quickLinks: SiteConfig["quickLinks"] = () => [];

/** Ana sayfada ayrıca sayılan kayıtlar ("3 yeni"): yok */
export const pending: SiteConfig["pending"] = () => null;
