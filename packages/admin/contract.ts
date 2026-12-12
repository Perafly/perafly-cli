/*
 * Sitenin yönetim paketine verdikleri: `@site/*` modüllerinin sözleşmesi.
 *
 * Paket siteyi yalnız bu sekiz modülden tanır; paketin kodu sitenin kendi dosyalarını (`@/…`) hiç içe aktarmaz. Her
 * modül sitede bir dosyadır ve sitenin `tsconfig.json`'ındaki `"@site/*"` yolu onları bulur (bu sitede `builder/*`):
 *
 *   @site/config     panelin ve düzenleyicinin site hakkında bildikleri              sunucu ve tarayıcı
 *   @site/data       içerik modeli: düz kaynak → blokların `data`'sı                 sunucu ve tarayıcı
 *   @site/server     içerik ve kayıt okuyucuları, koddaki sayfalar, arama etiketleri   yalnız sunucu ("server-only")
 *   @site/client     sitenin istemci bağlamı, animasyonu kapatma                     tarayıcı
 *   @site/chrome     koddaki üst ve alt bilgi, yapısal veri, önizleme çerçevesi       sunucu bileşenleri
 *   @site/text       biçimli metnin görünümü ve değişkenleri                         sunucu ve tarayıcı
 *   @site/blocks     blok kataloğu                                                   sunucu ve tarayıcı
 *   @site/templates  bölüm ve sayfa şablonları, kategorileri                         sunucu ve tarayıcı
 *
 * Site sözleşmeye uyduğunu derleme anında kanıtlar. Bir dosyada (bu sitede builder/contract.ts):
 *
 *   import type { Fits, SiteConfig, … } from "@perafly/admin/contract";
 *   import type * as config from "./config";
 *   export type Contract = [Fits<typeof config, SiteConfig>, …];
 *
 * Eksik ya da imzası tutmayan bir dışa aktarım `tsc`'de o satırda hata verir. Modülün fazladan dışa aktardığı her
 * şey serbesttir. Tipler (`SiteData`, `SiteSource`, `ClientSiteData`) `@site/data`'nın kendisinden gelir; paket
 * onları çoğunlukla olduğu gibi taşır, yalnız `SourceShape` ve `ClientShape`'teki alanları kendisi yazar.
 *
 * Belgeler: ./docs/ (genel bakış, bağdaştırıcılar, blok yazımı, tasarım akışları, siteyi düzenleyiciye göre kodlama).
 */
import type { ContentRecord, Fields } from "@perafly/site";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import type { ClientSiteData, SiteData, SiteSource } from "@site/data";
import type { CollectionView, NavSection } from "./core/admin";
import type { UiLang } from "./core/lang";
import type { HeaderSettings } from "./core/header";
import type { Vars } from "./core/markup";
import type { NavLink, NavView } from "./core/nav";
import type { ParaStyle } from "./core/paras";
import type { PathRules } from "./core/paths";
import type { Block, PageCategory, PageTemplate, SectionCategory, SectionTemplate } from "./core/types";
import type { BuiltinPage } from "./pages/builtin";
import type { SitePage } from "./pages/store";
import type { PageLink, PageRecord } from "./pages/types";
import type { AnyDef } from "./react/types";

/** `M`, `C`'ye uyuyorsa `M`'dir; uymuyorsa derleme hatası verir */
export type Fits<M extends C, C> = M;

/** Bir React bileşeni: eşzamanlı ya da (sunucu bileşeni) eşzamansız */
type View<P = object> = (props: P) => ReactNode | Promise<ReactNode>;

