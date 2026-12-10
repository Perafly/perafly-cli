/*
 * Sitenin alt bilgisinin belgesi. Alt bilgi de bir belgedir: sayfanın belgesi gibi bölümlerden oluşur ve düzenleyicide
 * "Alt bilgiyi düzenle" ile aynı tuvalde düzenlenir (../core/state.ts `part`). Koddaki alt bilgi bu belgede bir
 * bölümdür: "Site alt bilgisi" (`site-footer`, builder/blocks/site/SiteFooter.tsx). Hiç kaydedilmemiş alt bilgi o tek
 * bölümden oluşur ve site koddaki alt bilgiyi çizer (components/layout/Footer.tsx): yayındaki HTML değişmez.
 *
 * Belge `settings` kaydının `footer` alanında durur. Yalnız sitenin ortak bir parçasında durabilen bloklar
 * (`BlockMeta.part`) sayfanın belgesine konamaz: sayfa belgesi okunurken ve kaydedilirken atılır (`withoutParts`).
 *
 * Bu dosyada React ve Next.js yoktur: düzenleyici de sunucu da kullanır.
 */
import { BLOCKS } from "@site/blocks";
import { createBlock, normalizeDoc } from "../core/normalize";
import type { PageDoc } from "../core/types";

/** Koddaki alt bilginin bölümü */
export const FOOTER_BLOCK = "site-footer";

/** Varsayılan alt bilgideki bölümün kimliği: varsayılana dönmüş alt bilgi kayıttan kaldırılır (`isDefaultFooter`) */
const DEFAULT_ID = "sitefooter";

let fallback: PageDoc | null = null;

/** Hiç kaydedilmemiş alt bilgi: koddaki alt bilginin tek bölümü */
export const defaultFooter = (): PageDoc => {
  if (fallback) return fallback;
  // Bölüm `sitefooter`, yuvalarındaki bloklar `sitefooter-0`, `sitefooter-1`…: kayıtlı bir alt bilgi okunurken de
  // aynı kimlikler türetilir (../core/normalize.ts), varsayılanla karşılaştırma kimlik yüzünden şaşmaz
  let next = -1;
  const block = createBlock(BLOCKS, FOOTER_BLOCK, () => (next++ < 0 ? DEFAULT_ID : `${DEFAULT_ID}-${next - 1}`));
  fallback = { v: 1, blocks: block ? [block] : [] };
  return fallback;
};

/** Anahtarları sıralanmış JSON: aynı belge, alanların yazılış sırası ne olursa olsun aynı metni verir */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_key, item: unknown) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : item,
  );

/** Alt bilgi varsayılan hâlinde mi: kaydedilirken kayıttan kaldırılır, site koddaki alt bilgiyi çizer */
export const isDefaultFooter = (doc: PageDoc): boolean => canonical(doc) === canonical(defaultFooter());

/** Kayıttaki alt bilgi, kataloğa göre temizlenmiş; hiç kaydedilmediyse `null` */
export const footerOf = (raw: unknown): PageDoc | null => (raw === undefined || raw === null ? null : normalizeDoc(raw, BLOCKS).doc);

/** Sayfanın belgesi, yalnız ortak parçalarda durabilen bölümler olmadan. Hiçbiri yoksa aynı belge döner */
export const withoutParts = (doc: PageDoc): PageDoc => {
  const blocks = doc.blocks.filter((block) => !BLOCKS.get(block.type)?.part);
  return blocks.length === doc.blocks.length ? doc : { ...doc, blocks };
};
