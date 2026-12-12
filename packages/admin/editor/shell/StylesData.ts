/*
 * Site Stilleri'nin sabitleri ve saf yardımcıları: hazır paletler, hazır görünümler (palet + yazı tipi paketi),
 * seçeneklerin adları ve bölüm renk temalarının paletten boyanışı. Panel (./SiteStyles.tsx) temayı yalnız bunlarla
 * ve tam tema nesnesiyle değiştirir: her değişiklik tek bir `theme` eylemidir.
 */
import { THEME_PAINT, type ThemeKey } from "../../core/look";
import { DEFAULT_THEME, FONT_PACKS, FONTS, type FontKey, type Palette, type Shape, type SiteTheme, type TextCase, type TypeStyle } from "../../core/theme";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    santiye: "Şantiye",
    gece: "Gece mavisi",
    kum: "Kum",
    orman: "Orman",
    beton: "Beton",
    kiraz: "Kiraz",
    lavanta: "Lavanta",
    deniz: "Deniz",
    siteWeight: "Sitenin kendi değeri",
    w300: "300 · İnce",
    w400: "400 · Normal",
    w500: "500 · Orta",
    w600: "600 · Yarı kalın",
    w700: "700 · Kalın",
    w800: "800 · Çok kalın",
    w900: "900 · Siyah",
    none: "Yok",
    upper: "BÜYÜK",
    capitalize: "Baş Harf",
    pill: "Hap",
    rounded: "Yuvarlak",
    square: "Köşeli",
  },
  en: {
    santiye: "Construction",
    gece: "Midnight blue",
    kum: "Sand",
    orman: "Forest",
    beton: "Concrete",
    kiraz: "Cherry",
    lavanta: "Lavender",
    deniz: "Sea",
    siteWeight: "Site default",
    w300: "300 · Light",
    w400: "400 · Regular",
    w500: "500 · Medium",
    w600: "600 · Semibold",
    w700: "700 · Bold",
    w800: "800 · Extra bold",
    w900: "900 · Black",
    none: "None",
    upper: "ALL CAPS",
    capitalize: "Title Case",
    pill: "Pill",
    rounded: "Rounded",
    square: "Square",
  },
});

/** Paneli değiştiren tek yol: `key` aynı ayarın art arda değişimini (kaydırıcı sürüklemesi) tek geri alma adımı yapar */
export type Edit = (key: string, change: (theme: SiteTheme) => SiteTheme) => void;

/* ─── Hazır paletler ───
 * Beş renk, en açıktan en koyuya; ortadaki vurgu. Sitenin bölümleri öntanımlı olarak koyu zeminlidir (en koyu renk)
 * ve açık yazılıdır (en açık renk): 1 ile 4/5 arasındaki karşıtlık hepsinde 14:1'in üstündedir. Birincil düğme vurgu
 * renginin üstüne en koyu rengi yazar: vurgu ile 5 arasındaki karşıtlık da hepsinde 6.5:1'in üstündedir.
 */
export const PALETTES: readonly { key: string; name: string; colors: Palette }[] = [
  { key: "santiye", name: T.santiye, colors: DEFAULT_THEME.palette },
  { key: "gece", name: T.gece, colors: ["#f3f6fc", "#dde5f3", "#4c94ff", "#111a2e", "#070b16"] },
  { key: "kum", name: T.kum, colors: ["#faf6ef", "#ede4d3", "#e3a72f", "#2b2219", "#16110c"] },
  { key: "orman", name: T.orman, colors: ["#f1f5f0", "#dbe5d8", "#5cc27a", "#15221a", "#0a120d"] },
  { key: "beton", name: T.beton, colors: ["#f4f4f2", "#e3e3df", "#f2c418", "#1d1d1c", "#0e0e0d"] },
  { key: "kiraz", name: T.kiraz, colors: ["#fbf4f3", "#f0dfdd", "#ff6b5e", "#2a1517", "#150a0b"] },
  { key: "lavanta", name: T.lavanta, colors: ["#f6f4fc", "#e5e0f4", "#a58bff", "#1d1830", "#0e0b19"] },
  { key: "deniz", name: T.deniz, colors: ["#f0f7f8", "#d9e9eb", "#2bbdc8", "#10232a", "#071317"] },
];

export const samePalette = (a: Palette, b: Palette): boolean => a.every((color, index) => color.toLowerCase() === b[index].toLowerCase());

export type FontPack = (typeof FONT_PACKS)[number];

export const packApplied = (theme: SiteTheme, pack: FontPack): boolean => theme.heading.font === pack.heading && theme.body.font === pack.body;

/** Yazı tipinin görünen adı */
export const fontLabel = (key: FontKey): string => FONTS.find((font) => font.key === key)?.label ?? key;

/* ─── Hazır görünümler: bir palet ve bir yazı tipi paketi. İlki sitenin kendi görünümüdür ─── */

export interface Preset {
  key: string;
  name: string;
  palette: Palette;
  pack: FontPack;
}

const packNamed = (key: string): FontPack => FONT_PACKS.find((pack) => pack.key === key) ?? FONT_PACKS[0];
const paletteNamed = (key: string): Palette => PALETTES.find((palette) => palette.key === key)?.colors ?? DEFAULT_THEME.palette;

