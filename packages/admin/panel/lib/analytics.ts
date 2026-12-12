/*
 * Ölçüm ekranının (../../next/panel/analytics.tsx) saf hesapları: adresteki aralık, önceki döneme göre değişim ve
 * grafiğin ölçeği. Sayılar backend docs/API.md §23.10'un trafik özetindendir.
 *
 * İçinde React, Next.js ve Perafly istemcisi yoktur; testleri ./analytics.test.ts'tedir. Metin üretmez: sayıların
 * biçimi ve sözcükler ekranındır (arayüzün dili).
 */

export type Range = "7d" | "30d" | "90d";

/** Aralık seçicisinin seçenekleri, soldan sağa */
export const RANGES: readonly Range[] = ["7d", "30d", "90d"];

export const DEFAULT_RANGE: Range = "30d";

/** Adresteki `?range=`; tanınmayan ya da verilmeyen değer varsayılandır */
export const rangeOf = (raw: unknown): Range => (typeof raw === "string" && (RANGES as readonly string[]).includes(raw) ? (raw as Range) : DEFAULT_RANGE);

/** Aralığın gün sayısı: "30d" → 30 */
export const rangeDays = (range: Range): number => Number.parseInt(range, 10);

export interface Change {
  /** Yuvarlanmış yüzde sıfırsa `flat` */
  direction: "up" | "down" | "flat";
  /** Değişimin büyüklüğü, tam yüzde olarak (işaretsiz): 0,124 → 12 */
  percent: number;
}

/**
 * Önceki döneme göre değişim. Önceki dönem yoksa (`null`, saklama süresinin dışı) ya da sıfırsa oran tanımsızdır:
 * `null` (ekran "—" yazar). Şimdiki sayı yoksa (ölçülmüyor) da `null`.
 */
export const changeOf = (current: number | null | undefined, previous: number | null | undefined): Change | null => {
  if (typeof current !== "number" || typeof previous !== "number" || !Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null;
  const percent = Math.round(((current - previous) / previous) * 100);
  return { direction: percent > 0 ? "up" : percent < 0 ? "down" : "flat", percent: Math.abs(percent) };
};

/** Adımın "yuvarlak" hâli: 1, 2, 5 × 10ⁿ; birden küçük adım 1'dir (sayılar tamsayıdır) */
const niceStep = (raw: number): number => {
  if (!(raw > 1)) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  for (const multiple of [1, 2, 5, 10]) if (raw <= multiple * power) return multiple * power;
  return 10 * power;
};

export interface Axis {
  /** Eksenin üst sınırı: en büyük değer ya da üstündeki ilk yuvarlak sayı */
  top: number;
  /** Yatay çizgilerin değerleri, aşağıdan yukarı: 0'dan `top`'a */
  ticks: number[];
}

/**
 * Dikey eksen: en büyük değeri kapsayan, `intervals` eşit aralığa bölünen yuvarlak sınır. Bütün değerler sıfırsa da
 * eksen çizilir (0–4): boş dönem düz bir çizgidir.
 */
export const axisOf = (values: readonly number[], intervals = 4): Axis => {
  const max = values.reduce((highest, value) => (Number.isFinite(value) && value > highest ? value : highest), 0);
  const step = niceStep(max / intervals);
  return { top: step * intervals, ticks: Array.from({ length: intervals + 1 }, (_, index) => index * step) };
};

const round = (value: number): number => Math.round(value * 100) / 100;

/** Noktanın yatay yeri: ilk değer solda, sonuncusu sağda; tek değer ortada */
export const xOf = (index: number, count: number, width: number): number => round(count <= 1 ? width / 2 : (index / (count - 1)) * width);

/** Değerin dikey yeri: 0 altta (`height`), `top` üstte (0) */
export const yOf = (value: number, top: number, height: number): number => round(height - (Math.max(0, Math.min(value, top)) / top) * height);

/** Çizginin noktaları (SVG `points`): "x,y x,y …" */
export const linePoints = (values: readonly number[], top: number, width: number, height: number): string =>
  values.map((value, index) => `${xOf(index, values.length, width)},${yOf(value, top, height)}`).join(" ");

/** Çizginin altını dolduran alan (SVG `d`): taban çizgisinden başlar ve ona döner */
export const areaPath = (values: readonly number[], top: number, width: number, height: number): string => {
  if (!values.length) return "";
  const points = values.map((value, index) => `L${xOf(index, values.length, width)},${yOf(value, top, height)}`).join(" ");
  return `M${xOf(0, values.length, width)},${height} ${points} L${xOf(values.length - 1, values.length, width)},${height} Z`;
};

/**
 * Yatay eksende yazılacak günlerin sırası: ilki, sonuncusu ve aralarında eşit aralıklı en çok `count - 2` gün. Bütün
 * günler yazılırsa (90 gün) okunmaz.
 */
export const labelIndexes = (length: number, count = 5): number[] => {
  if (length <= 0) return [];
  if (length <= count) return Array.from({ length }, (_, index) => index);
  const out = new Set<number>();
  for (let step = 0; step < count; step++) out.add(Math.round((step * (length - 1)) / (count - 1)));
  return [...out];
};

/** Dönemde hiç ziyaret var mı: yoksa ekran grafiğin yerine boş durum çizer */
export const hasTraffic = (input: { pageViews: number | null; series: readonly { pageViews: number }[] }): boolean =>
  (input.pageViews ?? 0) > 0 || input.series.some((point) => point.pageViews > 0);
