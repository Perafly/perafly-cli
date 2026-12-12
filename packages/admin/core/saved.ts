/*
 * Kaydedilen bölümler: kişinin bir sayfadan "kaydet" dediği bölümler. "Bölüm ekle" penceresinin "Kaydedilenler"
 * kategorisinde durur, her sayfaya yeniden eklenebilir.
 *
 * Liste `settings` kaydının `sections` alanında durur (content/schema.json): bütün sitenindir, sayfayla birlikte
 * değil, kaydedildiği an yazılır (app/admin/siteActions.ts `saveSection`). Her bölüm, kaydedildiği hâlinin bir
 * kopyasıdır: kaydedildiği sayfadaki bölüm sonra değişse de kopya değişmez. Sayfaya eklenirken yeni kimlikler alır.
 *
 * Liste de bir `json` alanıdır: Perafly'daki sınırı `LIMITS.bytes`'tır (32 KB). Sığmayan bölüm kaydedilmez.
 */
import { ID } from "./ids";
import type { UiLang } from "./lang";
import { normalizeDoc } from "./normalize";
import { LIMITS, type Block, type Catalog } from "./types";

/** Adı boş kalan bölümün adı, arayüzün dilinde */
export const SAVED_FALLBACK: Readonly<Record<UiLang, string>> = { tr: "Kaydedilen bölüm", en: "Saved section" };

export const SAVED_LIMITS = {
  /** En çok kaydedilen bölüm */
  items: 24,
  /** Adın en çok karakteri */
  label: 60,
  /** Listenin JSON olarak boyutu */
  bytes: LIMITS.bytes,
} as const;

export interface SavedSection {
  /** Listede benzersiz (./ids.ts biçiminde) */
  id: string;
  /** Pencerede küçük resmin altındaki ad */
  label: string;
  /** Kaydedildiği an (ISO) */
  at: string;
  /** Bölümün kendisi: kökte durabilen bir blok, kataloğa göre temizlenmiş */
  block: Block;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Ad: tek satır, sınırına kısaltılmış; boşsa `fallback` */
export const savedLabel = (value: unknown, fallback: string): string => {
  const label = typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, SAVED_LIMITS.label).trim() : "";
  return label || fallback;
};

/** Bir bölüm, kataloğa göre temizlenmiş; kökte durabilen bir blok değilse `null` */
export const savedBlock = (raw: unknown, catalog: Catalog): Block | null => {
  const { doc } = normalizeDoc({ v: 1, blocks: [raw] }, catalog);
  const [block] = doc.blocks;
  return block && catalog.get(block.type)?.root === true && catalog.get(block.type)?.part === undefined ? block : null;
};

/**
 * Güvenilmeyen girdiden (kayıt, tarayıcı) liste: `{ v: 1, items: [...] }` ya da düz dizi. Geçersiz öge atılır, aynı
 * kimliği taşıyanlardan ilki kalır, sınırı aşanlar atılır. Adı olmayan bölüm `lang` dilindeki varsayılan adı alır.
 */
export const normalizeSaved = (raw: unknown, catalog: Catalog, lang: UiLang = "tr"): SavedSection[] => {
  const list = Array.isArray(raw) ? raw : isObject(raw) && Array.isArray(raw.items) ? raw.items : [];
  const seen = new Set<string>();
  const out: SavedSection[] = [];
  for (const entry of list) {
    if (out.length >= SAVED_LIMITS.items) break;
    if (!isObject(entry) || typeof entry.id !== "string" || !ID.test(entry.id) || seen.has(entry.id)) continue;
    const block = savedBlock(entry.block, catalog);
    if (!block) continue;
    seen.add(entry.id);
    const at = typeof entry.at === "string" && !Number.isNaN(Date.parse(entry.at)) ? new Date(entry.at).toISOString() : new Date(0).toISOString();
    out.push({ id: entry.id, label: savedLabel(entry.label, SAVED_FALLBACK[lang]), at, block });
  }
  return out;
};

/** Listenin saklanan hâli */
export const savedRecord = (items: readonly SavedSection[]): { v: 1; items: SavedSection[] } => ({ v: 1, items: [...items] });

/** Listenin saklanırken kaplayacağı yer, bayt olarak */
export const savedBytes = (items: readonly SavedSection[]): number => new TextEncoder().encode(JSON.stringify(savedRecord(items))).length;
