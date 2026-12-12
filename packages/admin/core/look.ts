/*
 * Bloğun görünümü: türünden bağımsız, her bloğa verilebilen tasarım ayarları.
 *
 * Bir bloğun `props`'u ne gösterdiğini söyler (başlığın metni, görselin adresi); `look` nasıl durduğunu: zemini,
 * çerçevesi, saydamlığı, dönüşü. Bölümde (kökteki blok) `look` renk temasını ve arka planını taşır: görsel, video ya
 * da hareketli bir desen ("sanat"). Hiçbiri verilmemiş blokta `look` yoktur ve blok yayında hiçbir sarmalayıcı olmadan
 * çizilir (../react/render.tsx).
 *
 * Renkler ya onaltılıktır (`#rrggbb`, `#rrggbbaa`) ya da sitenin beş renkli paletinden bir sıradır (`@1` … `@5`;
 * ./theme.ts): paletten seçilen renk, palet değişince onunla değişir.
 */
import type { UiLang } from "./lang";
import type { ImageValue } from "./types";
import { safeSrc } from "./url";

/**
 * İki dildeki ad. Dışa açılan listeler (`THEMES`, `ARTS`, `FILTERS`) Türkçe adlarıyla bugünkü biçimindedir; düzenleyici
 * aynı listeleri arayüzün dilinde alır: `themes(UI_LANG)`, `arts(UI_LANG)`, `filters(UI_LANG)`.
 */
type Label = Readonly<Record<UiLang, string>>;

