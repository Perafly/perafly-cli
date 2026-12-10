/*
 * Bir bloğun eski biçiminden yuvalı biçimine geçişinin yardımcıları (`BlockMeta.upgrade`, ./types.ts).
 *
 * Hazır bir bölümün başlığı, metni ve düğmesi eskiden bölümün ayarlarıydı; bugün bölümün yuvasında duran ayrı
 * bloklardır (seçilir, taşınır, silinir, yanlarına başka blok konur). Geçiş eski ayarlardan o blokları kurar:
 *
 *   upgrade: (raw) => {
 *     const old = legacy(raw, LEGACY);                       // eski ayarlar, eski varsayılanlarla tamamlanmış
 *     return {
 *       props: raw,                                          // bölümde kalan ayarlar (fazlası atılır)
 *       slots: {
 *         content: [
 *           { type: "heading", props: { eyebrow: old.eyebrow, text: old.title } },
 *           ...(old.lead ? [{ type: "text", props: { text: plainParas(old.lead), size: "lead" } }] : []),
 *         ],
 *       },
 *     };
 *   },
 *
 * Geçiş saftır ve hep aynı sonucu verir: aynı eski ayarlardan aynı bloklar çıkar, kimliklerini ./normalize.ts verir.
 * Eski ayarlar doğrulanmamış gelir. Belgede hiç yazılmamış ayar (sayfanın koddaki belgesi çoğu bölümü `props: {}` ile
 * yazar; yeni eklenen blok da `{}` ile kurulur) ya da türü tutmayan ayar yerine eski bloğun o ayar için gösterdiği
 * varsayılan gelir: `legacy`. Böylece geçiş, eski bloğun ekranda gösterdiğini yuvaya taşır.
 */
import { serializeParas } from "./paras";
import type { Props } from "./types";

/**
 * Eski ayarlar, eski varsayılanlarla tamamlanmış: `defaults`'taki her ad için belgedeki değer, türü varsayılanınkiyle
 * aynıysa (metin, sayı, doğru/yanlış, dizi, nesne); değilse varsayılan. `defaults`'ta olmayan ad alınmaz.
 */
export const legacy = <T extends Props>(props: Props, defaults: T): T => {
  const out: Props = {};
  for (const [name, fallback] of Object.entries(defaults)) {
    const value = props[name];
    const same = value !== null && value !== undefined && typeof value === typeof fallback && Array.isArray(value) === Array.isArray(fallback);
    out[name] = same ? value : fallback;
  }
  return out as T;
};

/**
 * Eski, paragraf biçimi taşımayan bir metnin metin bloğundaki (`paras: true`) yazımı: her boş satır yeni bir
 * paragraftır ve hiçbir paragraf biçimli okunmaz. `#`, `>`, `-` ya da ters bölüyle başlayan paragraf kaçışlı yazılır
 * (./paras.ts); "- madde" eski alanda nasıl göründüyse öyle kalır, listeye dönmez.
 */
export const plainParas = (value: string): string =>
  serializeParas(
    value
      .replace(/\r\n?/g, "\n")
      .split(/\n\s*\n/)
      .map((chunk) => chunk.trim())
      .filter(Boolean)
      .map((text) => ({ style: "p2" as const, indent: 0, text })),
  );
