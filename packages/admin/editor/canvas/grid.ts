/*
 * Serbest ızgaranın pikselleri: hücreden piksele, pikselden hücreye.
 *
 * Kutular hücreyle yazılır (../../core/box.ts); ekranda nerede durdukları tarayıcının çizdiği ızgaradan okunur.
 * `getComputedStyle` bir ızgara kabında sütun ve satır izlerinin piksel boylarını tek tek verir (kendiliğinden eklenen
 * satırlar dahil), aralarındaki boşluğu `column-gap` ve `row-gap`. Satırlar içeriğe göre uzayabildiği için hesap hep
 * bu ölçülerden yapılır, hiçbir boy varsayılmaz.
 *
 * Son satırın altında iz yoktur ama blok oraya sürüklenebilir (bölüm uzar): oradaki hayali satırlar en kısa satır
 * boyundadır, yani sütun genişliği × `--pfg-ratio` (../../react/frame.css).
 */
import { trackAt, type Rect } from "../../core/box";
import type { Box } from "../bridge";
import { escape } from "./dom";

export interface Grid {
  element: HTMLElement;
  /** Izgaranın görünüm alanındaki yeri */
  box: Box;
  /** İzlerin piksel boyları */
  cols: readonly number[];
  rows: readonly number[];
  colGap: number;
  rowGap: number;
  /** Son satırın altındaki hayali satırların boyu */
  rowMin: number;
}

/** Izgarada bir hücre, 1'den */
export interface Cell {
  col: number;
  row: number;
}

const number = (value: string): number => {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** "45.5px 45.5px …" → [45.5, 45.5, …]; ızgara değilse ("none") boş */
const tracks = (value: string): number[] =>
  value
    .trim()
    .split(/\s+/)
    .map((part) => Number.parseFloat(part))
    .filter((size) => Number.isFinite(size));

export const readGrid = (element: HTMLElement): Grid => {
  const style = getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  const cols = tracks(style.gridTemplateColumns);
  const rows = tracks(style.gridTemplateRows);
  const ratio = Number.parseFloat(style.getPropertyValue("--pfg-ratio"));
  return {
    element,
    box: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
    cols,
    rows,
    colGap: number(style.columnGap),
    rowGap: number(style.rowGap),
    rowMin: (cols[0] ?? 0) * (Number.isFinite(ratio) && ratio > 0 ? ratio : 1),
  };
};

/** Noktanın düştüğü hücre. Izgaranın dışındaki nokta en yakın sütuna sayılır; altındaki nokta yeni satırlara */
export const cellAt = (grid: Grid, x: number, y: number): Cell => ({
  col: trackAt(grid.cols, grid.colGap, x - grid.box.left),
  row: trackAt(grid.rows, grid.rowGap, y - grid.box.top, grid.rowMin),
});

/** `start`. izden başlayan `count` izin ızgaranın başından uzaklığı ve boyu; son izin ötesi hayali izlerle sayılır */
const span = (sizes: readonly number[], gap: number, beyond: number, start: number, count: number): { offset: number; size: number } => {
  const at = (index: number): number => (index < sizes.length ? sizes[index] : beyond);
  let offset = 0;
  for (let index = 0; index < start - 1; index++) offset += at(index) + gap;
  let size = 0;
  for (let index = start - 1; index < start - 1 + count; index++) size += at(index) + (index > start - 1 ? gap : 0);
  return { offset, size };
};

/** Bir kutunun ekrandaki dikdörtgeni */
export const cellBox = (grid: Grid, rect: Rect): Box => {
  const x = span(grid.cols, grid.colGap, grid.cols[grid.cols.length - 1] ?? 0, rect.x, rect.w);
  const y = span(grid.rows, grid.rowGap, grid.rowMin, rect.y, rect.h);
  return { left: grid.box.left + x.offset, top: grid.box.top + y.offset, width: x.size, height: y.size };
};

/** Sürüklerken çizilen ızgara: sütun şeritleri (sol, genişlik) ve satır çizgileri, ızgaranın sol üst köşesine göre */
export interface GridLines {
  box: Box;
  cols: readonly (readonly [number, number])[];
  rows: readonly number[];
}

export const gridLines = (grid: Grid): GridLines => {
  const cols: [number, number][] = [];
  let left = 0;
  for (const size of grid.cols) {
    cols.push([left, size]);
    left += size + grid.colGap;
  }
  // Her satırın üst kenarı ve sonuncunun alt kenarı
  const rows: number[] = [];
  let top = 0;
  grid.rows.forEach((size, index) => {
    rows.push(top);
    top += size;
    if (index === grid.rows.length - 1) rows.push(top);
    top += grid.rowGap;
  });
  return { box: grid.box, cols, rows };
};

/** Bir yuvanın ögesi */
export const slotElement = (parent: string, slot: string): HTMLElement | null => document.querySelector<HTMLElement>(`[data-slot="${escape(`${parent}:${slot}`)}"]`);

/** Bloğun kendi serbest ızgarası (bölümün içindeki ızgara); yoksa `null`. Kimliklerde iki nokta olmaz: önek güvenlidir */
export const ownGrid = (id: string): HTMLElement | null => document.querySelector<HTMLElement>(`[data-grid][data-slot^="${escape(`${id}:`)}"]`);
