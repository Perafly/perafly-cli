/*
 * Tuvaldeki sürüklemeler: ne sürükleniyor, imleç nerede ve her karede belgeye ne yazılıyor.
 *
 *   move     sayfadaki bir blok. Serbest ızgaradaysa ve imleç kendi ızgarasındaysa (`inSource`) blok ızgarada canlı
 *            taşınır (`boxes` eylemi). İmleç oradan çıkınca ya da blok alt alta dizen bir yuvadansa başka bir yere
 *            bırakılacaktır: ızgarada yapılan değişiklik geri alınır, bırakma yeri gösterilir, bırakınca taşınır.
 *   resize   seçili bloğun tutamaçlarından biri: blok kendi ızgarasında boyutlanır.
 *   rows     serbest bölümün sağ alt köşesindeki tutamaç: bölümün en az satır sayısı (`rows`).
 *   palette  kabuktaki "Blok ekle" menüsünden gelen yeni blok: yalnız bırakma yeri gösterilir, ekleme kabuğundur.
 *
 * Izgaradaki her sürükleme ve satır sürüklemesi bir `gesture` kimliği taşır: başından sonuna kadar yazılan bütün kutular
 * ya da satır sayıları tek geri alma adımıdır (../../core/state.ts). Esc ya da ızgaradan çıkış o adımı `undo` ile
 * geri alır.
 *
 * Telefon görünümünde ızgaranın yerleşimi o ana dek masaüstünden türetiliyorsa, ilk değişiklik türetilen yerleri
 * sabitler (`pinMobile`): ../shortcuts.ts `nudge` ile aynı kural.
 */
import { BLOCKS } from "@site/blocks";
import { colsOf, lastRow, moveRect, resizeRect, sameRect, withRect, type GridMode, type Handle, type Rect } from "../../core/box";
import { newId } from "../../core/ids";
import { isGridPlace, mobileLayout, pinMobile } from "../../core/normalize";
import { find, zone } from "../../core/tree";
import type { Block, PageDoc } from "../../core/types";
import type { Dragged, EditorStore, Point } from "../bridge";
import { boxOf } from "./dom";
import { cellAt, ownGrid, readGrid, slotElement, type Cell } from "./grid";
import { blockElement, locate, type Target } from "./locate";

/** Taşınan bloğun ızgarası: sürüklemenin başındaki kutusu, imlecin o anki hücresi ve ızgaranın satır sayısı */
export interface Source {
  parent: string;
  slot: string;
  mode: GridMode;
  start: Rect;
  cell: Cell;
  rows: number;
}

export interface MoveDrag {
  kind: "move";
  dragged: Dragged & { moving: string };
  point: Point;
  /** Blok serbest bir ızgaradaysa; alt alta dizen yuvadan geliyorsa `null` */
  source: Source | null;
  /** İmleç kaynağın ızgarasında (`inSource`): blok ızgarada canlı taşınıyor */
  inGrid: boolean;
  gesture: string;
  /** Bu `gesture` belgeyi değiştirdi (geri alınacak bir adım var) */
  changed: boolean;
  target: Target | null;
}

export interface ResizeDrag {
  kind: "resize";
  id: string;
  handle: Handle;
  point: Point;
  source: Source;
  gesture: string;
  changed: boolean;
}

export interface RowsDrag {
  kind: "rows";
  /** Serbest bölüm */
  id: string;
  point: Point;
  /** Sürüklemenin başındaki satır sayısı (ızgaranın gerçekte çizdiği) ve imlecin satırı */
  start: number;
  row: number;
  /** En az: blokların kapladığı son satır */
  min: number;
  gesture: string;
  changed: boolean;
}

export interface PaletteDrag {
  kind: "palette";
  dragged: Dragged;
  /** Tuvalin dışındaysa `null` */
  point: Point | null;
  target: Target | null;
}

export type Dragging = MoveDrag | ResizeDrag | RowsDrag | PaletteDrag;

/** Satır sayısının sınırları (serbest bölümün `rows` alanı) */
export const ROWS = { min: 1, max: 200 } as const;

/**
 * Taşınan blok ızgarayı en çok kaç satır büyütür: imlecin satırı, sürüklemenin başındaki satır sayısını bundan çok
 * geçince imleç kaynaktan çıkmış sayılır (aşağıdaki bölüme taşınır). Boyutlandırmada sınır yoktur
 */
