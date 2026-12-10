/*
 * Sayfanın belge dışındaki ayarları: adres, başlık, açıklama. Biçimleri ve sınırları burada; hangi adreslerin
 * kullanılabildiği (kodda rotası olanlar) siteye özgüdür ve ../pages/paths.ts'tedir.
 */
import { fieldValue } from "./normalize";
import type { PageSettings } from "./state";
import type { ImageValue } from "./types";

export const PAGE_LIMITS = {
  title: 120,
  description: 300,
  /** Adresin tamamı */
  path: 120,
  /** Adresin bir parçası: `/bir/iki` iki parçadır */
  segment: 60,
  /** En çok parça */
  depth: 3,
} as const;

/** Adres parçası: küçük harf, rakam ve tek tireler */
const SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Sayfa adresi: `/kampanyalar`, `/kurumsal/ekibimiz`; ana sayfa `/`. Baştaki ve sondaki bölü önemsizdir. Kurala
 * uymayan değer `null` döner: büyük harf, Türkçe karakter, boşluk, nokta taşıyan adres bir sayfa adresi değildir.
 */
export const normalizePath = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed === "/") return "/";
  const parts = trimmed.replace(/^\/+|\/+$/g, "").split("/");
  if (parts.length > PAGE_LIMITS.depth) return null;
  if (!parts.every((part) => part.length <= PAGE_LIMITS.segment && SEGMENT.test(part))) return null;
  const path = `/${parts.join("/")}`;
  return path.length <= PAGE_LIMITS.path ? path : null;
};

export const EMPTY_IMAGE: ImageValue = { src: "", alt: "" };

const line = (value: unknown, max: number): string => fieldValue({ type: "text", name: "", label: "", max }, value) as string;

/**
 * Güvenilmeyen girdiden (kayıt, tarayıcı) sayfa ayarları. Adres burada doğrulanmaz, yalnız metin olarak temizlenir:
 * düzenleyicide yazılırken yarım olabilir; kaydederken `normalizePath` karar verir.
 */
export const pageSettings = (raw: unknown, fallback?: Partial<PageSettings>): PageSettings => {
  const given = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const pick = (name: keyof PageSettings): unknown => (given[name] === undefined || given[name] === null ? fallback?.[name] : given[name]);
  return {
    title: line(pick("title"), PAGE_LIMITS.title).trim(),
    path: line(pick("path"), PAGE_LIMITS.path).trim(),
    description: line(pick("description"), PAGE_LIMITS.description).trim(),
    image: fieldValue({ type: "image", name: "", label: "" }, pick("image")) as ImageValue,
    noindex: pick("noindex") === true,
    hideHeader: pick("hideHeader") === true,
    hideFooter: pick("hideFooter") === true,
  };
};
