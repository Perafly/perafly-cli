/*
 * Yapılı alanların (nesne, liste, blok listesi) kayıt formundaki değeri.
 *
 * Böyle bir alan forma tek bir gizli girdiyle, değerinin JSON'u olarak gider. Düzenleyici (../components/StructuredEditor
 * .tsx) değeri ağaç olarak tutar; yazılırken girdilerin ara hâlleri de durabilir (yazılmakta olan bir sayı, boş bırakılmış
 * bir metin). Bu dosya o ağacı şemaya göre sadeleştirir (`prune`): boş olan atılır, sayı metni sayıya çevrilir, şemada
 * olmayan anahtar düşer. Hem kaydın kendisi hem gönderilen değer bu işlemden geçer: "değişmedi" iki sonucun eşitliğidir.
 *
 * Doğrulamanın sahibi API'dir (zorunlu alan, sınırlar, ilişki): panel yalnız biçimi hazırlar. API'nin hatası yolu taşır
 * (`sections[0].heading`); `pathLabel` onu insanlar için, arayüzün dilinde okur (çağıran `UI_LANG`'ı geçirir).
 *
 * İçinde React da Next.js de yoktur; testleri ./structured.test.ts'tedir.
 */
import { pick, type UiLang } from "../../core/lang";

const TEXT = {
  tr: { item: (position: number) => `${position}. öge` },
  en: { item: (position: number) => `item ${position}` },
};

/**
 * Şemadaki bir değerin tanımı: alanın kendisi, bir liste ögesi ya da bir nesnenin, bloğun alt alanı. Perafly
 * istemcisinin `Field` ve `FieldItem` tipleri buna uyar; burada yeniden yazılır ki dosya tek başına derlensin (testler).
 */
export interface ValueDef {
  type: string;
  name?: string;
  label?: string | null;
  help?: string;
  required?: boolean;
  maxLength?: number;
  integer?: boolean;
  options?: string[];
  collection?: string;
  fields?: readonly ValueDef[];
  item?: ValueDef;
  blocks?: readonly { name: string; label?: string; fields: readonly ValueDef[] }[];
  maxItems?: number;
}

/** Blok listesinde ögenin türünü taşıyan anahtar (API ile aynı) */
export const BLOCK_TYPE = "type";

type Plain = Record<string, unknown>;

const isPlain = (value: unknown): value is Plain => typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === "string" ? value : typeof value === "number" && Number.isFinite(value) ? String(value) : "");

/** Bir nesnenin alt alanları, şemadaki sırayla; boş kalanlar atılır. Hiçbiri kalmazsa `undefined` */
const pruneFields = (fields: readonly ValueDef[], value: Plain, keep: Plain = {}): Plain | undefined => {
  const out: Plain = { ...keep };
  for (const sub of fields) {
    if (!sub.name) continue;
    const next = prune(sub, value[sub.name]);
    if (next !== undefined) out[sub.name] = next;
  }
  return Object.keys(out).length ? out : undefined;
};

/**
 * Değer, şemaya göre sadeleştirilmiş hâliyle; boşsa `undefined`.
 *
 * - Metin: boş ya da yalnız boşluksa atılır; değilse olduğu gibi kalır.
 * - Sayı: sayıysa kalır; metinse (yazılırken) çevrilir, virgüllü ondalık da ("12,5"). Çevrilemeyen metin olduğu gibi
 *   gider: API reddeder ve hatanın yerini söyler.
 * - Kutu: `true` ya da `false`; başka bir şey atılır.
 * - Tarih, seçim, ilişki, dosya: kırpılmış metin.
 * - Görsel ve bağlantı: adresi boşsa atılır.
 * - Nesne, liste, blok listesi: içi aynı kurallarla; içi boşalan atılır. Türü şemada olmayan blok düşer.
 * - JSON: olduğu gibi.
 */
