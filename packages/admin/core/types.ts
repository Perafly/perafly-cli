/*
 * Sayfa düzenleyicisinin veri modeli.
 *
 * Bir sayfa bir belgedir (`PageDoc`): üst üste dizilmiş bloklar. Bir bloğun türü (`type`), ayarları (`props`) ve
 * varsa yuvaları (`slots`) vardır; yuva, içine başka blokların bırakıldığı adlı bir bölgedir. Belge bu yüzden bir
 * ağaçtır: "iki sütun" bloğunun `left` yuvasında bir başlık ve bir düğme durabilir.
 *
 * Belge düz JSON'dur ve Perafly'da `pages` koleksiyonunun `doc` alanında saklanır. Hangi blokların var olduğunu,
 * hangi ayarları taşıdığını ve nasıl çizildiğini belge bilmez: onu blok kataloğu söyler (builder/blocks). Kodda
 * artık olmayan bir türün bloğu çizilmez.
 *
 * Bir blok, türünden bağımsız üç şey daha taşıyabilir: serbest ızgaradaki yeri (`box`, ./box.ts), görünümü (`look`,
 * ./look.ts) ve animasyonları (`motion`, ./motion.ts). Üçü de isteğe bağlıdır; hiçbiri olmayan blok, yalnız türünün
 * bileşeniyle çizilir.
 *
 * Bu klasörde (builder/core) React da Next.js de yoktur: sunucuda, tarayıcıda ve testte aynı çalışır.
 */
import type { BlockBox } from "./box";
import type { BlockLook } from "./look";
import type { MotionTrigger } from "./motion";

/** Bir bloğun ayarları: alan adı → değer. Değerlerin biçimini bloğun alan tanımları belirler (`Field`) */
export type Props = Record<string, unknown>;

export interface Block {
  /** Belgede benzersiz; düzenleyici üretir (./ids.ts) */
  id: string;
  /** Katalogdaki türün adı: `hero`, `columns`, `heading` */
  type: string;
  props: Props;
  /** Yuva adı → o yuvadaki bloklar. Yuvası olmayan blokta yoktur */
  slots?: Record<string, Block[]>;
  /** Serbest ızgaradaki yeri: yalnız ızgara olan bir yuvanın (`SlotDef.grid`) içindeki blokta */
  box?: BlockBox;
  /** Görünüm: zemin, çerçeve, saydamlık, dönüşüm; bölümde renk teması ve arka plan görseli */
  look?: BlockLook;
  /** Animasyonlar: her tetikleyici türünden en çok bir tane */
  motion?: MotionTrigger[];
}

export interface PageDoc {
  /** Belge biçiminin sürümü */
  v: 1;
  blocks: Block[];
}

export const EMPTY_DOC: PageDoc = { v: 1, blocks: [] };

/**
 * Bir bloğun tarifi: kimliği yoktur, eksik ayarı olabilir. Hazır içerik (bölüm şablonu, sayfa şablonu, bloğun
 * başlangıç içeriği) böyle yazılır; sayfaya konurken kimlik alır ve kataloğa göre kurulur (./normalize.ts
 * `seedBlock`). `slots` verilmezse türün kendi başlangıç içeriği kullanılır: türün geçişi (`BlockMeta.upgrade`)
 * varsa tarifin ayarlarından kurulan yuvalar, yoksa `BlockMeta.starter`.
 */
export interface BlockSeed {
  type: string;
  props?: Props;
  slots?: Readonly<Record<string, readonly BlockSeed[]>>;
  /** Serbest ızgaradaki yeri; verilmezse sırayla ilk boş yere konur */
  box?: BlockBox;
  look?: BlockLook;
  motion?: readonly MotionTrigger[];
}

/* ─── Alan tanımları ───
 * Bir bloğun ayarlarını hem düzenleyicinin sağ paneli (hangi girdi çizilecek) hem de doğrulama (saklanan değer bu
 * biçimde mi) buradan öğrenir.
 */

