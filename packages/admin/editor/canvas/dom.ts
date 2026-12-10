/*
 * Tuvalin sayfayı okuyan küçük yardımcıları: bir olayın kime ait olduğu, yuva işaretinin çözülmesi, dikdörtgenler.
 *
 * Tuvalde iki şey sayfanın değildir: düzenleyicinin kendi arayüzü (`data-pfb-ui`; araç çubukları, düğmeler, ipuçları)
 * ve yerinde yazılan metin (`data-pfb-editing`, ./TextEdit.tsx). Onlara düşen olaya tuval karışmaz.
 */
import type { Box } from "../bridge";

/** Seçicinin içine yazılacak değer: tırnak ve ters bölü kaçışlı */
export const escape = (value: string): string => (typeof CSS !== "undefined" && CSS.escape ? CSS.escape(value) : value.replace(/["\\]/g, "\\$&"));

const closest = (target: EventTarget | null, selector: string): Element | null => {
  const element = target as Element | null;
  return element && typeof element.closest === "function" ? element.closest(selector) : null;
};

/** Olay düzenleyicinin arayüzünde: tuvalin değil, o ögenin kendi işidir */
export const inUi = (target: EventTarget | null): boolean => closest(target, "[data-pfb-ui]") !== null;

/** Olay yerinde yazılan metnin içinde: yazı onundur */
export const inEditing = (target: EventTarget | null): boolean => closest(target, "[data-pfb-editing]") !== null;

/** `data-slot="<ebeveyn>:<yuva>"` değerinin iki yarısı */
export const parseZone = (element: Element): { parent: string; slot: string } | null => {
  const value = element.getAttribute("data-slot") ?? "";
  const at = value.lastIndexOf(":");
  return at > 0 ? { parent: value.slice(0, at), slot: value.slice(at + 1) } : null;
};

/** Ögenin görünüm alanındaki dikdörtgeni; öge yoksa ya da hiç yer kaplamıyorsa `null` */
export const boxOf = (element: Element | null | undefined): Box | null => {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
};

/** Bir noktadaki en üstteki sayfa ögesi: düzenleyicinin arayüzü (ipucu, tutamaç) altındakini örtmez */
export const pageAt = (x: number, y: number): Element | null => document.elementsFromPoint(x, y).find((element) => !inUi(element)) ?? null;

/** Nokta dikdörtgenin içinde mi */
export const inside = (box: Box, x: number, y: number): boolean => x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height;
