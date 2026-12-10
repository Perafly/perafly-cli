/*
 * Görselin tasarım modeli: yerleşim, şekil, efekt, kaplama, köşeler ve kırpma. Görsel bloğu (sitenin kataloğunda,
 * `designPanel: "image"`) bu ayarları taşır; düzenleyicinin görsel paneli (../editor/shell/ImageDesign.tsx) aynı
 * listelerden çizer. Görünümlerin sınıfları ../react/image.css'tedir (`pf-img-`).
 */
import type { ImageValue } from "./types";

/** Yerleşim: panelde soldan sağa bu sırada */
export const FITS = [
  { value: "fit", label: "Sığdır" },
  { value: "fill", label: "Doldur" },
  { value: "shape", label: "Şekil" },
] as const;

/** Şekiller: 100 × 100'lük kutuda çizilmiş yollar; kutuya gerilerek maske olur (`shapeMask`) */
export const SHAPES = [
  { value: "circle", label: "Daire", path: "M50 0A50 50 0 1 1 50 100A50 50 0 1 1 50 0Z" },
  { value: "diamond", label: "Baklava", path: "M50 0L100 50L50 100L0 50Z" },
  { value: "quarter", label: "Çeyrek daire", path: "M0 0A100 100 0 0 1 100 100H0Z" },
  { value: "notch", label: "Çentikli kare", path: "M12 0H88V12H100V88H88V100H12V88H0V12H12Z" },
  { value: "quatrefoil", label: "Dört yaprak", path: "M22.5 22.5A28 28 0 1 1 77.5 22.5A28 28 0 1 1 77.5 77.5A28 28 0 1 1 22.5 77.5A28 28 0 1 1 22.5 22.5Z" },
  { value: "star", label: "Dört köşeli yıldız", path: "M50 0L61 39L100 50L61 61L50 100L39 61L0 50L39 39Z" },
  { value: "triangle", label: "Üçgen", path: "M50 0L100 100H0Z" },
  { value: "stairs", label: "Merdiven", path: "M0 100V75H25V50H50V25H75V0H100V100Z" },
  { value: "octagon", label: "Sekizgen", path: "M29.3 0H70.7L100 29.3V70.7L70.7 100H29.3L0 70.7V29.3Z" },
  { value: "pixel", label: "Piksel daire", path: "M30 0H70V10H90V30H100V70H90V90H70V100H30V90H10V70H0V30H10V10H30Z" },
  { value: "squircle", label: "Yumuşak kare", path: "M50 0C90 0 100 10 100 50C100 90 90 100 50 100C10 100 0 90 0 50C0 10 10 0 50 0Z" },
  { value: "bowtie", label: "Papyon", path: "M0 0L50 32L100 0V100L50 68L0 100Z" },
] as const;

/** Şeklin oranı (en / boy); "Uzat" kapalıyken şeklin kutusu bu orandadır */
export const SHAPE_RATIOS = [
  { value: "1-1", label: "1:1", ratio: 1 },
  { value: "2-3", label: "2:3", ratio: 2 / 3 },
  { value: "3-2", label: "3:2", ratio: 3 / 2 },
] as const;

/** Görsel efektleri: hepsi üzerine gelince çalışır (../../react/image.css) */
export const EFFECTS = [
  { value: "none", label: "Yok", hint: "Efekt yok" },
  { value: "zoom", label: "Yakınlaşma", hint: "Yakınlaşma: üzerine gelince görsel yavaşça büyür" },
  { value: "color", label: "Renklenme", hint: "Renklenme: gri görsel, üzerine gelince renklenir" },
  { value: "focus", label: "Netleşme", hint: "Netleşme: bulanık görsel, üzerine gelince netleşir" },
  { value: "pan", label: "Yavaş kayma", hint: "Yavaş kayma: üzerine gelince görsel yavaşça kayar" },
  { value: "shine", label: "Işık geçişi", hint: "Işık geçişi: üzerine gelince görselin üstünden ışık geçer" },
] as const;

/** Kaplamanın karışım kipi (CSS `mix-blend-mode`) */
export const IMAGE_BLENDS = [
  { value: "normal", label: "Normal" },
  { value: "multiply", label: "Çoğalt" },
  { value: "screen", label: "Ekran" },
  { value: "overlay", label: "Bindirme" },
  { value: "darken", label: "Koyulaştır" },
  { value: "lighten", label: "Açıklaştır" },
  { value: "color", label: "Renk" },
  { value: "luminosity", label: "Parlaklık" },
] as const;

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