interface FieldBase {
  /** `props` içindeki anahtar */
  name: string;
  /** Panelde görünen ad */
  label: string;
  help?: string;
  /** Panelde alanın altında toplandığı başlık ("Izgara", "Bölüm"). Aynı başlığı taşıyan ardışık alanlar bir gruptur */
  group?: string;
  /**
   * Alan içerik değil görünümdür (boşluk, genişlik, hizalama, boyut): panelin "Tasarım" sekmesinde gösterilir.
   * Verilmeyen alan "İçerik" sekmesindedir.
   */
  design?: boolean;
  /**
   * Alanı panelin genel alan listesi çizmez: bloğun kendi tasarım bileşeni çizer (`BlockMeta.designPanel`). Değeri
   * yine bu tanıma göre doğrulanır.
   */
  custom?: boolean;
}

/**
 * Metin. `multiline` satır sonlarını korur. `markup` açıkken metin satır içi biçim taşıyabilir: `*vurgu*`,
 * `**kalın**`, `[bağlantı](/adres)` ve `{firma}` gibi değişkenler (./markup.ts). `paras` açıkken
 * paragrafların da biçimi vardır: başlık, paragraf boyu, alıntı, liste (./paras.ts); `multiline` ve
 * `markup` ile birlikte verilir.
 */
export interface TextField extends FieldBase {
  type: "text";
  /** En çok karakter; verilmezse tek satırda 300, çok satırda 2000 */
  max?: number;
  multiline?: boolean;
  markup?: boolean;
  paras?: boolean;
  placeholder?: string;
}

/** Bağlantı adresi: sitede yol (`/teklif-al`), parça (`#form`) ya da `https:`, `http:`, `mailto:`, `tel:` */
export interface UrlField extends FieldBase {
  type: "url";
  placeholder?: string;
}

export interface NumberField extends FieldBase {
  type: "number";
  min?: number;
  max?: number;
  step?: number;
}

