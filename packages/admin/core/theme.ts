/*
 * Site stilleri: sitenin bütününe uygulanan palet, yazı tipleri, düğme ve form görünümü.
 *
 * Sitenin tasarımı kodda durur (app/globals.css'teki renk ve yazı değişkenleri, bileşenlerin sınıfları). Site stilleri
 * o değişkenlerin üzerine yazar: palet mürekkep ve marka skalalarını, yazı tipi `--font-display` / `--font-sans`'ı,
 * temel boyut kökün yazı boyutunu değiştirir. Hiçbir şeyi değiştirilmemiş tema (`DEFAULT_THEME`) hiçbir CSS üretmez:
 * site, kodda yazıldığı gibi görünür.
 *
 * Tema `settings` kaydının `theme` alanında durur ve üç yerde uygulanır: yayındaki sitede (app/(site)/layout.tsx),
 * düzenleyicinin tuvalinde (canlı) ve Site Stilleri panelinde. CSS yalnız doğrulanmış değerlerden kurulur (renk
 * biçimi denetlenir, sayılar sınırlanır, yazı tipi listeden seçilir): temaya yazılan hiçbir metin CSS'e olduğu gibi
 * girmez.
 */
import type { UiLang } from "./lang";

/**
 * İki dildeki ad. Dışa açılan listeler (`FONTS`, `FONT_PACKS`, `PALETTE_LABELS`) Türkçe adlarıyla bugünkü biçimindedir;
 * düzenleyici aynı listeleri arayüzün dilinde alır: `fonts(UI_LANG)`, `fontPacks(UI_LANG)`, `paletteLabels(UI_LANG)`.
 */
type Label = Readonly<Record<UiLang, string>>;

/* ─── Yazı tipleri ───
 * Dosyaları ../react/fonts.ts yükler (next/font) ve her anahtarın gerçek `font-family` değerini verir
 * (`FONT_STACKS`): `themeCss`'e o verilir. Buradaki `stack`, dosyalar yüklenmemişken (test, sunucusuz kullanım) geçerli
 * olan addır. İki liste aynı anahtarları taşır. `label` yazı tipinin kendi adıdır (çevrilmez); `kind` türüdür.
 */
const FONT_LIST = [
  { key: "sora", label: "Sora", kind: { tr: "Geometrik", en: "Geometric" }, stack: 'var(--font-sora), "Sora", ui-sans-serif, system-ui, sans-serif' },
  { key: "manrope", label: "Manrope", kind: { tr: "Yalın", en: "Clean" }, stack: 'var(--font-manrope), "Manrope", ui-sans-serif, system-ui, sans-serif' },
  { key: "inter", label: "Inter", kind: { tr: "Yalın", en: "Clean" }, stack: '"Inter", ui-sans-serif, system-ui, sans-serif' },
  { key: "poppins", label: "Poppins", kind: { tr: "Geometrik", en: "Geometric" }, stack: '"Poppins", ui-sans-serif, system-ui, sans-serif' },
  { key: "montserrat", label: "Montserrat", kind: { tr: "Geometrik", en: "Geometric" }, stack: '"Montserrat", ui-sans-serif, system-ui, sans-serif' },
  { key: "dm-sans", label: "DM Sans", kind: { tr: "Yalın", en: "Clean" }, stack: '"DM Sans", ui-sans-serif, system-ui, sans-serif' },
  { key: "space-grotesk", label: "Space Grotesk", kind: { tr: "Teknik", en: "Technical" }, stack: '"Space Grotesk", ui-sans-serif, system-ui, sans-serif' },
  { key: "oswald", label: "Oswald", kind: { tr: "Dar", en: "Condensed" }, stack: '"Oswald", ui-sans-serif, system-ui, sans-serif' },
  { key: "playfair", label: "Playfair Display", kind: { tr: "Tırnaklı", en: "Serif" }, stack: '"Playfair Display", ui-serif, Georgia, serif' },
  { key: "lora", label: "Lora", kind: { tr: "Tırnaklı", en: "Serif" }, stack: '"Lora", ui-serif, Georgia, serif' },
  { key: "roboto-slab", label: "Roboto Slab", kind: { tr: "Kalın tırnaklı", en: "Slab serif" }, stack: '"Roboto Slab", ui-serif, Georgia, serif' },
] as const satisfies readonly { key: string; label: string; kind: Label; stack: string }[];

/** Yazı tipleri, türleri `lang` dilinde */
export const fonts = (lang: UiLang) => FONT_LIST.map(({ key, label, kind, stack }) => ({ key, label, kind: kind[lang], stack }));

export const FONTS = fonts("tr");
export type FontKey = (typeof FONTS)[number]["key"];

/** Yazı tipi → `font-family` değeri */
export type FontStacks = Readonly<Partial<Record<FontKey, string>>>;