const GROW = 4;

/** Serbest bölümün satır sayısının alt sınırı: görünen blokların masaüstünde kapladığı son satır */
export const minRows = (section: Block): number =>
  Math.max(ROWS.min, lastRow(Object.values(section.slots ?? {}).flatMap((children) => children.flatMap((child) => (child.box && !child.look?.hidden ? [child.box.d] : [])))));

const modeOf = (store: EditorStore): GridMode => (store.getState().ui.device === "mobile" ? "m" : "d");

/** Bloğun o görünümdeki kutusu: telefonda elle verilmemişse türetilmiş olanı */
const rectIn = (doc: PageDoc, id: string, mode: GridMode): Rect | null => {
  const found = find(doc, id);
  const box = found?.block.box;
  if (!found || !box) return null;
  return mode === "d" ? box.d : (box.m ?? mobileLayout(BLOCKS, zone(doc, found.place.parent, found.place.slot))[found.place.index] ?? null);
};

/** Bloğun ızgarası ve imlecin bu andaki hücresi; blok serbest ızgarada değilse `null` */
const sourceOf = (store: EditorStore, id: string, point: Point): Source | null => {
  const { doc } = store.getState();
  const found = find(doc, id);
  if (!found || !isGridPlace(doc, BLOCKS, found.place)) return null;
  const mode = modeOf(store);
  const start = rectIn(doc, id, mode);
  const element = slotElement(found.place.parent, found.place.slot);
  if (!start || !element) return null;
  const grid = readGrid(element);
  return { parent: found.place.parent, slot: found.place.slot, mode, start, cell: cellAt(grid, point.x, point.y), rows: grid.rows.length };
};

/** Sayfadaki bloğun sürüklenmesi başlar; `point` imlecin basıldığı yer */
export const startMove = (store: EditorStore, block: Block, label: string, point: Point): MoveDrag => {
  const source = sourceOf(store, block.id, point);
  return { kind: "move", dragged: { block, moving: block.id, label }, point, source, inGrid: source !== null, gesture: newId(), changed: false, target: null };
};

/** Tutamaçtan boyutlandırma başlar; blok serbest ızgarada değilse `null` */
export const startResize = (store: EditorStore, id: string, handle: Handle, point: Point): ResizeDrag | null => {
  const source = sourceOf(store, id, point);
  return source ? { kind: "resize", id, handle, point, source, gesture: newId(), changed: false } : null;
};

/** Serbest bölümün satır sayısı sürüklenmeye başlar */
export const startRows = (store: EditorStore, id: string, point: Point): RowsDrag | null => {
  const { doc } = store.getState();
  const section = find(doc, id)?.block;
  const element = ownGrid(id);
  if (!section || !element) return null;
  const grid = readGrid(element);
  return { kind: "rows", id, point, start: grid.rows.length, row: cellAt(grid, point.x, point.y).row, min: minRows(section), gesture: newId(), changed: false };
};

/** Kutuyu belgeye yazar (değiştiyse): telefonda ilk değişiklik türetilen yerleri de sabitler */
const applyRect = (store: EditorStore, id: string, mode: GridMode, next: Rect, gesture: string): boolean => {
  const { doc } = store.getState();
  const found = find(doc, id);
  const box = found?.block.box;
  const current = rectIn(doc, id, mode);
  if (!found || !box || (current && sameRect(current, next))) return false;
  const pinned = mode === "m" ? pinMobile(BLOCKS, zone(doc, found.place.parent, found.place.slot)) : {};
  store.dispatch({ type: "boxes", boxes: { ...pinned, [id]: withRect(pinned[id] ?? box, mode, next) }, at: Date.now(), gesture });
  return true;
};

/**
 * İmleç kaynağın ızgarasında mı. Yanlara ve yukarı: kaynağın bölümünün (bölümü yoksa ızgaranın) dikdörtgeni; bölümün
 * iç boşluğu da ızgaraya sayılır. Aşağı: bölüm blokla birlikte büyüyüp imlecin altına kaydığından dikdörtgen değil,
 * satır sayılır. İmlecin satırı sürüklemenin başındaki satır sayısını `GROW`'dan çok geçmedikçe imleç ızgaradadır
 */
