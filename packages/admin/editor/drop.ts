/*
 * Bloğun sayfaya konması: sürükleyip bırakınca ya da "Blok ekle" menüsünde tıklayınca. Kabuk ve tuval aynı
 * fonksiyonları kullanır.
 */
import { BLOCKS } from "@site/blocks";
import type { GridMode } from "../core/box";
import { GRID } from "../core/box";
import { newId } from "../core/ids";
import { canPlace, fitBlock, normalizeProps, sizingOf } from "../core/normalize";
import { ROOT, ROOT_SLOT, contains, find, insert, remove, type Place } from "../core/tree";
import { LIMITS, type Block, type PageDoc } from "../core/types";
import type { Dragged, Drop, EditorStore } from "./bridge";

/**
 * Kökte duramayan bir ögeyi saracak boş bölüm: serbest bölüm (`free`), katalogda yoksa alt alta dizen bölüm
 * (`section`). Serbest bölümde öge, türünün boyutunda, ilk satırda ortada durur. İkisi de yoksa `null`.
 */
export const wrapper = (inner: Block): Block | null => {
  const def = BLOCKS.get("free") ?? BLOCKS.get("section");
  const slot = def?.slots?.[0];
  if (!def || !slot) return null;
  const child: Block = { ...inner };
  if (slot.grid) {
    const size = sizingOf(BLOCKS, inner.type);
    const w = Math.min(size.w, GRID.cols);
    child.box = { d: { x: Math.floor((GRID.cols - w) / 2) + 1, y: 1, w, h: size.h } };
  } else delete child.box;
  return { id: newId(), type: def.type, props: normalizeProps(def, {}), slots: { [slot.name]: [child] } };
};

/** Bloğu bırakma yerine koyar (yeni blok) ya da oraya taşır (sayfadaki blok). Tek geri alma adımıdır */
export const commitDrop = (store: EditorStore, dragged: Dragged, drop: Drop): void => {
  const { doc, ui } = store.getState();
  const { block, moving } = dragged;
  if (!drop.wrap) {
    // Serbest ızgarada blok bırakıldığı hücreye oturur; alt alta dizen yuvada kutusu kalkar
    const mode: GridMode = ui.device === "mobile" ? "m" : "d";
    const fitted = fitBlock(doc, BLOCKS, block, drop.place, drop.at, mode);
    if (moving) store.dispatch({ type: "move", id: moving, place: drop.place, box: fitted.box ?? null });
    else store.dispatch({ type: "insert", block: fitted, place: drop.place });
    return;
  }
  const section = wrapper(block);
  if (!section) return;
  // Sarılan blok bir yuvadan çıkar: kökteki sıra bundan etkilenmez
  store.dispatch({ type: "replace", doc: insert(moving ? remove(doc, moving) : doc, section, drop.place), select: block.id });
};

const count = (block: Block): number => 1 + Object.values(block.slots ?? {}).reduce((total, children) => total + children.reduce((sum, child) => sum + count(child), 0), 0);

/** Belge, `block` eklendikten sonra blok sınırını aşmıyor mu */
export const hasRoom = (doc: PageDoc, block: Block): boolean => doc.blocks.reduce((total, entry) => total + count(entry), 0) + count(block) <= LIMITS.blocks;

/**
 * Tıklanarak eklenen bloğun konacağı yer: seçili bloğun yanına, olmazsa sayfanın sonuna.
 *
 *   - seçili blok bir kapsa ve bloğu kabul eden bir yuvası varsa o yuvanın sonuna;
 *   - değilse seçili bloğun hemen ardına (kendi yuvasında), o olmazsa üst bloklarının ardına;
 *   - hiçbiri olmazsa sayfanın sonuna; öge köke konamayacağı için yeni bir bölümün içinde.
 */
export const clickDrop = (doc: PageDoc, block: Block, selected: string | null): Drop | null => {
  const end: Place = { parent: ROOT, slot: ROOT_SLOT, index: doc.blocks.length };
  let current = selected ? find(doc, selected) : null;
  if (current) {
    for (const slot of BLOCKS.get(current.block.type)?.slots ?? []) {
      const place = { parent: current.block.id, slot: slot.name, index: current.block.slots?.[slot.name]?.length ?? 0 };
      if (canPlace(doc, BLOCKS, block, place)) return { place, wrap: false };
    }
  }
  while (current) {
    const place = { ...current.place, index: current.place.index + 1 };
    if (canPlace(doc, BLOCKS, block, place)) return { place, wrap: false };
    if (current.place.parent === ROOT) {
      // Seçili bölümün ardına, yeni bir bölümün içinde
      const section = wrapper(block);
      return section && canPlace(doc, BLOCKS, section, place) ? { place, wrap: true } : null;
    }
    current = find(doc, current.place.parent);
  }
  if (canPlace(doc, BLOCKS, block, end)) return { place: end, wrap: false };
  const section = wrapper(block);
  return section && canPlace(doc, BLOCKS, section, end) ? { place: end, wrap: true } : null;
};

/**
 * Bir bölümün "Blok ekle" menüsünde tıklanan bloğun konacağı yer:
 *
 *   - seçili blok o bölümün içindeyse onun yanına (`clickDrop`'un kuralıyla), yeter ki bölümün içinde kalsın;
 *   - değilse bölümün bloğu kabul eden ilk yuvasının sonuna (serbest ızgarada ilk boş yere);
 *   - bölümün yuvası yoksa (hazır bölüm) hemen ardına, yeni bir bölümün içinde.
 */
export const sectionDrop = (doc: PageDoc, block: Block, section: string, selected: string | null): Drop | null => {
  const root = doc.blocks.find((entry) => entry.id === section);
  if (!root) return clickDrop(doc, block, selected);
  if (selected && selected !== section && contains(root, selected)) {
    const near = clickDrop(doc, block, selected);
    if (near && !near.wrap && near.place.parent !== ROOT) return near;
  }
  for (const slot of BLOCKS.get(root.type)?.slots ?? []) {
    const place = { parent: root.id, slot: slot.name, index: root.slots?.[slot.name]?.length ?? 0 };
    if (canPlace(doc, BLOCKS, block, place)) return { place, wrap: false };
  }
  const after: Place = { parent: ROOT, slot: ROOT_SLOT, index: doc.blocks.indexOf(root) + 1 };
  if (canPlace(doc, BLOCKS, block, after)) return { place: after, wrap: false };
  const wrapped = wrapper(block);
  return wrapped && canPlace(doc, BLOCKS, wrapped, after) ? { place: after, wrap: true } : null;
};
