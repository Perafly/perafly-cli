/*
 * `@site/text`: biçimli metnin bu sitedeki görünümü (sunucuda ve tarayıcıda). Sayfa düzenleyicisinin yerinde yazması
 * metni bu sınıflarla kurar; yalnız panel olan sitede kullanılmaz.
 *
 * Başlangıç hâli paketin kendi sınıflarını verir (@perafly/admin/react/text.css); bağlantının sınıfı ve metin değişkeni
 * yoktur. Site kendi metin biçimlerini yazınca: node_modules/@perafly/admin/docs/adapters.md (`@site/text`).
 */
import type { SiteText } from "@perafly/admin/contract";

/** Metnin içindeki bağlantının sınıfı: yok (tarayıcının bağlantı görünümü) */
export const LINK = "";

/** Metin bloğunun paragraf biçimlerinin sınıfları */
export const PARA_CLASS: SiteText["PARA_CLASS"] = {
    h1: "pf-th",
    h2: "pf-th",
    h3: "pf-th",
    h4: "pf-th",
    p1: "pf-p1",
    p2: "",
    p3: "pf-p3",
    mono: "pf-mono",
    quote: "pf-quote",
    ul: "",
    ol: "",
};

/** Metinlerde kullanılabilen değişkenler (`{telefon}`): yok */
export const VARIABLES: SiteText["VARIABLES"] = [];

/** Değişkenlerin bu sitedeki değerleri: yok */
export const siteVars: SiteText["siteVars"] = () => ({});
