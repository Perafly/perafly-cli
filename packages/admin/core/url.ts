/*
 * Belgede saklanan adreslerin güvenliği.
 *
 * Belge, paneli kullanan kişinin yazdığı veridir ve sayfada `href` ve `src` olarak basılır. `javascript:` gibi bir
 * şema orada kod çalıştırırdı; bu yüzden adresler hem kaydedilirken hem çizilmeden önce buradan geçer. Kurallar
 * Perafly'ın `link` ve `image` alanlarınınkiyle aynıdır.
 */
import { LIMITS } from "./types";

/** Boşluk, ters bölü ve denetim karakteri taşıyan adres adres değildir */
const CLEAN = /^[^\s\\\u0000-\u001f\u007f]+$/;

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const sane = (value: string): boolean => value.length > 0 && value.length <= LIMITS.url && CLEAN.test(value);

/** Sitenin kökünden yol: `/teklif-al`. `//alan.com` başka bir siteye gider, yol değildir */
const isPath = (value: string): boolean => value.startsWith("/") && !value.startsWith("//");

/**
 * Bağlantı adresi: sitede yol, parça (`#form`) ya da `https:`, `http:`, `mailto:`, `tel:`. Başka her şey (boş,
 * `javascript:`, `data:`) boş metindir: bağlantı çizilmez.
 */
export const safeHref = (value: unknown): string => {
  const href = text(value);
  if (!sane(href)) return "";
  if (isPath(href) || href.startsWith("#")) return href;
  return /^(?:https?:\/\/[^/]|mailto:[^@\s]+@|tel:\+?[\d()-]{3,})/i.test(href) ? href : "";
};

/** Görsel adresi: sitede yol (`/images/…`, `/_files/…`) ya da `https://`. Başka her şey boş metindir */
export const safeSrc = (value: unknown): string => {
  const src = text(value);
  if (!sane(src)) return "";
  return isPath(src) || /^https:\/\/[^/]/i.test(src) ? src : "";
};

/** Bağlantı siteden dışarı mı gidiyor (yeni sekmede açılır, `rel` alır) */
export const isExternal = (href: string): boolean => /^https?:\/\//i.test(href);