export const fontStack = (key: FontKey, stacks: FontStacks = {}): string => stacks[key] ?? FONTS.find((font) => font.key === key)?.stack ?? FONTS[0].stack;

/** Yazı tipi çifti: `key` kalıcı adıdır (Site Stilleri'nin hazır görünümleri onunla bulur), `name` görünen adı */
export interface FontPack {
  key: string;
  name: string;
  heading: FontKey;
  body: FontKey;
}

const PACK_LIST: readonly (Omit<FontPack, "name"> & { name: Label })[] = [
  { key: "industrial", name: { tr: "Endüstriyel", en: "Industrial" }, heading: "sora", body: "manrope" },
  { key: "clean", name: { tr: "Yalın", en: "Clean" }, heading: "inter", body: "inter" },
  { key: "geometric", name: { tr: "Geometrik", en: "Geometric" }, heading: "poppins", body: "dm-sans" },
  { key: "strong", name: { tr: "Güçlü", en: "Strong" }, heading: "montserrat", body: "manrope" },
  { key: "technical", name: { tr: "Teknik", en: "Technical" }, heading: "space-grotesk", body: "inter" },
  { key: "poster", name: { tr: "Afiş", en: "Poster" }, heading: "oswald", body: "dm-sans" },
  { key: "classic", name: { tr: "Klasik", en: "Classic" }, heading: "playfair", body: "lora" },
  { key: "magazine", name: { tr: "Dergi", en: "Magazine" }, heading: "playfair", body: "inter" },
  { key: "corporate", name: { tr: "Kurumsal", en: "Corporate" }, heading: "roboto-slab", body: "manrope" },
];

/** Hazır yazı tipi çiftleri, adları `lang` dilinde */
export const fontPacks = (lang: UiLang): readonly FontPack[] => PACK_LIST.map((pack) => ({ ...pack, name: pack.name[lang] }));

/** Hazır yazı tipi çiftleri: başlık ve metin */
export const FONT_PACKS: readonly FontPack[] = fontPacks("tr");

export type TextCase = "none" | "uppercase" | "capitalize";
const CASES: readonly TextCase[] = ["none", "uppercase", "capitalize"];

export interface TypeStyle {
  font: FontKey;
  /** Kalınlık, 100 … 900; 0: her bileşenin kendi kalınlığı */
  weight: number;
  /** Satır yüksekliği (em), 0.8 … 2.4; 0: her bileşenin kendi değeri */
  line: number;
  /** Harf aralığı (em), −0.1 … 0.4 */
  spacing: number;
  transform: TextCase;
}

/** Palet: en açık, açık, vurgu (marka), koyu, en koyu. Bölüm renk temaları bu beş renkten kurulur */
export type Palette = readonly [string, string, string, string, string];

const PALETTE_LIST: readonly Label[] = [
  { tr: "En açık", en: "Lightest" },
  { tr: "Açık", en: "Light" },
  { tr: "Vurgu", en: "Accent" },
  { tr: "Koyu", en: "Dark" },
  { tr: "En koyu", en: "Darkest" },
];

/** Paletin beş renginin adları `lang` dilinde, sırasıyla */
export const paletteLabels = (lang: UiLang): readonly string[] => PALETTE_LIST.map((label) => label[lang]);

export const PALETTE_LABELS: readonly string[] = paletteLabels("tr");

export type Shape = "pill" | "rounded" | "square";
const SHAPES: readonly Shape[] = ["pill", "rounded", "square"];

export interface SiteTheme {
  v: 1;
  palette: Palette;
  heading: TypeStyle & {
    /** Büyük yazı boyutlarının (başlıkların) ölçeği, yüzde 60 … 160 */
    scale: number;
  };
  body: TypeStyle & {
    /** Temel yazı boyutu, piksel 13 … 22: sitedeki bütün ölçüler bununla büyür ve küçülür */
    size: number;
  };
  button: {
    shape: Shape;
    /** Kalınlık; 0: sitenin kendi değeri */
    weight: number;
    spacing: number;
    transform: TextCase;
    /** Yatay iç boşluğun ölçeği, yüzde 60 … 160 */
    pad: number;
  };
  form: {
    shape: Shape;
  };
}

export const DEFAULT_THEME: SiteTheme = {
  v: 1,
  palette: ["#f0f0f0", "#e7eaee", "#fa6102", "#12161c", "#06070a"],
  heading: { font: "sora", weight: 0, line: 0, spacing: -0.02, transform: "none", scale: 100 },
  body: { font: "manrope", weight: 0, line: 0, spacing: 0, transform: "none", size: 16 },
  button: { shape: "pill", weight: 0, spacing: 0, transform: "none", pad: 100 },
  form: { shape: "rounded" },
};

/* ─── Doğrulama ─── */