/** Karışım kipleri (CSS `mix-blend-mode`) */
export const BLENDS = ["normal", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn", "hard-light", "soft-light", "difference", "exclusion"] as const;
export type Blend = (typeof BLENDS)[number];

const THEME_LIST = [
  { key: "lightest-1", label: { tr: "En açık 1", en: "Lightest 1" } },
  { key: "lightest-2", label: { tr: "En açık 2", en: "Lightest 2" } },
  { key: "light-1", label: { tr: "Açık 1", en: "Light 1" } },
  { key: "light-2", label: { tr: "Açık 2", en: "Light 2" } },
  { key: "bright-1", label: { tr: "Canlı 1", en: "Bright 1" } },
  { key: "bright-2", label: { tr: "Canlı 2", en: "Bright 2" } },
  { key: "dark-1", label: { tr: "Koyu 1", en: "Dark 1" } },
  { key: "dark-2", label: { tr: "Koyu 2", en: "Dark 2" } },
  { key: "darkest-1", label: { tr: "En koyu 1", en: "Darkest 1" } },
  { key: "darkest-2", label: { tr: "En koyu 2", en: "Darkest 2" } },
] as const satisfies readonly { key: string; label: Label }[];

/** Bölüm renk temaları `lang` dilinde */
export const themes = (lang: UiLang) => THEME_LIST.map(({ key, label }) => ({ key, label: label[lang] }));

/** Bölüm renk temaları: paletin en açık renginden en koyusuna. Görünümleri ../react/frame.css'tedir */
export const THEMES = themes("tr");
export type ThemeKey = (typeof THEMES)[number]["key"];

/**
 * Temanın paletten aldığı renkler: zemin, yazı ve vurgu paletin kaçıncı rengi (sıfırdan) ve başlıklar vurgu renginde
 * mi. Sitede bu eşlemi ../react/frame.css'teki `[data-pf-theme]` kuralları uygular (CSS buradan üretilmez);
 * ikisinin aynı kaldığını layout.test.ts denetler. Düzenleyici (Site Stilleri, bölümün "Renkler" sekmesi) temaları
 * bu tabloyla çizer.
 */
export const THEME_PAINT: Readonly<Record<ThemeKey, { bg: number; fg: number; ac: number; heading: boolean }>> = {
  "lightest-1": { bg: 0, fg: 4, ac: 2, heading: false },
  "lightest-2": { bg: 0, fg: 4, ac: 2, heading: true },
  "light-1": { bg: 1, fg: 4, ac: 2, heading: false },
  "light-2": { bg: 1, fg: 4, ac: 2, heading: true },
  "bright-1": { bg: 2, fg: 4, ac: 4, heading: false },
  "bright-2": { bg: 2, fg: 0, ac: 0, heading: false },
  "dark-1": { bg: 3, fg: 0, ac: 2, heading: false },
  "dark-2": { bg: 3, fg: 0, ac: 2, heading: true },
  "darkest-1": { bg: 4, fg: 0, ac: 2, heading: false },
  "darkest-2": { bg: 4, fg: 0, ac: 2, heading: true },
};

const ART_LIST = [
  { key: "aurora", label: { tr: "Kuzey ışığı", en: "Aurora" } },
  { key: "waves", label: { tr: "Dalgalar", en: "Waves" } },
  { key: "grid", label: { tr: "Izgara", en: "Grid" } },
  { key: "dots", label: { tr: "Noktalar", en: "Dots" } },
  { key: "rays", label: { tr: "Işınlar", en: "Rays" } },
  { key: "mesh", label: { tr: "Renk geçişi", en: "Gradient" } },
] as const satisfies readonly { key: string; label: Label }[];

/** Sanat arka planları `lang` dilinde */
export const arts = (lang: UiLang) => ART_LIST.map(({ key, label }) => ({ key, label: label[lang] }));

/**
 * Bölümün sanat arka planları: kendi çizdiğimiz hareketli desenler (../react/backdrop.css). Sıra kalıcı değil,
 * anahtar kalıcıdır: belgede anahtar yazılır.
 */
export const ARTS = arts("tr");
export type ArtKey = (typeof ARTS)[number]["key"];

const FILTER_LIST = [
  { key: "grayscale", label: { tr: "Siyah beyaz", en: "Black and white" } },
  { key: "sepia", label: { tr: "Sepya", en: "Sepia" } },
  { key: "blur", label: { tr: "Bulanık", en: "Blur" } },
  { key: "saturate", label: { tr: "Canlı", en: "Vivid" } },
  { key: "contrast", label: { tr: "Kontrast", en: "Contrast" } },
] as const satisfies readonly { key: string; label: Label }[];

/** Süzgeçler `lang` dilinde */
export const filters = (lang: UiLang) => FILTER_LIST.map(({ key, label }) => ({ key, label: label[lang] }));

/** Arka plan görselinin ya da videosunun süzgeçleri (CSS `filter`) */
export const FILTERS = filters("tr");
export type FilterKey = (typeof FILTERS)[number]["key"];

/** Konum, ölçek ve eğim: hem görünümde hem animasyonda (./motion.ts) aynı alanlar */
export interface Transform {
  /** Derece, −360 … 360 */
  rotate?: number;
  /** Yüzde, 0 … 400; 100 kendi boyu */
  scaleX?: number;
  scaleY?: number;
  /** Piksel, −2000 … 2000 */
  offsetX?: number;
  offsetY?: number;
  /** Derece, −80 … 80 */
  skewX?: number;
  skewY?: number;
}

export interface BlockLook extends Transform {
  /* ─── Öge (bir yuvanın içindeki blok) ─── */
  /** Zemin rengi */
  bg?: string;
  /** Köşe yuvarlaklığı, piksel */
  radius?: number;
  /** İç boşluk, piksel */
  pad?: number;
  /** Çerçeve çizgisi; yoksa çerçeve yok */
  stroke?: "solid" | "dashed";
  strokeColor?: string;
  /** Piksel, 1 … 20 */
  strokeWidth?: number;
  blend?: Exclude<Blend, "normal">;
  /** Arkasındakini bulanıklaştırır (buzlu cam), piksel */
  blur?: number;
  /** Yüzde, 0 … 100 */
  opacity?: number;
  /** Izgara hücresinde dikey hizalama; yoksa üstte */
  valign?: "center" | "bottom";
  /** Sayfa kaydırılırken bölümünün içinde ekrana tutunur */
  pin?: true;
  /* ─── Her blok ─── */
  /** Sitede çizilmez; düzenleyicide katman listesinde durur */
  hidden?: true;
  /* ─── Bölüm (kökteki blok) ─── */
  theme?: ThemeKey;
  /**
   * Arka planın türü: `video` ya da `art` (sanat: hareketli desen). Yoksa arka plan görseldir (`image`, varsa). Video
   * seçiliyken görsel videonun kapağıdır: video yüklenene dek ve hareketi azaltmak isteyen ziyaretçide o görünür.
   */
  media?: "video" | "art";
  /** Arka plan görseli; video arka planda kapak */
  image?: ImageValue;
  /** Görselin odak noktası, yüzde (kırpılırken bu nokta görünür kalır); yoksa orta */
  focalX?: number;
  focalY?: number;
  /**
   * Arka plan videosu: dosya adresi (`/_files/…`, `https://…/x.mp4`, `.webm`). Yalnız `media: "video"` ile. Panel
   * oynatılamayan adresi (YouTube, Vimeo) kabul etmez; öyle bir adres kayıtta durursa sitede yalnız kapak görünür
   * (../react/Backdrop.tsx)
   */
  video?: string;
  /** Sanat arka planının deseni. Yalnız `media: "art"` ile */
  art?: ArtKey;
  /** Desenin iki rengi (renk ya da palet sırası); yoksa bölümün temasından */
  artColor?: string;
  artColor2?: string;
  /** Desenin hızı, yüzde 0 … 200 (0 durgun); yoksa 100 */
  artSpeed?: number;
  /** Desenin ölçeği, yüzde 50 … 200; yoksa 100 */
  artScale?: number;
  /** Görselin ya da videonun süzgeci */
  filter?: FilterKey;
  /** Süzgecin gücü, yüzde 1 … 100; yoksa 100 */
  filterAmount?: number;
  /** Arka planın üstündeki karartma, yüzde */
  overlay?: number;
  /** Arka plan içe çekik (kenarlarda boşluk, yuvarlak köşe); yoksa boydan boya */
  inset?: true;
}

export type LookKey = keyof BlockLook;

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const TOKEN = /^@[1-5]$/;

/** Geçerli bir renk mi: onaltılık ya da palet sırası */
export const isColor = (value: unknown): value is string => typeof value === "string" && (HEX.test(value) || TOKEN.test(value));

/** Palet sırası mı (`@3`) */
export const isToken = (value: string): boolean => TOKEN.test(value);

/** Rengin CSS'teki yazımı: palet sırası, paletin değişkenine çevrilir */
export const colorCss = (value: string): string => (TOKEN.test(value) ? `var(--pf-p${value.slice(1)})` : value);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Sayı, aralığına sıkıştırılmış ve `step`'e yuvarlanmış; etkisiz değer (`neutral`) ve sayı olmayan girdi `undefined` */
export const tuned = (value: unknown, min: number, max: number, neutral: number, step = 1): number | undefined => {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  const rounded = Math.round(Math.min(max, Math.max(min, value)) / step) * step;
  const clean = Number(rounded.toFixed(4));
  return clean === neutral ? undefined : clean;
};

/** Konum, ölçek ve eğim alanları: sınırları ve etkisiz değerleri */
export const TRANSFORM_RANGES = {
  rotate: { min: -360, max: 360, neutral: 0, unit: "°" },
  scaleX: { min: 0, max: 400, neutral: 100, unit: "%" },
  scaleY: { min: 0, max: 400, neutral: 100, unit: "%" },
  offsetX: { min: -2000, max: 2000, neutral: 0, unit: "px" },
  offsetY: { min: -2000, max: 2000, neutral: 0, unit: "px" },
  skewX: { min: -80, max: 80, neutral: 0, unit: "°" },
  skewY: { min: -80, max: 80, neutral: 0, unit: "°" },
} as const satisfies Record<keyof Transform, { min: number; max: number; neutral: number; unit: string }>;

export const TRANSFORM_KEYS = Object.keys(TRANSFORM_RANGES) as (keyof Transform)[];

/** Güvenilmeyen girdiden konum, ölçek ve eğim: yalnız etkisi olan alanlar */
export const normalizeTransform = (raw: Record<string, unknown>): Transform => {
  const out: Transform = {};
  for (const key of TRANSFORM_KEYS) {
    const range = TRANSFORM_RANGES[key];
    const value = tuned(raw[key], range.min, range.max, range.neutral);
    if (value !== undefined) out[key] = value;
  }
  return out;
};

/**
 * Güvenilmeyen girdiden görünüm. `root`: blok bir bölüm mü (kökte mi); bölüm yalnız bölüm ayarlarını, öge yalnız öge
 * ayarlarını taşır. Etkisi olmayan her şey atılır; hiçbir şey kalmadıysa `undefined` döner.
 */
export const normalizeLook = (raw: unknown, root: boolean): BlockLook | undefined => {
  if (!isObject(raw)) return undefined;
  const look: BlockLook = {};
  if (raw.hidden === true) look.hidden = true;
  if (root) {
    if (THEMES.some((theme) => theme.key === raw.theme)) look.theme = raw.theme as ThemeKey;
    const video = raw.media === "video" ? safeSrc(raw.video) : "";
    const art = raw.media === "art" ? ARTS.find((entry) => entry.key === raw.art)?.key : undefined;
    if (video) {
      look.media = "video";
      look.video = video;
    } else if (art) {
      look.media = "art";
      look.art = art;
    }
    const src = isObject(raw.image) ? safeSrc(raw.image.src) : "";
    if (src) {
      const alt = isObject(raw.image) && typeof raw.image.alt === "string" ? raw.image.alt.slice(0, 300) : "";
      look.image = { src, alt };
      const focalX = tuned(raw.focalX, 0, 100, 50);
      const focalY = tuned(raw.focalY, 0, 100, 50);
      if (focalX !== undefined) look.focalX = focalX;
      if (focalY !== undefined) look.focalY = focalY;
    }
    if (art) {
      if (isColor(raw.artColor)) look.artColor = raw.artColor;
      if (isColor(raw.artColor2)) look.artColor2 = raw.artColor2;
      const speed = tuned(raw.artSpeed, 0, 200, 100);
      const scale = tuned(raw.artScale, 50, 200, 100);
      if (speed !== undefined) look.artSpeed = speed;
      if (scale !== undefined) look.artScale = scale;
    }
    // Süzgeç görsel ya da videoyadır; karartma ve içe çekiklik her arka plana
    if ((src && !art) || video) {
      const filter = FILTERS.find((entry) => entry.key === raw.filter)?.key;
      if (filter) {
        look.filter = filter;
        const amount = tuned(raw.filterAmount, 1, 100, 100);
        if (amount !== undefined) look.filterAmount = amount;
      }
    }
    if (src || video || art) {
      const overlay = tuned(raw.overlay, 0, 100, 0);
      if (overlay !== undefined) look.overlay = overlay;
      if (raw.inset === true) look.inset = true;
    }
  } else {
    if (isColor(raw.bg)) look.bg = raw.bg;
    const radius = tuned(raw.radius, 0, 200, 0);
    const pad = tuned(raw.pad, 0, 200, 0);
    if (radius !== undefined) look.radius = radius;
    if (pad !== undefined) look.pad = pad;
    if (raw.stroke === "solid" || raw.stroke === "dashed") {
      look.stroke = raw.stroke;
      if (isColor(raw.strokeColor)) look.strokeColor = raw.strokeColor;
      const width = tuned(raw.strokeWidth, 1, 20, 1);
      if (width !== undefined) look.strokeWidth = width;
    }
    if (raw.blend !== "normal" && BLENDS.some((blend) => blend === raw.blend)) look.blend = raw.blend as Exclude<Blend, "normal">;
    const blur = tuned(raw.blur, 0, 60, 0);
    const opacity = tuned(raw.opacity, 0, 100, 100);
    if (blur !== undefined) look.blur = blur;
    if (opacity !== undefined) look.opacity = opacity;
    Object.assign(look, normalizeTransform(raw));
    if (raw.valign === "center" || raw.valign === "bottom") look.valign = raw.valign;
    if (raw.pin === true) look.pin = true;
  }
  return Object.keys(look).length ? look : undefined;
};

/** Görünümü `patch` ile birleştirir ve temizler. `patch`'te `undefined` olan alan görünümden kalkar */
export const mergeLook = (look: BlockLook | undefined, patch: Partial<BlockLook>, root: boolean): BlockLook | undefined => normalizeLook({ ...look, ...patch }, root);

/** Konum, ölçek ve eğimin CSS'teki yazımı (`transform`); hepsi etkisizse boş metin */
export const transformCss = (state: Transform): string => {
  const parts: string[] = [];
  if (state.offsetX || state.offsetY) parts.push(`translate(${state.offsetX ?? 0}px, ${state.offsetY ?? 0}px)`);
  if (state.rotate) parts.push(`rotate(${state.rotate}deg)`);
  if ((state.scaleX ?? 100) !== 100 || (state.scaleY ?? 100) !== 100) parts.push(`scale(${(state.scaleX ?? 100) / 100}, ${(state.scaleY ?? 100) / 100})`);
  if (state.skewX || state.skewY) parts.push(`skew(${state.skewX ?? 0}deg, ${state.skewY ?? 0}deg)`);
  return parts.join(" ");
};

/** React'in `style` nesnesine verilebilen stil: anahtarlar camelCase, sayılar piksel */
export type Style = Record<string, string | number>;

/** Ögenin görünümünün stili (zemin, çerçeve, saydamlık, dönüşüm, dikey hizalama). Bölüm ayarları burada yoktur */
export const lookStyle = (look: BlockLook): Style => {
  const style: Style = {};
  if (look.bg) style.backgroundColor = colorCss(look.bg);
  if (look.radius) {
    style.borderRadius = look.radius;
    // İçindeki görsel ya da zemin de köşeyle kırpılsın
    style.overflow = "hidden";
  }
  if (look.pad) style.padding = look.pad;
  if (look.stroke) style.border = `${look.strokeWidth ?? 1}px ${look.stroke} ${look.strokeColor ? colorCss(look.strokeColor) : "currentColor"}`;
  if (look.blend) style.mixBlendMode = look.blend;
  if (look.blur) {
    style.backdropFilter = `blur(${look.blur}px)`;
    style.WebkitBackdropFilter = `blur(${look.blur}px)`;
  }
  if (look.opacity !== undefined) style.opacity = look.opacity / 100;
  const transform = transformCss(look);
  if (transform) style.transform = transform;
  if (look.valign) style["--pf-va"] = look.valign === "center" ? "center" : "flex-end";
  return style;
};

/** Arka plan süzgecinin CSS'teki yazımı (`filter`); süzgeç yoksa boş metin */
/** Süzgecin değeri, kayan noktanın artığı olmadan: 1 + 0,36 → "1.36" (1.3599999999999999 değil) */
const decimal = (value: number): number => Math.round(value * 1000) / 1000;

export const filterCss = (look: Pick<BlockLook, "filter" | "filterAmount">): string => {
  if (!look.filter) return "";
  const amount = decimal((look.filterAmount ?? 100) / 100);
  switch (look.filter) {
    case "grayscale":
      return `grayscale(${amount})`;
    case "sepia":
      return `sepia(${amount})`;
    case "blur":
      return `blur(${Math.round(amount * 12)}px)`;
    case "saturate":
      return `saturate(${decimal(1 + amount)})`;
    case "contrast":
      return `contrast(${decimal(1 + amount * 0.6)})`;
  }
};

/** Blok sitede bir sarmalayıcıyla mı çizilir: görünümü ya da animasyonu varsa. Yoksa bloğun HTML'i değişmez */
export const hasLook = (look: BlockLook | undefined): look is BlockLook => look !== undefined && Object.keys(look).length > 0;
