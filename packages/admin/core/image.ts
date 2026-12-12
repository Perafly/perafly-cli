/*
 * Görselin tasarım modeli: yerleşim, şekil, efekt, kaplama, köşeler ve kırpma. Görsel bloğu (sitenin kataloğunda,
 * `designPanel: "image"`) bu ayarları taşır; düzenleyicinin görsel paneli (../editor/shell/ImageDesign.tsx) aynı
 * listelerden çizer. Görünümlerin sınıfları ../react/image.css'tedir (`pf-img-`).
 */
import type { UiLang } from "./lang";
import type { ImageValue } from "./types";

/*
 * Seçeneklerin adları iki dildedir. Dışa açılan listeler (`FITS`, `SHAPES`, `EFFECTS`, `IMAGE_BLENDS`) Türkçe adlarıyla
 * bugünkü biçimindedir: sitenin blok tanımları onları seçim alanının seçenekleri olarak kullanır. Düzenleyici aynı
 * listeleri arayüzün dilinde alır: `fits(UI_LANG)`, `shapes(UI_LANG)` …
 */

/** İki dildeki ad */
type Label = Readonly<Record<UiLang, string>>;

const FIT_LIST = [
  { value: "fit", label: { tr: "Sığdır", en: "Fit" } },
  { value: "fill", label: { tr: "Doldur", en: "Fill" } },
  { value: "shape", label: { tr: "Şekil", en: "Shape" } },
] as const satisfies readonly { value: string; label: Label }[];

/** Yerleşimler `lang` dilinde: panelde soldan sağa bu sırada */
export const fits = (lang: UiLang) => FIT_LIST.map(({ value, label }) => ({ value, label: label[lang] }));

/** Yerleşim: panelde soldan sağa bu sırada */
export const FITS = fits("tr");

const SHAPE_LIST = [
  { value: "circle", label: { tr: "Daire", en: "Circle" }, path: "M50 0A50 50 0 1 1 50 100A50 50 0 1 1 50 0Z" },
  { value: "diamond", label: { tr: "Baklava", en: "Diamond" }, path: "M50 0L100 50L50 100L0 50Z" },
  { value: "quarter", label: { tr: "Çeyrek daire", en: "Quarter circle" }, path: "M0 0A100 100 0 0 1 100 100H0Z" },
  { value: "notch", label: { tr: "Çentikli kare", en: "Notched square" }, path: "M12 0H88V12H100V88H88V100H12V88H0V12H12Z" },
  { value: "quatrefoil", label: { tr: "Dört yaprak", en: "Four leaves" }, path: "M22.5 22.5A28 28 0 1 1 77.5 22.5A28 28 0 1 1 77.5 77.5A28 28 0 1 1 22.5 77.5A28 28 0 1 1 22.5 22.5Z" },
  { value: "star", label: { tr: "Dört köşeli yıldız", en: "Four-point star" }, path: "M50 0L61 39L100 50L61 61L50 100L39 61L0 50L39 39Z" },
  { value: "triangle", label: { tr: "Üçgen", en: "Triangle" }, path: "M50 0L100 100H0Z" },
  { value: "stairs", label: { tr: "Merdiven", en: "Stairs" }, path: "M0 100V75H25V50H50V25H75V0H100V100Z" },
  { value: "octagon", label: { tr: "Sekizgen", en: "Octagon" }, path: "M29.3 0H70.7L100 29.3V70.7L70.7 100H29.3L0 70.7V29.3Z" },
  { value: "pixel", label: { tr: "Piksel daire", en: "Pixel circle" }, path: "M30 0H70V10H90V30H100V70H90V90H70V100H30V90H10V70H0V30H10V10H30Z" },
  { value: "squircle", label: { tr: "Yumuşak kare", en: "Soft square" }, path: "M50 0C90 0 100 10 100 50C100 90 90 100 50 100C10 100 0 90 0 50C0 10 10 0 50 0Z" },
  { value: "bowtie", label: { tr: "Papyon", en: "Bow tie" }, path: "M0 0L50 32L100 0V100L50 68L0 100Z" },
] as const satisfies readonly { value: string; label: Label; path: string }[];

/** Şekiller `lang` dilinde */
export const shapes = (lang: UiLang) => SHAPE_LIST.map(({ value, label, path }) => ({ value, label: label[lang], path }));

/** Şekiller: 100 × 100'lük kutuda çizilmiş yollar; kutuya gerilerek maske olur (`shapeMask`) */
export const SHAPES = shapes("tr");

/** Şeklin oranı (en / boy); "Uzat" kapalıyken şeklin kutusu bu orandadır */
export const SHAPE_RATIOS = [
  { value: "1-1", label: "1:1", ratio: 1 },
  { value: "2-3", label: "2:3", ratio: 2 / 3 },
  { value: "3-2", label: "3:2", ratio: 3 / 2 },
] as const;

const EFFECT_LIST = [
  { value: "none", label: { tr: "Yok", en: "None" }, hint: { tr: "Efekt yok", en: "No effect" } },
  { value: "zoom", label: { tr: "Yakınlaşma", en: "Zoom" }, hint: { tr: "Yakınlaşma: üzerine gelince görsel yavaşça büyür", en: "Zoom: the image slowly grows on hover" } },
  { value: "color", label: { tr: "Renklenme", en: "Color" }, hint: { tr: "Renklenme: gri görsel, üzerine gelince renklenir", en: "Color: a gray image turns to color on hover" } },
  { value: "focus", label: { tr: "Netleşme", en: "Focus" }, hint: { tr: "Netleşme: bulanık görsel, üzerine gelince netleşir", en: "Focus: a blurred image sharpens on hover" } },
  { value: "pan", label: { tr: "Yavaş kayma", en: "Slow pan" }, hint: { tr: "Yavaş kayma: üzerine gelince görsel yavaşça kayar", en: "Slow pan: the image slowly drifts on hover" } },
  { value: "shine", label: { tr: "Işık geçişi", en: "Shine" }, hint: { tr: "Işık geçişi: üzerine gelince görselin üstünden ışık geçer", en: "Shine: a light sweeps across the image on hover" } },
] as const satisfies readonly { value: string; label: Label; hint: Label }[];

