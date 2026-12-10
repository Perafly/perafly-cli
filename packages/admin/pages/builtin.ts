/*
 * Yerleşik sayfa: sitenin kodla gelen bir sayfası. Listesini site verir (`@site/server` `BUILTIN`).
 *
 * Belgesi koddadır. Düzenleyicide açılıp kaydedildiğinde `pages` koleksiyonunda aynı adresle bir kayıt oluşur ve site
 * artık o kaydı çizer; kayıt silinirse (panelde "Varsayılana dön") sayfa koddaki hâline döner. Böylece site, koleksiyon
 * hiç açılmamışken de eksiksiz çalışır.
 */
import type { Metadata } from "next";
import type { SiteData } from "@site/data";
import type { PageSettings } from "../core/state";
import type { PageDoc } from "../core/types";

/** Yapısal veriyi üretenin bildikleri: sayfanın geçerli ayarları ve belgede hangi blokların olduğu */
export interface JsonLdContext {
  settings: PageSettings;
  /** Belgede bu türden bir blok var mı: soru bölümü kaldırıldıysa soru şeması da basılmaz */
  has: (type: string) => boolean;
}

export interface BuiltinPage {
  path: string;
  /** Panelde görünen ad */
  name: string;
  doc: PageDoc;
  /** Kayıt yokken sayfanın başlığı ve açıklaması; düzenleyicinin "Sayfa" sekmesi bunlarla açılır */
  defaults: (data: SiteData) => Pick<PageSettings, "title" | "description">;
  /** Kodda yazılmış arama motoru etiketleri. Kayıt varsa başlık ve açıklama onun üstüne yazılır */
  metadata: (data: SiteData) => Metadata;
  /** Sayfanın yapısal verisi (JSON-LD), metin olarak */
  jsonLd: (data: SiteData, context: JsonLdContext) => string;
}