const inSource = (source: Source, point: Point): boolean => {
  const element = slotElement(source.parent, source.slot);
  const area = boxOf(blockElement(source.parent)) ?? boxOf(element);
  if (!element || !area || point.x < area.left || point.x > area.left + area.width || point.y < area.top) return false;
  return cellAt(readGrid(element), point.x, point.y).row <= source.rows + GROW;
};

/** İmlecin kaynağın ızgarasındaki hücresinin, başlangıca göre kayması */
const delta = (source: Source, point: Point): { dx: number; dy: number } | null => {
  const element = slotElement(source.parent, source.slot);
  if (!element) return null;
  const cell = cellAt(readGrid(element), point.x, point.y);
  return { dx: cell.col - source.cell.col, dy: cell.row - source.cell.row };
};

/**
 * Sürüklemenin bir adımı: imlecin son yerine göre belgeyi günceller (ızgarada) ya da bırakma yerini bulur. Her karede
 * çağrılır (imleç durduğu hâlde sayfa kayabilir) ve bırakmadan hemen önce bir kez daha.
 */
export const step = (store: EditorStore, drag: Dragging): void => {
  const { doc } = store.getState();
  switch (drag.kind) {
    case "palette":
      drag.target = drag.point ? locate(doc, drag.point.x, drag.point.y, drag.dragged.block, null, modeOf(store)) : null;
      return;
    case "rows": {
      const element = ownGrid(drag.id);
      if (!element) return;
      const row = cellAt(readGrid(element), drag.point.x, drag.point.y).row;
      const rows = Math.max(drag.min, Math.min(ROWS.max, drag.start + row - drag.row));
      const current = find(doc, drag.id)?.block.props.rows;
      // Henüz kımıldamamış tutamaç, belgedeki küçük değeri (bloklar zaten daha aşağıdaysa) kendiliğinden büyütmez
      if (rows === current || (!drag.changed && row === drag.row)) return;
      store.dispatch({ type: "props", id: drag.id, patch: { rows }, at: Date.now(), gesture: drag.gesture });
      drag.changed = true;
      return;
    }
    case "resize": {
      const moved = delta(drag.source, drag.point);
      if (!moved) return;
      const next = resizeRect(drag.source.start, drag.handle, moved.dx, moved.dy, colsOf(drag.source.mode));
      if (applyRect(store, drag.id, drag.source.mode, next, drag.gesture)) drag.changed = true;
      return;
    }
    case "move": {
      const { source, point } = drag;
      const id = drag.dragged.moving;
      if (source && inSource(source, point)) {
        if (!drag.inGrid) {
          // Izgaraya geri döndü: blok yeniden ızgarada taşınır, yeni bir adımla
          drag.inGrid = true;
          drag.gesture = newId();
          drag.changed = false;
          blockElement(id)?.removeAttribute("data-pfb-dragging");
        }
        drag.target = null;
        const moved = delta(source, point);
        if (moved && applyRect(store, id, source.mode, moveRect(source.start, moved.dx, moved.dy, colsOf(source.mode)), drag.gesture)) drag.changed = true;
        return;
      }
      if (drag.inGrid) {
        // Izgaradan çıktı: ızgaradaki değişiklik geri alınır (ızgara gerçek boyuna döner), blok bırakılacağı yere gider
        if (drag.changed) store.dispatch({ type: "undo" });
        drag.inGrid = false;
        drag.changed = false;
      }
      blockElement(id)?.setAttribute("data-pfb-dragging", "");
      drag.target = locate(store.getState().doc, point.x, point.y, drag.dragged.block, id, modeOf(store));
      return;
    }
  }
};

/** Esc: sürüklemenin belgeye yazdıkları geri alınır */
export const cancel = (store: EditorStore, drag: Dragging): void => {
  if (drag.kind !== "palette" && drag.changed) store.dispatch({ type: "undo" });
};

/** Sürükleme bitti ya da kesildi: taşınan bloğun soluk işareti kalkar */
export const release = (drag: Dragging): void => {
  if (drag.kind === "move") blockElement(drag.dragged.moving)?.removeAttribute("data-pfb-dragging");
};