export const PRESETS: readonly Preset[] = [
  { key: "santiye", name: T.santiye, palette: paletteNamed("santiye"), pack: packNamed("industrial") },
  { key: "gece", name: T.gece, palette: paletteNamed("gece"), pack: packNamed("technical") },
  { key: "kum", name: T.kum, palette: paletteNamed("kum"), pack: packNamed("classic") },
  { key: "orman", name: T.orman, palette: paletteNamed("orman"), pack: packNamed("geometric") },
  { key: "beton", name: T.beton, palette: paletteNamed("beton"), pack: packNamed("poster") },
  { key: "kiraz", name: T.kiraz, palette: paletteNamed("kiraz"), pack: packNamed("magazine") },
];

export const presetApplied = (theme: SiteTheme, preset: Preset): boolean => samePalette(theme.palette, preset.palette) && packApplied(theme, preset.pack);

/** Hazır görünüm yalnız paleti ve iki yazı tipini değiştirir; ince ayarlar (kalınlık, aralık, biçim) yerinde kalır */
export const applyPreset = (theme: SiteTheme, preset: Preset): SiteTheme => ({
  ...theme,
  palette: preset.palette,
  heading: { ...theme.heading, font: preset.pack.heading },
  body: { ...theme.body, font: preset.pack.body },
});

/* ─── Yazı ayarları ─── */

export type TypePart = "heading" | "body";

/** Başlığın ya da paragrafın yazı ayarlarından birkaçını değiştiren dönüşüm */
export const setType =
  (part: TypePart, patch: Partial<TypeStyle>) =>
  (theme: SiteTheme): SiteTheme =>
    part === "heading" ? { ...theme, heading: { ...theme.heading, ...patch } } : { ...theme, body: { ...theme.body, ...patch } };

export const setButton =
  (patch: Partial<SiteTheme["button"]>) =>
  (theme: SiteTheme): SiteTheme => ({ ...theme, button: { ...theme.button, ...patch } });

/** Satır yüksekliği açılınca başladığı değer (em): sitenin başlık ve paragraflarının bugünkü değerlerine yakın */
export const LINE_START: Readonly<Record<TypePart, number>> = { heading: 1.15, body: 1.6 };

/** Kalınlık seçenekleri. "0" sitenin kendi değeridir: her bileşen kendi kalınlığını kullanır */
const WEIGHTS: readonly { value: string; label: string }[] = [
  { value: "0", label: T.siteWeight },
  { value: "300", label: T.w300 },
  { value: "400", label: T.w400 },
  { value: "500", label: T.w500 },
  { value: "600", label: T.w600 },
  { value: "700", label: T.w700 },
  { value: "800", label: T.w800 },
  { value: "900", label: T.w900 },
];

/** Seçeneklerde olmayan bir kalınlık (kayıttan gelen 100, 200) da listede görünsün: yoksa seçim kutusu yanlış değer gösterir */
export const weightOptions = (weight: number): readonly { value: string; label: string }[] =>
  WEIGHTS.some((option) => option.value === String(weight)) ? WEIGHTS : [...WEIGHTS, { value: String(weight), label: String(weight) }];

export const CASE_OPTIONS: readonly { value: TextCase; label: string }[] = [
  { value: "none", label: T.none },
  { value: "uppercase", label: T.upper },
  { value: "capitalize", label: T.capitalize },
];

export const SHAPE_OPTIONS: readonly { value: Shape; label: string }[] = [
  { value: "pill", label: T.pill },
  { value: "rounded", label: T.rounded },
  { value: "square", label: T.square },
];

/** Örneklerdeki köşe yuvarlaklığı (piksel); site `rem` kullanır (../../core/theme.ts `RADIUS`), örnek 16 piksellik kökle çizilir */
export const SHAPE_RADIUS: Readonly<Record<Shape, number>> = { pill: 9999, rounded: 12, square: 0 };

/** Yazı ayarları (kalınlık, aralık, biçim, yazı tipleri, boyut) varsayılanda mı: "Yazı tiplerini sıfırla" buna göre etkinleşir */
export const typeIsDefault = (theme: SiteTheme): boolean => {
  const base = DEFAULT_THEME;
  return (
    JSON.stringify(theme.heading) === JSON.stringify(base.heading) &&
    JSON.stringify(theme.body) === JSON.stringify(base.body) &&
    theme.button.weight === base.button.weight &&
    theme.button.spacing === base.button.spacing &&
    theme.button.transform === base.button.transform
  );
};

/** Yazı ayarlarının hepsi varsayılana; palet, düğme ve form biçimi yerinde kalır */
export const resetType = (theme: SiteTheme): SiteTheme => {
  const base = DEFAULT_THEME;
  return { ...theme, heading: base.heading, body: base.body, button: { ...theme.button, weight: base.button.weight, spacing: base.button.spacing, transform: base.button.transform } };
};

/** Temanın paletten renkleri: zemin, yazı ve başlık (eşlem ../../core/look.ts `THEME_PAINT`) */
export const themeColors = (key: ThemeKey, palette: Palette): { bg: string; fg: string; heading: string } => {
  const paint = THEME_PAINT[key];
  return { bg: palette[paint.bg], fg: palette[paint.fg], heading: palette[paint.heading ? paint.ac : paint.fg] };
};