const HEX = /^#(?:[0-9a-f]{6})$/i;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const num = (value: unknown, min: number, max: number, fallback: number, step = 1): number => {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Number((Math.round(Math.min(max, Math.max(min, value)) / step) * step).toFixed(4));
};

/** Kalınlık: 0 (dokunma) ya da 100'ün katı */
const weight = (value: unknown, fallback: number): number => (value === 0 ? 0 : num(value, 100, 900, fallback, 100));

/** Satır yüksekliği: 0 (dokunma) ya da 0.8 … 2.4 */
const line = (value: unknown, fallback: number): number => (value === 0 ? 0 : num(value, 0.8, 2.4, fallback, 0.05));

const pick = <T extends string>(value: unknown, options: readonly T[], fallback: T): T => (options.includes(value as T) ? (value as T) : fallback);

const typeStyle = (raw: unknown, fallback: TypeStyle): TypeStyle => {
  const given = isObject(raw) ? raw : {};
  return {
    font: FONTS.find((font) => font.key === given.font)?.key ?? fallback.font,
    weight: weight(given.weight, fallback.weight),
    line: line(given.line, fallback.line),
    spacing: num(given.spacing, -0.1, 0.4, fallback.spacing, 0.005),
    transform: pick(given.transform, CASES, fallback.transform),
  };
};

/** Güvenilmeyen girdiden tema: eksik ya da bozuk her alan varsayılanından gelir */
export const normalizeTheme = (raw: unknown): SiteTheme => {
  const given = isObject(raw) ? raw : {};
  const base = DEFAULT_THEME;
  const colors = Array.isArray(given.palette) ? given.palette : [];
  const heading = isObject(given.heading) ? given.heading : {};
  const body = isObject(given.body) ? given.body : {};
  const button = isObject(given.button) ? given.button : {};
  const form = isObject(given.form) ? given.form : {};
  return {
    v: 1,
    palette: base.palette.map((color, index) => (typeof colors[index] === "string" && HEX.test(colors[index]) ? (colors[index] as string).toLowerCase() : color)) as unknown as Palette,
    heading: { ...typeStyle(heading, base.heading), scale: num(heading.scale, 60, 160, base.heading.scale) },
    body: { ...typeStyle(body, base.body), size: num(body.size, 13, 22, base.body.size) },
    button: {
      shape: pick(button.shape, SHAPES, base.button.shape),
      weight: weight(button.weight, base.button.weight),
      spacing: num(button.spacing, -0.1, 0.4, base.button.spacing, 0.005),
      transform: pick(button.transform, CASES, base.button.transform),
      pad: num(button.pad, 60, 160, base.button.pad),
    },
    form: { shape: pick(form.shape, SHAPES, base.form.shape) },
  };
};

export const sameTheme = (a: SiteTheme, b: SiteTheme): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Tema varsayılandan farksız mı: öyleyse saklanmaz ve CSS üretmez */
export const isDefaultTheme = (theme: SiteTheme): boolean => sameTheme(theme, DEFAULT_THEME);

/* ─── CSS ─── */

/**
 * Mürekkep skalasının basamakları: zeminden (`--pf-bg`) yazıya (`--pf-fg`) doğru, yazının payı (yüzde). Basamaklar
 * koyu zeminli varsayılan skalanın aralıklarını izler. Aynı tablo bölüm temaları için ../react/frame.css'te de
 * vardır: birini değiştiren ötekini de değiştirir.
 */
const INK: readonly (readonly [number, number])[] = [
  [950, 0],
  [900, 2.5],
  [850, 4],
  [800, 6.5],
  [700, 10.5],
  [600, 16],
  [500, 50],
  [400, 57],
  [300, 67],
  [200, 85],
  [100, 97],
  [50, 100],
];

/** Marka skalasının basamakları: vurgu renginin beyaza (artı) ya da siyaha (eksi) doğru karışımı, vurgunun payı */
const BRAND: readonly (readonly [number, number, "white" | "black"])[] = [
  [50, 8, "white"],
  [100, 18, "white"],
  [200, 40, "white"],
  [300, 62, "white"],
  [400, 82, "white"],
  [500, 100, "white"],
  [600, 85, "black"],
  [700, 66, "black"],
  [800, 46, "black"],
];

const paletteCss = (palette: Palette, root: string): string => {
  const [p1, p2, p3, p4, p5] = palette;
  const ink = INK.map(([step, share]) => `--color-ink-${step}:${share === 0 ? p5 : share === 100 ? p1 : `color-mix(in oklab, ${p5} ${100 - share}%, ${p1})`}`);
  const brand = BRAND.map(([step, share, toward]) => `--color-brand-${step}:${share === 100 ? p3 : `color-mix(in oklab, ${p3} ${share}%, ${toward})`}`);
  return `${root}{--pf-p1:${p1};--pf-p2:${p2};--pf-p3:${p3};--pf-p4:${p4};--pf-p5:${p5};${[...ink, ...brand].join(";")}}`;
};

