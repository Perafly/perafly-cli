/*
 * Belgenin doğrulanması.
 *
 * Belge güvenilmeyen veridir: tarayıcıdan gelir, API'den elle yazılmış olabilir, kodda artık olmayan bir bloğu
 * taşıyabilir. Burada kataloğa göre temizlenir:
 *
 *   - tanınmayan türün bloğu, yanlış yere konmuş blok ve sınırı aşan blok atılır;
 *   - her ayar alan tanımının istediği biçime getirilir (metin metin, sayı sayı, adres güvenli adres);
 *   - eksik ayar bloğun varsayılanından tamamlanır; alan tanımında olmayan ayar taşınmaz;
 *   - yuvası hiç olmayan bloğun türü eski biçimden geçiş tanımlıyorsa (`BlockMeta.upgrade`) yuvaları eski
 *     ayarlarından kurulur;
 *   - serbest ızgaradaki her blok bir kutu alır (kutusu yoksa boş bir yere konur), ızgara dışındaki bloğun kutusu
 *     atılır; görünüm ve animasyon ayarları sınırlarına çekilir.
 *
 * Üç yerde çalışır: sayfa çizilmeden önce (yayındaki site), düzenleyici açılırken ve kaydetmeden önce sunucuda.
 * Çıktısı her zaman çizilebilir bir belgedir; hata fırlatmaz.
 */
import { GRID, clampRect, firstFit, lastRow, mobileRects, normalizeBox, type BlockBox, type GridMode, type Rect } from "./box";
import { ID } from "./ids";
import { isColor, normalizeLook } from "./look";
import { normalizeMotion } from "./motion";
import { ROOT, find, height, zone, type Place } from "./tree";
import { DEFAULT_SIZING, LIMITS, type AnyMeta, type Block, type BlockSeed, type Catalog, type Field, type ImageValue, type ListItem, type PageDoc, type Props, type ScalarField, type Sizing, type Upgrade } from "./types";
import { safeHref, safeSrc } from "./url";

/* ─── Değerler ─── */

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Satır sonu ve sekme dışındaki denetim karakterleri */
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

/** Metin, yazıldığı gibi: baştaki ve sondaki boşluk korunur (kişi yazarken sözcük arası boşluk kaybolmasın) */
const textValue = (value: unknown, max: number, multiline: boolean): string => {
  if (typeof value !== "string") return typeof value === "number" && Number.isFinite(value) ? String(value) : "";
  const clean = value.replace(/\r\n?/g, "\n").replace(CONTROL, "").replace(/\t/g, " ");
  return (multiline ? clean : clean.replace(/\n+/g, " ")).slice(0, max);
};

const numberValue = (value: unknown, min: number | undefined, max: number | undefined, fallback: number): number => {
  const number = typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.min(max ?? Infinity, Math.max(min ?? -Infinity, number));
};

const imageValue = (value: unknown): ImageValue => {
  const image = isObject(value) ? value : {};
  return { src: safeSrc(image.src), alt: textValue(image.alt, LIMITS.line, false) };
};

/** Alanın boş değeri: kişinin temizlediği ya da hiç doldurmadığı ayar */
export const emptyValue = (field: Field): unknown => {
  switch (field.type) {
    case "text":
    case "url":
      return "";
    case "number":
      return numberValue(0, field.min, field.max, 0);
    case "boolean":
      return false;
    case "select":
      return field.options[0]?.value ?? "";
    case "color":
      return "";
    case "image":
      return { src: "", alt: "" } satisfies ImageValue;
    case "list":
      return [];
  }
};

const scalarValue = (field: ScalarField, value: unknown): unknown => {
  switch (field.type) {
    case "text":
      return textValue(value, field.max ?? (field.multiline ? LIMITS.text : LIMITS.line), field.multiline === true);
    case "url":
      return safeHref(value);
    case "number":
      return numberValue(value, field.min, field.max, emptyValue(field) as number);
    case "boolean":
      return value === true;
    case "select":
      return field.options.some((option) => option.value === value) ? value : emptyValue(field);
    case "color":
      return isColor(value) ? value.toLowerCase() : "";
    case "image":
      return imageValue(value);
  }
};