export const prune = (def: ValueDef, value: unknown): unknown => {
  if (value === undefined || value === null) return undefined;
  switch (def.type) {
    case "text":
    case "richtext":
      return typeof value === "string" && value.trim() !== "" ? value : undefined;
    case "number": {
      if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
      const raw = text(value).trim();
      if (raw === "") return undefined;
      const number = Number(raw.replace(",", "."));
      return Number.isFinite(number) ? number : raw;
    }
    case "boolean":
      return typeof value === "boolean" ? value : undefined;
    case "date":
    case "select":
    case "relation":
    case "file": {
      const raw = text(value).trim();
      return raw === "" ? undefined : raw;
    }
    case "image": {
      if (!isPlain(value)) return undefined;
      const src = text(value.src).trim();
      if (!src) return undefined;
      const alt = text(value.alt).trim();
      const out: Plain = { src };
      if (alt) out.alt = alt;
      for (const key of ["width", "height"] as const) if (typeof value[key] === "number") out[key] = value[key];
      return out;
    }
    case "link": {
      if (!isPlain(value)) return undefined;
      const href = text(value.href).trim();
      if (!href) return undefined;
      const label = text(value.label).trim();
      return { href, ...(label ? { label } : {}), ...(value.newTab === true ? { newTab: true } : {}) };
    }
    case "object":
      return isPlain(value) ? pruneFields(def.fields ?? [], value) : undefined;
    case "list": {
      if (!Array.isArray(value) || !def.item) return undefined;
      const item = def.item;
      const out = value.map((entry) => prune(item, entry)).filter((entry) => entry !== undefined);
      return out.length ? out : undefined;
    }
    case "blocks": {
      if (!Array.isArray(value)) return undefined;
      const out: Plain[] = [];
      for (const entry of value) {
        if (!isPlain(entry)) continue;
        const block = (def.blocks ?? []).find((candidate) => candidate.name === entry[BLOCK_TYPE]);
        // Alanı olmayan blok da anlamlıdır (bir ayraç): türü kalır
        if (block) out.push(pruneFields(block.fields, entry, { [BLOCK_TYPE]: block.name }) ?? { [BLOCK_TYPE]: block.name });
      }
      return out.length ? out : undefined;
    }
    default:
      return value;
  }
};

/** Kayıttaki değerin gizli girdideki hâli: sadeleştirilmiş değerin JSON'u, yoksa `null` */
export const structuredText = (def: ValueDef, value: unknown): string => JSON.stringify(prune(def, value) ?? null);

/** Gizli girdinin JSON'u → sadeleştirilmiş değer. JSON bozuksa `{ error }` */
export const readStructured = (def: ValueDef, raw: string): { value: unknown } | { error: true } => {
  try {
    return { value: prune(def, JSON.parse(raw || "null")) };
  } catch {
    return { error: true };
  }
};

/** Düzenleyicinin "Ekle" düğmesi için boş değer; blok listesinde verilen türün boş bloğu */
export const blankValue = (def: ValueDef, block?: string): unknown => {
  switch (def.type) {
    case "object":
      return {};
    case "list":
      return [];
    case "blocks":
      return block ? { [BLOCK_TYPE]: block } : {};
    case "boolean":
      return false;
    case "image":
      return { src: "", alt: "" };
    case "link":
      return { href: "", label: "" };
    case "json":
      return null;
    default:
      return "";
  }
};

/** Alanın insanlar için adı: etiketi, yoksa adı */
const nameOf = (def: Pick<ValueDef, "name" | "label">): string => def.label || def.name || "";

/**
 * API'nin hata yolu → "Bölümler, 2. öge, Başlık" (İngilizcede "Sections, item 2, Heading"): yolun parçaları şemada
 * izlenir. Blok listesinin ögesinde alt alan blok türlerinin hepsinde aranır (yol ögenin türünü taşımaz). Tanınmayan
 * parça olduğu gibi yazılır.
 */
export const pathLabel = (fields: readonly ValueDef[], path: string | undefined, lang: UiLang = "tr"): string | undefined => {
  const parts = path?.match(/[A-Za-z_][A-Za-z0-9_]*|\[\d+\]/g);
  if (!parts?.length) return undefined;
  const top = fields.find((field) => field.name === parts[0]);
  if (!top) return undefined;
  const T = pick(TEXT, lang);
  const labels = [nameOf(top)];
  let defs: readonly ValueDef[] = [top];
  for (const part of parts.slice(1)) {
    const index = part.match(/^\[(\d+)\]$/);
    if (index) {
      labels.push(T.item(Number(index[1]) + 1));
      defs = defs.flatMap((def): ValueDef[] => (def.type === "list" && def.item ? [def.item] : def.type === "blocks" ? [{ type: "object", fields: (def.blocks ?? []).flatMap((block) => block.fields) }] : []));
      continue;
    }
    const sub = defs.flatMap((def) => def.fields ?? []).find((candidate) => candidate.name === part);
    labels.push(sub ? nameOf(sub) : part);
    defs = sub ? [sub] : [];
  }
  return labels.join(", ");
};