/** Görsel efektleri `lang` dilinde */
export const effects = (lang: UiLang) => EFFECT_LIST.map(({ value, label, hint }) => ({ value, label: label[lang], hint: hint[lang] }));

/** Görsel efektleri: hepsi üzerine gelince çalışır (../../react/image.css) */
export const EFFECTS = effects("tr");

const BLEND_LIST = [
  { value: "normal", label: { tr: "Normal", en: "Normal" } },
  { value: "multiply", label: { tr: "Çoğalt", en: "Multiply" } },
  { value: "screen", label: { tr: "Ekran", en: "Screen" } },
  { value: "overlay", label: { tr: "Bindirme", en: "Overlay" } },
  { value: "darken", label: { tr: "Koyulaştır", en: "Darken" } },
  { value: "lighten", label: { tr: "Açıklaştır", en: "Lighten" } },
  { value: "color", label: { tr: "Renk", en: "Color" } },
  { value: "luminosity", label: { tr: "Parlaklık", en: "Luminosity" } },
] as const satisfies readonly { value: string; label: Label }[];

/** Kaplamanın karışım kipleri `lang` dilinde */
export const imageBlends = (lang: UiLang) => BLEND_LIST.map(({ value, label }) => ({ value, label: label[lang] }));

/** Kaplamanın karışım kipi (CSS `mix-blend-mode`) */
export const IMAGE_BLENDS = imageBlends("tr");

export interface ImageProps {
  image: ImageValue;
  link: string;
  ratio: "auto" | "16-9" | "4-3" | "1-1" | "3-4";
  rounded: boolean;
  caption: string;
  fit: (typeof FITS)[number]["value"];
  shape: (typeof SHAPES)[number]["value"];
  shapeRatio: (typeof SHAPE_RATIOS)[number]["value"];
  stretch: boolean;
  radius: number;
  radii: string;
  effect: (typeof EFFECTS)[number]["value"];
  overlay: string;
  overlayOpacity: number;
  blend: (typeof IMAGE_BLENDS)[number]["value"];
  lightbox: boolean;
  crop: string;
  cropSrc: string;
}

/** Eski görünümün köşesi (px): Tailwind `rounded-2xl` (1rem) */
export const LEGACY_RADIUS = 16;

/** Köşe yarıçapının üst sınırı (px) */
export const MAX_RADIUS = 500;

/** Köşelerin ortak yarıçapı (px): `radius` -1 ise eski davranış, çerçeveli görselde 16 px, çerçevesizde köşesiz */
export const uniformRadius = (radius: number, rounded: boolean): number => (radius >= 0 ? radius : rounded ? LEGACY_RADIUS : 0);

/** `radii`: dört köşe ayrı ayrı (sol üst, sağ üst, sağ alt, sol alt; px). Dört sayı değilse `null`: köşeler eşittir */
export const parseRadii = (value: string): readonly [number, number, number, number] | null => {
  const parts = value.trim().split(/\s+/).map(Number);
  if (parts.length !== 4 || !parts.every((part) => Number.isFinite(part) && part >= 0)) return null;
  const [a, b, c, d] = parts.map((part) => Math.min(MAX_RADIUS, part));
  return [a, b, c, d];
};

/** Kırpma: görselin yüzdesiyle sol, üst, en ve boy; `aspect` kırpılan parçanın piksel oranı (en / boy) */
export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
  aspect: number;
}

/** Kırpılan parçanın en küçük eni ve boyu (görselin yüzdesi) */
export const MIN_CROP = 1;

/**
 * `crop` metni: "sol üst en boy oran"; ilk dördü görselin yüzdesi ("12.5 0 75 100 1.5"). Bozuksa ya da görselin
 * tamamıysa `null`: görsel kırpılmadan çizilir.
 */
export const parseCrop = (value: string): Crop | null => {
  const parts = value.trim().split(/\s+/).map(Number);
  if (parts.length !== 5 || !parts.every((part) => Number.isFinite(part))) return null;
  const [x, y, w, h, aspect] = parts;
  if (x < 0 || y < 0 || w < MIN_CROP || h < MIN_CROP || x + w > 100.01 || y + h > 100.01 || aspect <= 0 || aspect > 100) return null;
  if (x === 0 && y === 0 && w === 100 && h === 100) return null;
  return { x, y, w, h, aspect };
};

const round = (value: number, digits: number): number => Number(value.toFixed(digits));

/** `crop` metni: yüzdeler iki, oran dört basamakla */
export const formatCrop = (crop: Crop): string => `${round(crop.x, 2)} ${round(crop.y, 2)} ${round(crop.w, 2)} ${round(crop.h, 2)} ${round(crop.aspect, 4)}`;

/** Kırpmanın satır içi değişkenleri (../react/image.css `.pf-img-crop`) */
export const cropVars = (crop: Crop): Record<string, string> => ({
  "--pf-cx": String(round(crop.x / 100, 5)),
  "--pf-cy": String(round(crop.y / 100, 5)),
  "--pf-cw": String(round(crop.w / 100, 5)),
  "--pf-ch": String(round(crop.h / 100, 5)),
  "--pf-ca": String(crop.aspect),
});

/** Şeklin CSS maskesi: 100 × 100'lük yolu kutuya geren SVG */
export const shapeMask = (path: string): string =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'><path d='${path}'/></svg>`)}")`;