/** Bir alanın değeri, tanımının istediği biçimde. Hiç yazılmamış (`undefined`) değer `fallback`'ten gelir */
export const fieldValue = (field: Field, value: unknown, fallback?: unknown): unknown => {
  const given = value === undefined ? fallback : value;
  if (field.type !== "list") return given === undefined ? emptyValue(field) : scalarValue(field, given);
  const items = Array.isArray(given) ? given : [];
  return items.slice(0, field.max ?? LIMITS.list).map((entry): ListItem => {
    const item = isObject(entry) ? entry : {};
    return Object.fromEntries(field.fields.map((sub) => [sub.name, item[sub.name] === undefined ? emptyValue(sub) : scalarValue(sub, item[sub.name])]));
  });
};

/** Bir bloğun ayarları: her alan için bir değer, başka hiçbir anahtar */
export const normalizeProps = (meta: AnyMeta, raw: unknown): Props => {
  const given = isObject(raw) ? raw : {};
  const defaults = meta.defaults as Props;
  return Object.fromEntries(meta.fields.map((field) => [field.name, fieldValue(field, given[field.name], defaults[field.name])]));
};

const cache = new WeakMap<object, { meta: object; props: Props }>();

/**
 * Çizim için ayarlar: `normalizeProps`, aynı `props` nesnesi için bir kez hesaplanır. Düzenleyicide belge, kişinin
 * yazdığını olduğu gibi tutar (yarım yazılmış bir adres silinmesin diye); bileşenlere her zaman bu temiz hâli gider.
 */
export const renderProps = (meta: AnyMeta, props: Props): Props => {
  const hit = cache.get(props);
  if (hit && hit.meta === meta) return hit.props;
  const clean = normalizeProps(meta, props);
  cache.set(props, { meta, props: clean });
  return clean;
};

/* ─── Yerleşim kuralları ─── */

/** `type` türünde bir blok, `parent`'ın `slot` yuvasında (ebeveyn yoksa kökte) durabilir mi */
export const fits = (catalog: Catalog, parent: AnyMeta | null, slot: string, type: string): boolean => {
  const meta = catalog.get(type);
  if (!meta) return false;
  if (!parent) return meta.root === true;
  const definition = parent.slots?.find((entry) => entry.name === slot);
  if (!definition) return false;
  return definition.accepts ? definition.accepts.includes(type) : meta.root !== true;
};

/** Bir yuvanın alabileceği en çok blok */
export const capacity = (parent: AnyMeta | null, slot: string): number => {
  if (!parent) return LIMITS.root;
  return parent.slots?.find((entry) => entry.name === slot)?.max ?? LIMITS.zone;
};

/**
 * `block` belgede `place`'e konabilir mi (eklenirken ya da taşınırken): yuva türü kabul ediyor mu, dolu mu,
 * derinlik sınırı aşılıyor mu. `moving` taşınan bloğun kimliğidir: kendi yuvasında yer değiştiren blok yuvayı
 * doldurmuş sayılmaz ve blok kendi içine bırakılamaz. Sitenin ortak bir parçasının bölümü (`BlockMeta.part`: koddaki
 * alt bilgi) belgede bir kez durur: ikinci bir kopyası eklenemez, çoğaltılamaz.
 */
export const canPlace = (doc: PageDoc, catalog: Catalog, block: Block, place: Place, moving?: string): boolean => {
  if (catalog.get(block.type)?.part && doc.blocks.some((entry) => entry.type === block.type && entry.id !== moving)) return false;
  let parent: AnyMeta | null = null;
  let depth = 1;
  if (place.parent !== ROOT) {
    const found = find(doc, place.parent);
    if (!found) return false;
    if (moving && find({ v: 1, blocks: [block] }, place.parent)) return false;
    parent = catalog.get(found.block.type) ?? null;
    if (!parent) return false;
    depth = found.depth + 1;
  }
  if (!fits(catalog, parent, place.slot, block.type)) return false;
  if (depth + height(block) - 1 > LIMITS.depth) return false;
  const siblings = zone(doc, place.parent, place.slot);
  const present = moving !== undefined && siblings.some((entry) => entry.id === moving);
  return siblings.length - (present ? 1 : 0) < capacity(parent, place.slot);
};

