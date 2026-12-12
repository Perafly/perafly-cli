/*
 * Panelin bilgi mimarisi: kenar çubuğunun bölümleri ve koleksiyonların paneldeki sunumu.
 *
 * Panelin çerçevesi her sitede aynıdır: Ana sayfa, Web sitesi (Sayfalar, Stiller, Dosyalar, SEO) ve Ayarlar. Arada duran
 * bölümleri site söyler (`@site/config` `NAV`): "Mağaza" (ürünler, siparişler, indirimler), "Blog", "Talepler"… Her bölüm
 * bir koleksiyon kümesidir ve panel hepsini aynı ekranlarla gösterir (açılış sayfası, liste, kayıt düzenleyicisi).
 * Kurumsal site de mağaza da böylece aynı paneli kullanır: fark sitenin şemasında ve buradaki tarifte durur, panelin
 * kodunda durmaz.
 *
 * Tarif yalnız neyin nerede görüneceğini söyler; neye izin verildiğini rolün izinleri belirler. Rolün okuyamadığı
 * koleksiyon tarifte geçse de görünmez; tarifte hiç geçmeyen koleksiyon kaybolmaz: liste ise "İçerik" bölümüne, tekil
 * ise Ayarlar'a düşer. `perafly data apply` ile eklenen koleksiyon bu yüzden kod değişmeden panelde görünür.
 *
 * Bu dosyada React, Next.js ve Perafly istemcisi yoktur: `npm test` burada koşar. Panelin koyduğu adlar ("İçerik",
 * kartların adları) arayüzün dilindedir: çağıran `UI_LANG`'ı geçirir (./lang.ts).
 */
import { pick, type UiLang } from "./lang";

const TEXT = {
  tr: {
    content: "İçerik",
    details: "Ayrıntılar",
    images: "Görseller",
    other: "Diğer",
    badId: (id: string) => `Bölüm kimliği geçersiz: "${id}".`,
    repeatedId: (id: string) => `Bölüm kimliği iki kez geçiyor: "${id}".`,
    repeatedCollection: (name: string) => `Koleksiyon iki bölümde geçiyor: "${name}".`,
  },
  en: {
    content: "Content",
    details: "Details",
    images: "Images",
    other: "Other",
    badId: (id: string) => `Invalid section ID: "${id}".`,
    repeatedId: (id: string) => `Section ID appears twice: "${id}".`,
    repeatedCollection: (name: string) => `Collection appears in two sections: "${name}".`,
  },
};

/** Bir bölümün ögesi: bir koleksiyon */
export interface NavItem {
  collection: string;
  /** Kenar çubuğunda ve açılış sayfasında görünen ad; verilmezse koleksiyonun etiketi */
  label?: string;
}

/** Kenar çubuğundaki grup: `site` üstte (Web sitesi'nin ardında), `audience` altta (gelen kutuları, kişiler) */
export type NavGroup = "site" | "audience";

/** Kenar çubuğunda sitenin eklediği bölüm */
export interface NavSection {
  /** Adresin parçası (`/admin/sections/<id>`): küçük harfle başlar; küçük harf, rakam ve tire */
  id: string;
  label: string;
  /** Verilmezse `site` */
  group?: NavGroup;
  /** Açılış sayfasının başındaki cümle: bölüm ne işe yarar */
  description?: string;
  items: readonly NavItem[];
}

/** Bir koleksiyonun paneldeki sunumu. Her alan isteğe bağlıdır: verilmeyen, koleksiyonun şemasından çıkar */
export interface CollectionView {
  /** Açılış sayfasındaki kartta ve listenin başında: koleksiyon ne tutar, bir cümle */
  description?: string;
  /** Liste satırının başındaki küçük görsel: görsel türünde bir alanın adı */
  image?: string;
  /** Listenin sütunları: alan adları, soldan sağa. Verilmezse şemadaki ilk kısa alanlar */
  columns?: readonly string[];
  /** Listenin üstündeki sekmeler: dizinli bir seçim alanının adı; her seçeneği bir sekmedir ("Yeni", "Arandı") */
  tabs?: string;
  /**
   * Gelen kutusu: kayıtları site oluşturur (iletişim formu, sipariş). Panelde "yeni kayıt" düğmesi çizilmez; kayıt
   * okunur, durumu ve notu değiştirilir.
   */
  inbox?: boolean;
  /** "Yeni kayıt" düğmesinin adı: "Ürün ekle" */
  createLabel?: string;
  /** Boş listenin başlığı ve metni */
  empty?: { title: string; text?: string };
  /**
   * Kayıt düzenleyicisinin bölümleri (kartlar), yukarıdan aşağı. Verilmezse alanlar türlerine göre kendiliğinden
   * gruplanır (`formGroups`). Burada adı geçmeyen alan sondaki "Diğer" bölümüne düşer: hiçbir alan kaybolmaz.
   */
  groups?: readonly { label: string; fields: readonly string[] }[];
  /** Kayıt düzenleyicisinde gösterilmeyen alanlar: başka bir yerde yazılanlar. Gönderilmedikleri için kayıt onlara dokunmaz */
  hidden?: readonly string[];
}