/** Tailwind'in büyük yazı boyutları (rem): başlık ölçeği bunları büyütür. `text-2xl` ve üstü başlıklarda kullanılır */
const LARGE: readonly (readonly [string, number])[] = [
  ["2xl", 1.5],
  ["3xl", 1.875],
  ["4xl", 2.25],
  ["5xl", 3],
  ["6xl", 3.75],
  ["7xl", 4.5],
  ["8xl", 6],
  ["9xl", 8],
];

const RADIUS: Record<Shape, string> = { pill: "9999px", rounded: "0.75rem", square: "0" };

const typeCss = (selector: string, style: TypeStyle, base: TypeStyle): string => {
  const rules: string[] = [];
  if (style.weight && style.weight !== base.weight) rules.push(`font-weight:${style.weight}`);
  if (style.line && style.line !== base.line) rules.push(`line-height:${style.line}`);
  if (style.spacing !== base.spacing) rules.push(`letter-spacing:${style.spacing}em`);
  if (style.transform !== base.transform) rules.push(`text-transform:${style.transform}`);
  return rules.length ? `${selector}{${rules.join(";")}}` : "";
};

/** Tuvalin kendi arayüzü (araç çubukları, tutamaçlar) site stillerinden etkilenmez */
const SITE = ":where(:not([data-pfb-ui] *):not([data-pfb-ui]))";

/**
 * Temanın CSS'i: bir `<style>` ögesinin içeriği. Varsayılan tema boş metin üretir; yalnız değişen bölüm yazılır.
 * Kurallar katmansızdır: Tailwind'in katmanlı yardımcı sınıflarının (`font-bold`, `rounded-full`) üzerine yazar.
 * `stacks`: yazı tiplerinin gerçek `font-family` değerleri (../react/fonts.ts `FONT_STACKS`).
 *
 * `scope` verilirse tema belgenin tamamına değil, o seçicinin içine uygulanır (`.pf-thumb`): düzenleyicinin kabuğu
 * sitenin bloklarını küçük resim olarak çizerken kendi arayüzünü temadan korur. Kapsamlı CSS kök yazı boyutunu
 * değiştirmez (`rem` belgenindir).
 */
export const themeCss = (theme: SiteTheme, stacks: FontStacks = {}, scope?: string): string => {
  const base = DEFAULT_THEME;
  const out: string[] = [];
  const root = scope ?? ":root";
  const inside = scope ? `${scope} ` : "";
  if (theme.palette.some((color, index) => color !== base.palette[index])) out.push(paletteCss(theme.palette, root));
  const vars: string[] = [];
  if (theme.heading.font !== base.heading.font) vars.push(`--font-display:${fontStack(theme.heading.font, stacks)}`);
  if (theme.body.font !== base.body.font) vars.push(`--font-sans:${fontStack(theme.body.font, stacks)}`);
  if (theme.heading.scale !== base.heading.scale) for (const [name, rem] of LARGE) vars.push(`--text-${name}:${Number(((rem * theme.heading.scale) / 100).toFixed(4))}rem`);
  if (vars.length) out.push(`${root}{${vars.join(";")}}`);
  if (theme.body.size !== base.body.size && !scope) out.push(`html{font-size:${theme.body.size}px}`);
  // Kapsamlı kullanım (küçük resimler) düzenleyicinin kendi pencerelerinin içindedir: orada `data-pfb-ui` koruması
  // kuralı tümden kapatırdı. Kapsam zaten yalnız site içeriğini sarar, koruma gerekmez
  out.push(typeCss(scope ? `${scope} :is(h1,h2,h3,h4,h5)` : `${SITE}:is(h1,h2,h3,h4,h5)`, theme.heading, base.heading));
  out.push(typeCss(scope ?? "body", theme.body, base.body));
  const button: string[] = [];
  if (theme.button.shape !== base.button.shape) button.push(`border-radius:${RADIUS[theme.button.shape]}`);
  if (theme.button.weight) button.push(`font-weight:${theme.button.weight}`);
  if (theme.button.spacing !== base.button.spacing) button.push(`letter-spacing:${theme.button.spacing}em`);
  if (theme.button.transform !== base.button.transform) button.push(`text-transform:${theme.button.transform}`);
  if (theme.button.pad !== base.button.pad) button.push(`padding-inline:${Number(((1.25 * theme.button.pad) / 100).toFixed(3))}rem`);
  if (button.length) out.push(`${inside}.pf-btn{${button.join(";")}}`);
  if (theme.form.shape !== base.form.shape) out.push(`${inside}.pf-field{border-radius:${RADIUS[theme.form.shape]}}`);
  return out.filter(Boolean).join("\n");
};