/* ─── Serbest ızgara ─── */

/** `parent`'ın `slot` yuvası serbest ızgara mı (`SlotDef.grid`) */
export const isGrid = (parent: AnyMeta | null, slot: string): boolean => parent?.slots?.find((entry) => entry.name === slot)?.grid === true;

/** Belgede `place`'in gösterdiği yuva serbest ızgara mı */
export const isGridPlace = (doc: PageDoc, catalog: Catalog, place: Pick<Place, "parent" | "slot">): boolean => {
  if (place.parent === ROOT) return false;
  const parent = find(doc, place.parent);
  return parent ? isGrid(catalog.get(parent.block.type) ?? null, place.slot) : false;
};

/** Türün serbest ızgaradaki ilk boyutu */
export const sizingOf = (catalog: Catalog, type: string): Sizing => catalog.get(type)?.sizing ?? DEFAULT_SIZING;

/** Bir ızgaradaki blokların telefondaki yerleri, `blocks` ile aynı sırada (elle verilmiş ya da türetilmiş; ./box.ts) */
export const mobileLayout = (catalog: Catalog, blocks: readonly Block[]): Rect[] =>
  mobileRects(blocks.map((block) => ({ box: block.box, fill: sizingOf(catalog, block.type).fill === true, hidden: block.look?.hidden === true })));

/**
 * Izgaranın telefon yerleşimini elle düzenlemeye hazırlar: yeri türetilen her bloğa o anki yerini yazar. Dönen kutular
 * `boxes` eylemiyle, elle taşınan bloğun yeni kutusuyla birlikte tek adımda verilir; böylece türetilen bloklar, elle
 * yerleştirilenin üstüne akmaz. Hepsinin yeri zaten elle verilmişse boş döner.
 */
export const pinMobile = (catalog: Catalog, blocks: readonly Block[]): Record<string, BlockBox> => {
  const rects = mobileLayout(catalog, blocks);
  const out: Record<string, BlockBox> = {};
  blocks.forEach((block, index) => {
    if (block.box && !block.box.m) out[block.id] = { ...block.box, m: rects[index] };
  });
  return out;
};

/**
 * Bloğu `place`'e konmaya hazırlar (eklenirken ya da başka bir yuvaya taşınırken):
 *
 *   - yuva serbest ızgaraysa bloğa bir kutu verir: `at` verilmişse orası (bırakıldığı yer), değilse bloğun kendi
 *     kutusu, o da yoksa türünün boyutunda ilk boş yer. Izgaranın telefon yerleşimi elle düzenlenmişse blok orada
 *     en alta konur;
 *   - yuva ızgara değilse bloğun kutusunu atar.
 *
 * `mode`, `at`'in hangi yerleşimin hücresi olduğudur: telefon görünümünde bırakılan blok telefondaki yerini `at`'ten,
 * masaüstündeki yerini ilk boş yerden alır.
 *
 * Belgeyi değiştirmez; konacak bloğu döner.
 */
export const fitBlock = (doc: PageDoc, catalog: Catalog, block: Block, place: Pick<Place, "parent" | "slot">, at?: Rect, mode: GridMode = "d"): Block => {
  if (!isGridPlace(doc, catalog, place)) {
    if (!block.box) return block;
    const bare = { ...block };
    delete bare.box;
    return bare;
  }
  const siblings = zone(doc, place.parent, place.slot).filter((entry) => entry.id !== block.id);
  const size = sizingOf(catalog, block.type);
  const d = at && mode === "d" ? clampRect(at, GRID.cols) : (block.box?.d ?? firstFit(siblings.flatMap((entry) => (entry.box ? [entry.box.d] : [])), size.w, size.h, GRID.cols));
  const box: BlockBox = { d };
  if (at && mode === "m") box.m = clampRect(at, GRID.mobileCols);
  else if (siblings.some((entry) => entry.box?.m)) {
    const h = size.fill ? Math.max(1, Math.round((d.h * GRID.mobileCols) / d.w)) : 1;
    box.m = clampRect({ x: 1, y: lastRow(mobileLayout(catalog, siblings)) + 1, w: GRID.mobileCols, h }, GRID.mobileCols);
  }
  return { ...block, box };
};

