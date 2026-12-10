/*
 * Düzenleyicinin kabuğundaki parçaların paylaştığı türler: sunucudan gelen değişmez bilgiler (`EditorEnv`), açık sayfa
 * (`OpenPage`) ve kabuğun panellere verdiği her şey (`Shell`).
 *
 * Kabuğun her paneli (blok, bölüm, katmanlar, blok ekle, yerleşimler, bölüm ekle, site stilleri) `shell` alır: depoya
 * ve tuvale onun üzerinden ulaşır. Paneller birbirini içe aktarmaz; hangisinin açık olduğu depodadır (`ui.panel`).
 */
import type { SiteData, SiteSource } from "@site/data";
import type { PageLink, PageRights, PageStatus } from "../pages/types";
import type { ShellBridge } from "./bridge";

/** Oturum boyunca değişmeyenler: sunucu sayfası verir (app/admin/(builder)/pages/edit/page.tsx) */
export interface EditorEnv {
  /** `pages` koleksiyonu projede açık ve rol okuyabiliyor. Değilse sayfa kaydedilemez: düzenleyici deneme modundadır */
  available: boolean;
  /** Koleksiyonda taslak var: "Kaydet" taslağa yazar, "Yayınla" siteye çıkarır. Yoksa her kayıt hemen yayındadır */
  drafts: boolean;
  /** Rolün sayfalarda yapabildikleri. Yalnız neyin gösterileceğine karar verir; API denetler */
  rights: PageRights;
  /** Rol site stillerini kaydedebiliyor (`settings` koleksiyonunu güncelleyebiliyor) */
  styles: boolean;
  /** Adres alanlarının önerileri: sitenin sayfaları ve hizmet sayfaları */
  links: readonly PageLink[];
  /** Sitenin içeriği (telefon, hizmetler…): küçük resimler blokları bununla çizer (`siteData(source)`) */
  source: SiteSource;
}

/** Açık sayfanın kaydı. İlk kayıt, yayınlama ve adres değişimi bunu değiştirir: kabuk durumunda tutar */
export interface OpenPage {
  /** Sayfanın kayıtlı adresi */
  path: string;
  /** Yerleşik sayfanın adı ("Ana sayfa"); düzenleyiciyle kurulan sayfada `null` */
  builtin: string | null;
  recordId: string | null;
  status: PageStatus;
  /** Kayıttaki belgeden atılan blok sayısı (türü kodda artık olmayanlar) */
  dropped: number;
}

/** Tuval çerçevesinin kabuğun görünüm alanındaki yeri: tuvalin pikselleri kabuğunkine bununla çevrilir */
export interface FrameRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Kabuğun panellere verdiği her şey */
export interface Shell {
  /** Depo (`bridge.store`) ve tuval (`bridge.canvas`; tuval yüklenene dek `null`) */
  bridge: ShellBridge;
  env: EditorEnv;
  /** `siteData(env.source)`: blokların okuduğu site içeriği */
  data: SiteData;
  /** Tuval çerçevesinin şu anki yeri; çerçeve henüz yoksa `null` */
  frame(): FrameRect | null;
}

/** Yüzen bir panelin ilk konumu, kabuğun görünüm alanında (arayüz takımının `FloatingPanel`'i aynı biçimi alır) */
export interface PanelSpot {
  left?: number;
  right?: number;
  top: number;
  /** Panelin çıkabileceği en üst nokta (üst çubuğun altı): sürüklenirken ve boyu uzarken de üst çubuğu örtmez */
  minTop?: number;
}
