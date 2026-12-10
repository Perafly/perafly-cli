/*
 * Sürüklenen blok nereye bırakılır: imlecin altındaki yuvayı ve o yuvadaki yeri bulur.
 *
 * Tuval blokları ve yuvaları işaretlerinden tanır (../../react/render.tsx): bloğun kökünde `data-b`, yuvanın
 * bloklarını doğrudan içeren ögede `data-slot`, serbest ızgarada ayrıca `data-grid`. İmlecin altından başlayıp dışa
 * doğru her yuvaya sorulur: bu blok buraya konabilir mi (türü, doluluğu, derinliği; ../../core/normalize.ts
 * `canPlace`). İlk "evet" bırakma yeridir. Hiçbiri kabul etmezse ve blok bir ögeyse, sayfanın köküne yeni bir bölümün
 * içinde konur (`wrap`).
 *
 * İki tür yer vardır:
 *   - alt alta (ya da yan yana) dizen yuvada iki blok arasındaki çizgi (boş yuvada yuvanın kendisi);
 *   - serbest ızgarada hücreler: blok o görünümdeki boyutuyla, imlecin hücresi üst kenarının ortasında olacak biçimde
 *     konur. Izgaralı bir bölümün kenar boşluğu da o ızgaradır: imleç hücrelerin dışındaysa en yakın hücreye sayılır.
 */
import { BLOCKS } from "@site/blocks";
import { GRID, clampRect, colsOf, type GridMode, type Rect } from "../../core/box";
import { canPlace, sizingOf } from "../../core/normalize";
import { ROOT, ROOT_SLOT, zone as zoneBlocks, type Place } from "../../core/tree";
import type { Block, PageDoc } from "../../core/types";
import type { Box } from "../bridge";
import { wrapper } from "../drop";
import { escape, pageAt, parseZone } from "./dom";
import { cellAt, cellBox, ownGrid, readGrid } from "./grid";

export type { Box };

export interface Target {
  place: Place;
  wrap: boolean;
  /** Dolu yuvada iki blok arasındaki çizgi (yatay ya da dikey), boş yuvada yuvanın kutusu, ızgarada hücreler */
  kind: "row" | "column" | "box" | "cell";
  /** Çizginin ya da kutunun yeri, görünüm alanı koordinatlarıyla */
  box: Box;
  /** Izgarada bloğun konacağı hücreler (o anki cihaz görünümünün ızgarasında) */
  at?: Rect;
}

const ZONE = "[data-slot]";
const BLOCK = "[data-b]";

/** Bloğun sayfadaki ögesi */
export const blockElement = (id: string): HTMLElement | null => document.querySelector<HTMLElement>(`[data-b="${escape(id)}"]`);

/** İmlecin altındaki en içteki blok */
export const blockAt = (target: EventTarget | null): string | null => {
  const element = target as Element | null;
  if (!element || typeof element.closest !== "function") return null;
  return element.closest<HTMLElement>(BLOCK)?.dataset.b ?? null;
};

/** Yuvanın kendi blokları: içteki yuvaların blokları sayılmaz */
const childrenOf = (zone: Element): HTMLElement[] => Array.from(zone.querySelectorAll<HTMLElement>(BLOCK)).filter((element) => element.parentElement?.closest(ZONE) === zone);

const distance = (rect: DOMRect, x: number, y: number): number => Math.hypot(Math.max(rect.left - x, 0, x - rect.right), Math.max(rect.top - y, 0, y - rect.bottom));

/** İki kutu yan yana mı: düşeyde büyük ölçüde örtüşür, yatayda ayrıktır */
const sideBySide = (a: DOMRect, b: DOMRect): boolean => {
  const overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return overlap > Math.min(a.height, b.height) * 0.5 && (a.right <= b.left + 1 || b.right <= a.left + 1);
};

/** Yuvanın içinde imlece en yakın bloğun önü ya da arkası */
const within = (doc: PageDoc, zone: Element, x: number, y: number): Omit<Target, "wrap"> | null => {
  const parsed = parseZone(zone);
  if (!parsed) return null;
  const blocks = zoneBlocks(doc, parsed.parent, parsed.slot);
  const items = childrenOf(zone)
    .map((element) => ({ rect: element.getBoundingClientRect(), index: blocks.findIndex((block) => block.id === element.dataset.b) }))
    .filter((item) => item.index >= 0 && item.rect.width + item.rect.height > 0);
  if (!items.length) {
    const rect = zone.getBoundingClientRect();
    return { place: { ...parsed, index: 0 }, kind: "box", box: { left: rect.left, top: rect.top, width: rect.width, height: rect.height } };
  }
  let nearest = items[0];
  let best = Infinity;
  for (const item of items) {
    const far = distance(item.rect, x, y);
    if (far < best) {
      best = far;
      nearest = item;
    }
  }
  const rect = nearest.rect;
  const inRow = items.some((item) => item !== nearest && sideBySide(item.rect, rect));
  const after = inRow ? x > rect.left + rect.width / 2 : y > rect.top + rect.height / 2;
  const index = nearest.index + (after ? 1 : 0);
  // Çizgi iki bloğun arasındaki boşluğun ortasına düşer; uçta bloğun kenarına
  const neighbor = items.find((item) => item.index === (after ? nearest.index + 1 : nearest.index - 1));
  if (inRow) {
    const edge = after ? rect.right : rect.left;
    const other = neighbor && sideBySide(neighbor.rect, rect) ? (after ? neighbor.rect.left : neighbor.rect.right) : edge;
    return { place: { ...parsed, index }, kind: "column", box: { left: (edge + other) / 2, top: rect.top, width: 0, height: rect.height } };
  }
  const edge = after ? rect.bottom : rect.top;
  const other = neighbor && !sideBySide(neighbor.rect, rect) ? (after ? neighbor.rect.top : neighbor.rect.bottom) : edge;
  return { place: { ...parsed, index }, kind: "row", box: { left: rect.left, top: (edge + other) / 2, width: rect.width, height: 0 } };
};