/* ─── Yeni blok ─── */

/**
 * Bir bloğun yuvalarını tariflerden kurar: her yuvaya tarifleri sırayla koyar; yuvanın kabul etmediği ve sığmayan
 * blok atılır. Serbest ızgarada kutusu verilmemiş blok, türünün boyutunda, sırayla ilk boş yere yerleşir.
 */
const seedSlots = (catalog: Catalog, meta: AnyMeta, given: Readonly<Record<string, readonly BlockSeed[]>>, id: () => string): Record<string, Block[]> =>
  Object.fromEntries(
    (meta.slots ?? []).map((slot) => {
      const taken: Rect[] = [];
      const children: Block[] = [];
      for (const child of given[slot.name] ?? []) {
        if (children.length >= capacity(meta, slot.name) || !fits(catalog, meta, slot.name, child.type)) continue;
        const made = seedBlock(catalog, child, id);
        if (!made) continue;
        if (slot.grid) {
          const size = sizingOf(catalog, child.type);
          made.box = normalizeBox(child.box) ?? { d: firstFit(taken, size.w, size.h, GRID.cols) };
          taken.push(made.box.d);
        }
        children.push(made);
      }
      return [slot.name, children];
    }),
  );

/** Türün geçişi (`BlockMeta.upgrade`), yuvası olmayan bir blok için; geçişi olmayan türde `null` */
const upgradeOf = (meta: AnyMeta, props: unknown): Upgrade | null =>
  meta.upgrade && meta.slots?.length ? meta.upgrade(isObject(props) ? { ...props } : {}) : null;

/**
 * Tariften blok kurar: kimlik verir, ayarları türün varsayılanlarıyla tamamlar, yuvaları tarifteki bloklarla doldurur.
 * Tarifte yuva yoksa türün başlangıç içeriği kullanılır: türün geçişi varsa (`BlockMeta.upgrade`) tarifin ayarlarından
 * kurulan yuvalar, yoksa `BlockMeta.starter`. Katalogda olmayan tür `null` döner.
 */
export const seedBlock = (catalog: Catalog, seed: BlockSeed, id: () => string): Block | null => {
  const meta = catalog.get(seed.type);
  if (!meta) return null;
  const upgrade = seed.slots ? null : upgradeOf(meta, seed.props);
  const block: Block = { id: id(), type: seed.type, props: normalizeProps(meta, { ...structuredClone(meta.defaults as Props), ...(upgrade ? upgrade.props : seed.props) }) };
  if (meta.slots?.length) block.slots = seedSlots(catalog, meta, seed.slots ?? upgrade?.slots ?? meta.starter ?? {}, id);
  // Bölüm ayarlarını bölüm, öge ayarlarını öge taşır: hangisi olduğunu tür söyler
  const look = normalizeLook(seed.look, meta.root === true);
  if (look) block.look = look;
  const motion = normalizeMotion(seed.motion);
  if (motion) block.motion = motion;
  return block;
};

/** Katalogdaki türden, varsayılan ayarlarıyla ve (tanımında varsa) başlangıç içeriğiyle yeni bir blok */
export const createBlock = (catalog: Catalog, type: string, id: () => string, props?: Props): Block | null => seedBlock(catalog, props ? { type, props } : { type }, id);

/* ─── Belge ─── */

export interface Normalized {
  doc: PageDoc;
  /** Atılan blok sayısı: tanınmayan tür, yanlış yer, sınır aşımı. İçindeki bloklar da sayılır */
  dropped: number;
}