/* ─── Kenar çubuğunun çözülmüş hâli ─── */

/** Çözümün koleksiyon hakkında bildiği kadarı (Perafly istemcisinin `Collection`'ı buna uyar) */
export interface NavCollection {
  name: string;
  label?: string | null;
  kind: "list" | "single";
}

export interface ResolvedItem {
  collection: string;
  label: string;
  /** Tekil koleksiyon: listesi yoktur, bağlantı doğrudan tek kaydına gider */
  single: boolean;
  href: string;
}

export interface ResolvedSection {
  id: string;
  label: string;
  group: NavGroup;
  description: string;
  /** Bölümün açılış sayfası */
  href: string;
  items: ResolvedItem[];
}

export interface ResolvedNav {
  /** Görünen bölümler: tarifteki sırayla; ögesi kalmayan bölüm yoktur */
  sections: ResolvedSection[];
  /** Hiçbir bölüme konmamış tekil koleksiyonlar: Ayarlar'da durur ("Site ayarları") */
  settings: ResolvedItem[];
  /** Tarifteki hatalar, geliştirici için: geçersiz kimlik, iki kez geçen bölüm ya da koleksiyon */
  problems: string[];
}

/** Bir koleksiyonun bekleyen kayıtları: kenar çubuğundaki rozet, bildirimler ve ana sayfa aynı sayıyı gösterir */
export interface PendingCount {
  collection: string;
  /** Koleksiyonun panelde görünen adı */
  label: string;
  /** Sayılan kayıtlar; `capped` ise en az bu kadar */
  count: number;
  capped: boolean;
  /** Sayının yanındaki sözcük: "yeni" */
  word: string;
  /** Bekleyenleri gösteren liste */
  href: string;
}

/** "3 yeni", "99+ yeni" */
export const pendingText = (entry: Pick<PendingCount, "count" | "capped" | "word">): string => `${entry.count}${entry.capped ? "+" : ""} ${entry.word}`;

/** Hiçbir bölüme konmamış liste koleksiyonlarının düştüğü bölüm */
export const CONTENT_SECTION = "content";

const SECTION_ID = /^[a-z][a-z0-9-]{0,31}$/;

/** Bölümün açılış sayfasının adresi */
export const sectionHref = (id: string): string => `/admin/sections/${id}`;

/** Koleksiyonun paneldeki adresi: listesi; tekil koleksiyonda tek kaydı (`single`, Perafly istemcisinin `SINGLE`'ı) */
export const collectionHref = (name: string, single: boolean): string => `/admin/content/${name}${single ? "/single" : ""}`;

/**
 * Tarifi oturumun görebildikleriyle birleştirir.
 *
 * `collections` rolün okuyabildiği koleksiyonlardır; `hidden` panelin başka bir ekranda gösterdikleri (sayfa
 * düzenleyicisinin `pages` koleksiyonu). Kurallar:
 *
 *   - bir koleksiyon tek bir bölümde durur: ikinci geçişi atılır ve hata olarak bildirilir;
 *   - rolün okuyamadığı koleksiyon sessizce atlanır (hata değildir), ögesi kalmayan bölüm görünmez;
 *   - hiçbir bölüme konmamış liste koleksiyonları "İçerik" bölümünde toplanır (site aynı kimlikle kendi bölümünü
 *     tanımladıysa onun sonuna eklenir); tekil olanlar `settings`'e gider.
 *
 * `lang`: panelin koyduğu bölüm adının ("İçerik") ve hataların dili.
 */
