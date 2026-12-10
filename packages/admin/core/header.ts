/*
 * Sitenin üst bilgisinin ayarları: hangi ögelerin göründüğü (üst şerit, WhatsApp, düğme, sosyal medya), yerleşimi,
 * boyu, zemini ve yazı rengi.
 *
 * Ayarlar `settings` kaydının `header` alanında durur (content/schema.json) ve sayfa düzenleyicisinin "Üst bilgiyi
 * düzenle" panelinden yazılır; sayfayla birlikte kaydedilir, bütün sayfalara uygulanır. Hiç kaydedilmemiş ya da
 * varsayılana döndürülmüş ayar `DEFAULT_HEADER`'dır: üst bilgi koddaki hâliyle çizilir (components/layout/Header.tsx),
 * HTML'i değişmez.
 */
import { isColor } from "./look";
import { safeHref } from "./url";

export interface HeaderSettings {
  v: 1;
  /** `split`: logo solda, menü ortada, düğmeler sağda; `left`: logo ve menü solda; `center`: logo ortada, menü altında */
  layout: "split" | "left" | "center";
  /** Yükseklik: kısa, orta (koddaki), uzun */
  height: "s" | "m" | "l";
  /** Genişlik: sayfanın kabı (koddaki) ya da boydan boya */
  width: "container" | "full";
  /** Sayfa kaydırılırken üstte kalır */
  sticky: boolean;
  /** Zemin: `auto` sayfanın üstünde saydam, kaydırınca koyu (koddaki); `solid` tek renk; `gradient` iki renk geçişi */
  fill: "auto" | "solid" | "gradient";
  /** Düz zeminin ya da geçişin ilk rengi: renk ya da palet sırası (./look.ts `isColor`) */
  color: string;
  /** Geçişin ikinci rengi */
  color2: string;
  /** Geçişin açısı, derece 0 … 360 */
  angle: number;
  /** Yazı ve simge rengi: açık (koyu zeminde; koddaki) ya da koyu (açık zeminde) */
  text: "light" | "dark";
  /** Logonun masaüstündeki yüksekliği, piksel; 0 koddaki boy */
  logo: number;
  /** Üst şerit: adres, çalışma saatleri, telefon */
  strip: boolean;
  /** WhatsApp düğmesi */
  whatsapp: boolean;
  /** Sosyal medya simgeleri (site ayarlarındaki adresler) */
  social: boolean;
  /** Çağrı düğmesi */
  button: boolean;
  buttonLabel: string;
  buttonHref: string;
}

export const HEADER_LIMITS = {
  label: 30,
  logoMin: 16,
  logoMax: 72,
} as const;

/** Koddaki üst bilgi */
export const DEFAULT_HEADER: HeaderSettings = {
  v: 1,
  layout: "split",
  height: "m",
  width: "container",
  sticky: true,
  fill: "auto",
  color: "@5",
  color2: "@4",
  angle: 90,
  text: "light",
  logo: 0,
  strip: true,
  whatsapp: true,
  social: false,
  button: true,
  buttonLabel: "Teklif Al",
  buttonHref: "/teklif-al",
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const pick = <T extends string>(value: unknown, options: readonly T[], fallback: T): T => (options.includes(value as T) ? (value as T) : fallback);

const flag = (value: unknown, fallback: boolean): boolean => (typeof value === "boolean" ? value : fallback);

/** Güvenilmeyen girdiden ayarlar: eksik ya da geçersiz her ayar koddaki değerdir */
export const normalizeHeader = (raw: unknown): HeaderSettings => {
  const given = isObject(raw) ? raw : {};
  const base = DEFAULT_HEADER;
  const angle = typeof given.angle === "number" && Number.isFinite(given.angle) ? Math.round(((given.angle % 360) + 360) % 360) : base.angle;
  const logo = typeof given.logo === "number" && Number.isFinite(given.logo) && given.logo > 0 ? Math.round(Math.min(HEADER_LIMITS.logoMax, Math.max(HEADER_LIMITS.logoMin, given.logo))) : 0;
  const label = typeof given.buttonLabel === "string" ? given.buttonLabel.replace(/\s+/g, " ").trim().slice(0, HEADER_LIMITS.label).trim() : "";
  const href = safeHref(given.buttonHref);
  return {
    v: 1,
    layout: pick(given.layout, ["split", "left", "center"], base.layout),
    height: pick(given.height, ["s", "m", "l"], base.height),
    width: pick(given.width, ["container", "full"], base.width),
    sticky: flag(given.sticky, base.sticky),
    fill: pick(given.fill, ["auto", "solid", "gradient"], base.fill),
    color: isColor(given.color) ? given.color.toLowerCase() : base.color,
    color2: isColor(given.color2) ? given.color2.toLowerCase() : base.color2,
    angle,
    text: pick(given.text, ["light", "dark"], base.text),
    logo,
    strip: flag(given.strip, base.strip),
    whatsapp: flag(given.whatsapp, base.whatsapp),
    social: flag(given.social, base.social),
    button: flag(given.button, base.button),
    buttonLabel: label || base.buttonLabel,
    buttonHref: href || base.buttonHref,
  };
};

export const sameHeader = (a: HeaderSettings, b: HeaderSettings): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

export const isDefaultHeader = (header: HeaderSettings): boolean => sameHeader(header, DEFAULT_HEADER);