const size = (raw: unknown): number => {
  if (!isObject(raw)) return 1;
  const slots = isObject(raw.slots) ? Object.values(raw.slots) : [];
  return 1 + slots.reduce<number>((total, children) => total + (Array.isArray(children) ? children.reduce<number>((sum, child) => sum + size(child), 0) : 0), 0);
};

export const normalizeDoc = (raw: unknown, catalog: Catalog): Normalized => {
  const seen = new Set<string>();
  let kept = 0;
  let dropped = 0;

  /**
   * Geçerli ve belgede ilk kez görülen kimlik kalır; öteki, belgedeki sırasından türetilen bir kimlik alır. Aynı
   * belge her seferinde aynı kimlikleri verir: sunucuda ve tarayıcıda ayrı ayrı çalışıp aynı sonuca varır.
   */
  const identify = (value: unknown): string => {
    let id = typeof value === "string" && ID.test(value) && !seen.has(value) ? value : `x-${kept}`;
    while (seen.has(id)) id += "x";
    seen.add(id);
    return id;
  };

  const list = (items: unknown, parent: AnyMeta | null, slot: string, depth: number): Block[] => {
    const out: Block[] = [];
    const max = capacity(parent, slot);
    const grid = isGrid(parent, slot);
    /** Kutusu olmayan blokların (elle yazılmış belge, başka yuvadan gelen blok) konacağı yerler */
    const unplaced: Block[] = [];
    for (const entry of Array.isArray(items) ? items : []) {
      const type = isObject(entry) && typeof entry.type === "string" ? entry.type : "";
      const meta = catalog.get(type);
      if (!isObject(entry) || !meta || !fits(catalog, parent, slot, type) || depth > LIMITS.depth || out.length >= max || kept >= LIMITS.blocks) {
        dropped += size(entry);
        continue;
      }
      kept += 1;
      // Yuvası hiç olmayan blok eski biçimdedir: türün geçişi varsa yuvaları eski ayarlarından kurulur
      const upgrade = isObject(entry.slots) ? null : upgradeOf(meta, entry.props);
      const block: Block = { id: identify(entry.id), type, props: normalizeProps(meta, upgrade ? upgrade.props : entry.props) };
      if (upgrade) {
        // Kurulan blokların kimlikleri bloğunkinden türetilir: aynı belge her okunuşta aynı kimlikleri verir. Kurulan
        // bloklar da belgenin bloklarıdır: sınıra sayılır, kurulduğu belgede ikinci kez denetlenmez
        let next = 0;
        block.slots = seedSlots(catalog, meta, upgrade.slots, () => identify(`${block.id}-${next++}`));
        kept += next;
      } else if (meta.slots?.length) {
        const given = isObject(entry.slots) ? entry.slots : {};
        block.slots = Object.fromEntries(meta.slots.map((definition) => [definition.name, list(given[definition.name], meta, definition.name, depth + 1)]));
      }
      if (grid) {
        const box = normalizeBox(entry.box);
        if (box) block.box = box;
        else unplaced.push(block);
      }
      const look = normalizeLook(entry.look, parent === null);
      if (look) block.look = look;
      const motion = normalizeMotion(entry.motion);
      if (motion) block.motion = motion;
      out.push(block);
    }
    if (unplaced.length) {
      const taken = out.flatMap((block) => (block.box ? [block.box.d] : []));
      for (const block of unplaced) {
        const size = sizingOf(catalog, block.type);
        block.box = { d: firstFit(taken, size.w, size.h, GRID.cols) };
        taken.push(block.box.d);
      }
    }
    return out;
  };

  const blocks = list(isObject(raw) ? raw.blocks : undefined, null, "", 1);
  return { doc: { v: 1, blocks }, dropped };
};

/** Belgenin saklanırken kaplayacağı yer, bayt olarak (`LIMITS.bytes` ile karşılaştırılır) */
export const docBytes = (doc: PageDoc): number => new TextEncoder().encode(JSON.stringify(doc)).length;