export interface BooleanField extends FieldBase {
  type: "boolean";
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectField extends FieldBase {
  type: "select";
  options: readonly SelectOption[];
}

/** Renk: onaltılık (`#rrggbb`, `#rrggbbaa`) ya da palet sırası (`@1` … `@5`; ./look.ts `isColor`). Boş: renk yok */
export interface ColorField extends FieldBase {
  type: "color";
}

/** Görsel: `{ src, alt }`. `src` sitede yol (`/images/…`, `/_files/…`) ya da `https://` adresidir */
export interface ImageField extends FieldBase {
  type: "image";
}

export interface ImageValue {
  src: string;
  alt: string;
}

/** Listede öge başına bir satır: alt alanları tek değerlidir (liste içinde liste yoktur) */
export interface ListField extends FieldBase {
  type: "list";
  /** En çok öge; verilmezse 24 */
  max?: number;
  fields: readonly ScalarField[];
  /** Satırın başlığı olarak gösterilecek alt alan (panelde kapalı satırın adı); verilmezse ilk metin alanı */
  title?: string;
  /** Tek ögenin adı: "Adım", "Kart" ("Adım ekle" düğmesi için) */
  itemLabel?: string;
}

export type ScalarField = TextField | UrlField | NumberField | BooleanField | SelectField | ColorField | ImageField;
export type Field = ScalarField | ListField;

/** Liste alanının değeri: alt alan adı → değer */
export type ListItem = Record<string, unknown>;

/* ─── Blok türleri ─── */

/** Bloğun içine blok bırakılabilen adlı bölgesi */
export interface SlotDef {
  name: string;
  /** Düzenleyicide görünen ad: "Sol sütun" */
  label: string;
  /** Kabul edilen türler; verilmezse kökte durmayan (bölüm olmayan) her blok */
  accepts?: readonly string[];
  /** En çok blok; verilmezse 24 */
  max?: number;
  /**
   * Yuva serbest bir ızgaradır: içindeki her blok bir kutuda durur (`Block.box`), sürüklenip boyutlandırılır. Yuvayı
   * çizen öge `pfg` sınıfını taşır (../react/frame.css).
   */
  grid?: boolean;
}

/** Bloğun serbest ızgaraya ilk konduğundaki boyutu ve kutusuyla ilişkisi */
export interface Sizing {
  /** Masaüstü ızgarasında sütun ve satır sayısı */
  w: number;
  h: number;
  /**
   * Blok kutusunu doldurur (görsel, şekil, harita): kutu büyüdükçe blok büyür, telefonda en-boy oranı korunur.
   * Verilmezse bloğun boyu içeriği kadardır (metin, düğme): kutu en az boyu söyler, içerik uzarsa satır uzar.
   */
  fill?: boolean;
}

/** Bölümün hazır yerleşimi: aynı içeriğin başka bir dizilişi ("Yerleşimler" paneli) */
export interface LayoutVariant {
  name: string;
  label: string;
  /** Bu yerleşimi veren ayarlar: bloğun ayarlarının üzerine yazılır */
  props: Props;
}

/**
 * Bir bloğun eski biçiminden bugünkü biçimine geçişi (`BlockMeta.upgrade`): bugünkü ayarları ve yuvalarına konacak
 * bloklar.
 */
export interface Upgrade {
  /** Bugünkü ayarlar. Yuvaya taşınan eski ayarlar burada kalsa da zararı yok: alan tanımında olmayan ayar taşınmaz */
  props: Props;
  /** Yuva adı → yuvaya konacak bloklar (tarifleri). Verilmeyen yuva boş kalır */
  slots: Readonly<Record<string, readonly BlockSeed[]>>;
}

/** "Blok ekle" menüsündeki grup */
export type BlockCategory = "essential" | "display" | "layout" | "data";

/** "Bölüm ekle" penceresindeki kategori */
export type SectionCategory = "intro" | "about" | "services" | "contact" | "trust" | "media" | "blank";

/** "Bölüm ekle" penceresindeki hazır bölüm */
export interface SectionTemplate {
  /** Şablonlar arasında benzersiz ad: `intro-split` */
  id: string;
  label: string;
  category: SectionCategory;
  block: BlockSeed;
}

/** "Sayfa ekle" penceresindeki kategori */
export type PageCategory = "general" | "about" | "services" | "contact" | "campaign" | "legal";

/** "Sayfa ekle" penceresindeki hazır sayfa: alt alta bölümler */
export interface PageTemplate {
  id: string;
  label: string;
  category: PageCategory;
  /** Pencerede adın altında: bu sayfa ne için, bir cümle */
  description?: string;
  sections: readonly BlockSeed[];
}

/** Ekle panelindeki grup */
export type BlockGroup = "section" | "layout" | "element" | "data";

/**
 * Bir blok türünün veriyle ilgili yarısı: adı, alanları, yuvaları. Nasıl çizildiği (React bileşeni) bu türü
 * genişleten tanımdadır (../react/types.ts `BlockDef`).
 */
export interface BlockMeta<P extends object = Props> {
  type: string;
  /** Düzenleyicide görünen ad: "Çağrı bandı" */
  label: string;
  group: BlockGroup;
  /** Ekle panelinde adın altında: ne işe yarar, bir cümle */
  description?: string;
  /**
   * Bölüm: sayfanın kökünde durur, bir yuvaya bırakılamaz. Bölüm olmayan blok (öge) yalnız bir yuvanın içinde
   * durur.
   */
  root?: boolean;
  fields: readonly Field[];
  /** Yeni eklenen bloğun ayarları. Belgede eksik olan ayar da buradan tamamlanır */
  defaults: P;
  slots?: readonly SlotDef[];
  /** Yeni eklenen bloğun yuvalarına konacak başlangıç blokları: boş bir "Bölüm" yerine içinde başlığı olan bir bölüm */
  starter?: Readonly<Record<string, readonly BlockSeed[]>>;
  /**
   * Eski biçimden geçiş. Türün metinleri (başlık, giriş, düğme) eskiden ayarlarındaydı, bugün yuvalarındaki bloklardır
   * (Başlık, Metin, Düğme): kişi onları tuvalde ayrı ayrı seçer, taşır, siler, biçimlendirir.
   *
   * Belgede yuvası hiç olmayan blok (`slots` anahtarı yok: eski biçimde kaydedilmiş sayfa, kaydedilmiş bölüm ya da
   * alt bilgi; koddaki bir belgeye yalnız `props` ile yazılmış blok) okunurken bu işlevden geçer: eski ayarlardan
   * (`props`, varsayılanlarla tamamlanmamış hâliyle) bugünkü ayarlar ve yuvaların blokları kurulur. Yuvası olan blok
   * (boş olsa da) geçmez: kişinin boşalttığı yuva boş kalır. Tarifte `slots` yoksa yeni blok da buradan kurulur:
   * `upgrade({})` türün başlangıç içeriğidir, bu türde `starter` kullanılmaz.
   *
   * Saf ve belirlenimci olmalıdır (aynı girdi, aynı çıktı): sunucu ve tarayıcı aynı belgeyi ayrı ayrı okur. Kurulan
   * blokların kimlikleri bloğun kimliğinden türetilir (`<kimlik>-0`, `<kimlik>-1`…).
   */
  upgrade?: (props: Props) => Upgrade;
  /**
   * Katmanlar listesinde türün adının yanında gösterilecek metnin alanı: "Başlık · Neden biz?". Bir alan yoludur
   * (./path.ts): düz alan adı (`text`) ya da listenin bir ögesi (`items.0.text`).
   */
  summary?: string;
  /**
   * Bloğun asıl metninin alanı: blok onsuz bir şey göstermez (başlığın metni, düğmenin yazısı). Tuvalde boşken de
   * yer tutar ki içine yazılabilsin. Öteki boş metinler tuvalde de sitedeki gibi görünmez; onlar panelden doldurulur.
   */
  main?: string;
  /**
   * Sağ panelde ayarların üstünde gösterilen açıklama: bloğun içeriği başka yerden geliyorsa nereden geldiğini
   * söyler ("Sayaçlar Site ayarları'ndan düzenlenir").
   */
  note?: string;
  /** Serbest ızgaradaki ilk boyutu; verilmezse 8 × 2, içeriği kadar */
  sizing?: Sizing;
  /** "Blok ekle" menüsündeki grubu; verilmezse `group`'tan çıkarılır (öge: temel, düzen: düzen, veri: veri) */
  category?: BlockCategory;
  /** Tuvaldeki metin araç çubuğunda da gösterilen seçim alanlarının adları: düzey, boyut, hizalama */
  quick?: readonly string[];
  /** Bölümün hazır yerleşimleri ("Yerleşimler" paneli) */
  layouts?: readonly LayoutVariant[];
  /**
   * Blok panelinin "Tasarım" sekmesinin başında türün kendi tasarım bileşeni durur (düzenleyicide adıyla bulunur:
   * ../editor/shell/BlockPanel.tsx). O bileşenin çizdiği alanlar `custom: true` taşır.
   */
  designPanel?: "image";
  /**
   * Blok yalnız sitenin ortak bir parçasının belgesinde durur: `footer` alt bilginin belgesi (../pages/footer.ts).
   * Sayfanın belgesine konamaz, "Bölüm ekle" penceresinde sayfa düzenlenirken görünmez.
   */
  part?: "footer";
}

/** Bloğun serbest ızgaradaki ilk boyutu */
export const DEFAULT_SIZING: Sizing = { w: 8, h: 2 };

/** Ayar tipi bilinmeyen bir tür: katalog her türü kendi ayar tipiyle taşır */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyMeta = BlockMeta<any>;

/** Tür adı → tanım */
export type Catalog = ReadonlyMap<string, AnyMeta>;

/* ─── Sınırlar ─── */

export const LIMITS = {
  /** Bir belgedeki blok sayısı */
  blocks: 300,
  /** Yuvaların iç içe derinliği: kökteki blok 1 */
  depth: 6,
  /** Kökteki blok (bölüm) sayısı */
  root: 40,
  /** Bir yuvadaki blok sayısı; yuva tanımı daha küçüğünü verebilir */
  zone: 24,
  /** Bir listedeki öge sayısı; alan tanımı daha küçüğünü verebilir */
  list: 24,
  /** Tek satırlık metin */
  line: 300,
  /** Çok satırlı metin */
  text: 2000,
  /** Adres */
  url: 2000,
  /** Belgenin JSON olarak boyutu: Perafly'da bir `json` alanının sınırı */
  bytes: 32 * 1024,
} as const;