/**
 * Bloğun ızgaraya konduğundaki boyutu, o görünümde: varsa kendi kutusununki, yeni blokta türününki. Telefonda elle
 * yerleştirilmemiş blok tam genişlikte tek satırdır; kutusunu dolduran blok (görsel) en-boy oranını korur
 * (../../core/box.ts `mobileRects` ile aynı kural).
 */
const landingSize = (block: Block, mode: GridMode): { w: number; h: number } => {
  const sizing = sizingOf(BLOCKS, block.type);
  const d = block.box?.d ?? sizing;
  if (mode === "d") return { w: d.w, h: d.h };
  if (block.box?.m) return { w: block.box.m.w, h: block.box.m.h };
  const h = sizing.fill ? Math.max(1, Math.min(GRID.span, Math.round((d.h * GRID.mobileCols) / d.w))) : 1;
  return { w: GRID.mobileCols, h };
};

/** Izgarada bloğun konacağı hücreler: imlecin hücresi kutunun üst kenarının ortasında; yuvanın sonuna eklenir */
const cells = (doc: PageDoc, zone: HTMLElement, x: number, y: number, block: Block, mode: GridMode): Omit<Target, "wrap"> | null => {
  const parsed = parseZone(zone);
  if (!parsed) return null;
  const grid = readGrid(zone);
  if (!grid.cols.length) return null;
  const size = landingSize(block, mode);
  const cell = cellAt(grid, x, y);
  const at = clampRect({ x: cell.col - Math.floor((size.w - 1) / 2), y: cell.row, w: size.w, h: size.h }, colsOf(mode));
  return { place: { ...parsed, index: zoneBlocks(doc, parsed.parent, parsed.slot).length }, kind: "cell", box: cellBox(grid, at), at };
};

/**
 * Noktanın altındaki yuvalar, içten dışa. Kendi serbest ızgarası olan bir blok (serbest bölüm), imleç ızgaranın
 * hücrelerinde değil kenar boşluğundaysa da o ızgara olarak sayılır.
 */
const zonesAt = (hit: Element | null): HTMLElement[] => {
  const out: HTMLElement[] = [];
  for (let element = hit; element; element = element.parentElement) {
    if (element instanceof HTMLElement && element.hasAttribute("data-slot") && !out.includes(element)) out.push(element);
    const id = element.getAttribute("data-b");
    const grid = id ? ownGrid(id) : null;
    if (grid && !out.includes(grid)) out.push(grid);
  }
  return out;
};

/**
 * `block`, görünüm alanının (`x`, `y`) noktasına bırakılırsa nereye gider. `moving`: taşınan bloğun kimliği (yeni
 * blokta `null`); `mode`: ızgarada hangi görünümün hücreleri (tuvalin o anki cihazı).
 */
export const locate = (doc: PageDoc, x: number, y: number, block: Block, moving: string | null, mode: GridMode): Target | null => {
  const own = moving ? blockElement(moving) : null;
  const attempt = (zone: HTMLElement, candidate: Block, wrap: boolean): Target | null => {
    // Blok kendi içine bırakılamaz
    if (own && own.contains(zone)) return null;
    const target = zone.hasAttribute("data-grid") ? cells(doc, zone, x, y, candidate, mode) : within(doc, zone, x, y);
    return target && canPlace(doc, BLOCKS, candidate, target.place, wrap ? undefined : (moving ?? undefined)) ? { ...target, wrap } : null;
  };
  for (const zone of zonesAt(pageAt(x, y))) {
    const target = attempt(zone, block, false);
    if (target) return target;
  }
  const root = document.querySelector<HTMLElement>(`[data-slot="${ROOT}:${ROOT_SLOT}"]`);
  if (!root) return null;
  const direct = attempt(root, block, false);
  if (direct) return direct;
  const section = wrapper(block);
  return section ? attempt(root, section, true) : null;
};