/** Panelin ve düzenleyicinin gösterdiği bir site görseli: genişlik ve yükseklik dosyanın kendisinindir */
export interface AdminImage {
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

/** Kayıt sayfasının başındaki kısa yol: "Ara", "WhatsApp'tan yaz" */
export interface QuickLink {
  label: string;
  href: string;
  /** Site dışına gider: yeni sekmede açılır */
  external?: boolean;
}

/** Panelin ana sayfasında bir koleksiyonun ayrıca sayılan kayıtları: "3 yeni" */
export interface Pending {
  /** Sayılacak kayıtların süzgeci (koleksiyonun dizinli alanları) */
  filter: Record<string, string>;
  /** Sayının yanındaki sözcük */
  word: string;
}

/** `@site/config` */
export interface SiteConfig {
  /**
   * Panelde ve düzenleyicide görünen site: adı, adresi, geniş logosu (giriş ekranı) ve kare işareti (kenar çubuğu).
   * Panel açık zeminlidir: ikisi de beyazın üstünde okunmalıdır. Logo verilmezse giriş ekranı sitenin adını yazar;
   * işaret verilmezse kenar çubuğu adın baş harfini taşıyan bir kare çizer. `lang` panelin ve düzenleyicinin dilidir
   * (`tr` varsayılan, `en`); sitenin kendi dilinden bağımsızdır. `timeZone` tarih ve saatlerin gösterildiği saat
   * dilimidir (IANA adı; varsayılan `Europe/Istanbul`)
   */
  ADMIN: {
    readonly name: string;
    readonly url: string;
    readonly logo?: AdminImage;
    readonly mark?: AdminImage;
    readonly lang?: UiLang;
    readonly timeZone?: string;
  };
  /**
   * `false`: sayfa düzenleyicisi bu sitede yoktur (yalnız panel). Paneldeki "Web sitesi" bölümü, düzenleyici ve tuval
   * bulunamaz olur; ortamdaki `SITE_BUILDER=off` ile aynı sonucu verir (./pages/enabled.ts). Düzenleyicinin rotaları
   * kurulmamış sitede (`npx @perafly/admin init --no-builder`) böyle yazılır. Verilmezse düzenleyici açıktır
   */
  BUILDER?: boolean;
  /** Sitenin kodda duran rotaları: düzenleyici bu adreslere sayfa kurdurmaz (./core/paths.ts) */
  PATH_RULES: PathRules;
  /** Kaydın sitedeki sayfası ("Sitede gör", önizleme); sayfası olmayan koleksiyonda `null` */
  publicPath: (collection: string, record: Fields | null | undefined) => string | null;
  /** Kayıt sayfasının başındaki kısa yollar; yoksa boş */
  quickLinks: (collection: string, record: Fields | null | undefined) => readonly QuickLink[];
  /** Ana sayfada ayrıca sayılan kayıtlar; yoksa `null` */
  pending: (collection: string) => Pending | null;
  /**
   * Kenar çubuğuna sitenin eklediği bölümler: "Mağaza", "Blog", "Talepler" (./core/admin.ts). Verilmezse okunabilen
   * bütün liste koleksiyonları "İçerik" bölümünde, tekil olanlar Ayarlar'da durur.
   */
  NAV?: readonly NavSection[];
  /** Koleksiyonların paneldeki sunumu: sütunlar, sekmeler, kayıt düzenleyicisinin kartları. Koleksiyon adı → sunum */
  VIEWS?: Readonly<Record<string, CollectionView>>;
}

/** `@site/data`: düz kaynaktan (`SiteSource`, sunucudan tarayıcıya gönderilir) blokların `data`'sı (`SiteData`) */
export interface SiteDataModule {
  siteData: (source: SiteSource) => SiteData;
  /** Bir addan adres parçası: "Kiralama Rehberi" → "kiralama-rehberi" (yeni sayfanın adresi) */
  slugify: (value: string) => string;
  /** Görsel Next'in görsel iyileştiricisinden geçebilir mi (sitenin kendi dosyası) */
  isOptimizable: (src: string) => boolean;
  /**
   * Sitenin sosyal medya adresleri: üst bilginin "Sosyal bağlantılar" ayarı bunları çizer, düzenleyici olup olmadıklarını
   * söyler. Nerede durduklarını site bilir (çoğunlukla ayarlar kaydında); yoksa boş liste
   */
  socialLinks: (source: SiteSource) => readonly string[];
}

/** `SiteSource`'ta paketin yazdığı alan: alt bilgiyi çizen bloklar için kaydedilmiş menü */
export interface SourceShape {
  nav?: NavView[];
}

/** `ClientSiteData`'da paketin yazdığı alanlar: kaydedilmiş menü, üst bilgi ayarları, sosyal adresler */
export interface ClientShape {
  nav?: NavView[];
  header?: HeaderSettings;
  social?: string[];
}

/** `@site/server` (dosya `import "server-only"` ile başlar) */
export interface SiteServer {
  /** Sitenin bağlı olduğu bir Perafly projesi var mı: yoksa panel ve düzenleyici kapalıdır */
  isConfigured: () => boolean;
  getContent: () => Promise<SiteData>;
  getSiteSource: () => Promise<SiteSource>;
  /** İstemci bileşenlerine giden küçük içerik (her sayfanın yüküne yazılır) */
  getClientData: () => Promise<ClientSiteData>;
  /** `pages` koleksiyonunun kayıtları: düzenleyiciyle kurulan ve değiştirilen sayfalar */
  getPageRecords: () => Promise<ContentRecord<PageRecord>[]>;
  /** `settings` kaydının düzenleyici alanları, okunduğu gibi (biçimlerini paket bilir ve doğrular) */
  getRawChrome: () => Promise<{ nav: unknown; header: unknown; footer: unknown }>;
  getRawTheme: () => Promise<unknown>;
  /** Kodda duran sayfalar (adres → sayfa) */
  BUILTIN: ReadonlyMap<string, BuiltinPage>;
  NOT_FOUND_METADATA: Metadata;
  pageMetadata: (page: SitePage, data: SiteData) => Metadata;
  /** Sayfanın yapısal verisi (JSON-LD), metin olarak */
  pageJsonLd: (page: SitePage, data: SiteData) => string;
  /** Hiç kaydedilmemiş menünün hâli; `extra` sayfa olmayan satırlar */
  codeNav: () => { links: readonly { href: string; label: string }[]; extra: readonly NavLink[] };
  /** Alt bilgiyi çizen bloklar için kaynağa eklenenler */
  footerSource: (source: SiteSource) => SiteSource;
  /** Adres alanlarının, sitenin sayfaları dışındaki önerileri */
  extraLinks: (data: SiteData) => PageLink[];
}

/** `@site/client` */
export interface SiteClient {
  /** Sitenin istemci bileşenlerinin (üst bilgi, formlar) içeriği okuduğu bağlam */
  SiteContentProvider: View<{ data: ClientSiteData; children: ReactNode }>;
  /** Düzenleyicide henüz kaydedilmemiş üst bilgi ayarlarıyla aynı bağlam */
  SiteContentOverride: View<{ header: HeaderSettings; children: ReactNode }>;
  /** Sitenin giriş animasyonlarını kapatır: tuvalde ve küçük resimlerde blok hemen görünür */
  disableMotion: () => void;
}

/** `@site/chrome` */
export interface SiteChrome {
  /** Koddaki üst bilgi */
  SiteHeader: View;
  /** Koddaki alt bilgi: alt bilginin belgesi kaydedilmemişse çizilir */
  CodeFooter: View;
  /** Yapısal verinin `<script type="application/ld+json">` ögesi */
  JsonLd: View<{ json: string }>;
  /** Sayfalar ekranındaki önizlemenin sayfa çerçevesi */
  PagePreview: View<{ blocks: readonly Block[]; data: SiteData; header: ReactNode; footer: ReactNode }>;
  /** Önizlemesi olmayan sayfanın yerine */
  NoPreview: View;
}

/** `@site/text` */
export interface SiteText {
  /** Metnin içindeki bağlantının sınıfı */
  LINK: string;
  /** Metin bloğunun paragraf biçimlerinin sınıfları */
  PARA_CLASS: Readonly<Record<ParaStyle, string>>;
  /** Metinlerde kullanılabilen değişkenler (`{telefon}`): düzenleyici listeyi gösterir */
  VARIABLES: readonly { name: string; label: string }[];
  /** Değişkenlerin bu sitedeki değerleri */
  siteVars: (data: SiteData) => Vars;
}

/** `@site/blocks` */
export interface SiteBlocks {
  BLOCK_LIST: readonly AnyDef[];
  BLOCKS: ReadonlyMap<string, AnyDef>;
}

/** `@site/templates` */
export interface SiteTemplates {
  SECTION_TEMPLATES: readonly SectionTemplate[];
  SECTION_CATEGORIES: readonly { id: SectionCategory; label: string }[];
  PAGE_TEMPLATES: readonly PageTemplate[];
  PAGE_CATEGORIES: readonly { id: PageCategory; label: string }[];
}