export const resolveNav = (sections: readonly NavSection[], collections: readonly NavCollection[], hidden: readonly string[] = [], lang: UiLang = "tr"): ResolvedNav => {
  const T = pick(TEXT, lang);
  const readable = new Map(collections.filter((collection) => !hidden.includes(collection.name)).map((collection) => [collection.name, collection]));
  const item = (collection: NavCollection, label?: string): ResolvedItem => {
    const single = collection.kind === "single";
    return { collection: collection.name, label: label?.trim() || collection.label?.trim() || collection.name, single, href: collectionHref(collection.name, single) };
  };
  const problems: string[] = [];
  const resolved: ResolvedSection[] = [];
  const ids = new Set<string>();
  const placed = new Set<string>();
  for (const section of sections) {
    if (!SECTION_ID.test(section.id)) {
      problems.push(T.badId(section.id));
      continue;
    }
    if (ids.has(section.id)) {
      problems.push(T.repeatedId(section.id));
      continue;
    }
    ids.add(section.id);
    const items: ResolvedItem[] = [];
    for (const entry of section.items) {
      if (placed.has(entry.collection)) {
        problems.push(T.repeatedCollection(entry.collection));
        continue;
      }
      placed.add(entry.collection);
      const collection = readable.get(entry.collection);
      if (collection) items.push(item(collection, entry.label));
    }
    resolved.push({ id: section.id, label: section.label.trim() || section.id, group: section.group ?? "site", description: section.description?.trim() ?? "", href: sectionHref(section.id), items });
  }
  const rest = [...readable.values()].filter((collection) => !placed.has(collection.name));
  const lists = rest.filter((collection) => collection.kind === "list");
  if (lists.length) {
    let content = resolved.find((section) => section.id === CONTENT_SECTION);
    if (!content) {
      content = { id: CONTENT_SECTION, label: T.content, group: "site", description: "", href: sectionHref(CONTENT_SECTION), items: [] };
      resolved.push(content);
    }
    content.items.push(...lists.map((collection) => item(collection)));
  }
  return {
    sections: resolved.filter((section) => section.items.length > 0),
    settings: rest.filter((collection) => collection.kind === "single").map((collection) => item(collection)),
    problems,
  };
};

/** Koleksiyonun durduğu bölüm: kenar çubuğu, bir kayıt açıkken hangi bölümün etkin olduğunu buradan bilir */
export const sectionOf = (nav: Pick<ResolvedNav, "sections">, collection: string): ResolvedSection | null =>
  nav.sections.find((section) => section.items.some((entry) => entry.collection === collection)) ?? null;

/* ─── Kayıt düzenleyicisinin bölümleri ─── */

/** Gruplamanın alan hakkında bildiği kadarı (Perafly istemcisinin `Field`'ı buna uyar) */
export interface GroupField {
  name: string;
  type: string;
  label?: string | null;
}

export interface FormGroup {
  /** Bölümün başlığı ve sayfadaki çapası (`#g-0`, `#g-1`…) için sırası çağıranındır */
  label: string;
  fields: string[];
}

/** Tek satırlık girdiyle düzenlenen türler: hepsi "Ayrıntılar" kartında toplanır */
const INLINE: readonly string[] = ["text", "number", "boolean", "date", "select", "relation", "link"];

/**
 * Kayıt düzenleyicisinin kartları. Site tarif verdiyse (`view.groups`) odur; adı geçmeyen alanlar sonda "Diğer"
 * kartına düşer, şemada olmayan ad atılır. Tarif yoksa alanlar türlerine göre gruplanır: tek satırlık alanlar
 * "Ayrıntılar"da, görseller "Görseller"de; zengin metin, liste ve panelin düzenlemediği büyük alanların her biri kendi
 * kartında (adı alanın etiketidir), şemadaki sırayla. Boş kart çıkmaz. Panelin koyduğu adlar `lang` dilindedir.
 */
export const formGroups = (fields: readonly GroupField[], view?: Pick<CollectionView, "groups">, lang: UiLang = "tr"): FormGroup[] => {
  const T = pick(TEXT, lang);
  const known = new Set(fields.map((field) => field.name));
  if (view?.groups?.length) {
    const used = new Set<string>();
    const groups: FormGroup[] = [];
    for (const group of view.groups) {
      const names = group.fields.filter((name) => known.has(name) && !used.has(name));
      names.forEach((name) => used.add(name));
      if (names.length) groups.push({ label: group.label, fields: names });
    }
    const rest = fields.filter((field) => !used.has(field.name)).map((field) => field.name);
    if (rest.length) groups.push({ label: T.other, fields: rest });
    return groups;
  }
  const details: FormGroup = { label: T.details, fields: [] };
  const images: FormGroup = { label: T.images, fields: [] };
  // Kartların sırası, ilk alanlarının şemadaki sırasıdır
  const groups: FormGroup[] = [];
  const open = (group: FormGroup): FormGroup => {
    if (!groups.includes(group)) groups.push(group);
    return group;
  };
  for (const field of fields) {
    if (INLINE.includes(field.type)) open(details).fields.push(field.name);
    else if (field.type === "image") open(images).fields.push(field.name);
    else groups.push({ label: field.label?.trim() || field.name, fields: [field.name] });
  }
  return groups;
};
