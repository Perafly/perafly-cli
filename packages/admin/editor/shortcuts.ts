/*
 * Klavye kısayolları. Düzenleyicinin iki belgesi de (kabuk ve tuval) aynı fonksiyonu çağırır: odak hangisindeyse
 * kısayol orada çalışır. Yerinde yazarken (tuvalde bir metnin içinde) tuşlar yazınındır: orayı ./canvas/TextEdit.tsx
 * karşılar ve bu fonksiyona yalnız kaydet ile geri al/yinele ulaşır.
 */
import { BLOCKS } from "@site/blocks";
import { colsOf, moveRect, resizeRect, sameRect, withRect, type GridMode } from "../core/box";
import { newId } from "../core/ids";
import { canPlace, isGridPlace, mobileLayout, pinMobile } from "../core/normalize";
import { ROOT, find, sectionOf, zone } from "../core/tree";
import type { EditorStore } from "./bridge";
import { hasRoom } from "./drop";

/** Yazı yazılan bir yerde mi: orada Sil, oklar ve Esc tarayıcınındır */
const typing = (target: EventTarget | null): boolean => {
  const element = target as HTMLElement | null;
  if (!element || typeof element.closest !== "function") return false;
  return element.isContentEditable || element.closest("input, textarea, select, [contenteditable='true'], [contenteditable='plaintext-only']") !== null;
};

/** Belgeye yazmayan girdi (blok araması): orada geri alma da tarayıcınındır */
const native = (target: EventTarget | null): boolean => {
  const element = target as HTMLElement | null;
  return Boolean(element && typeof element.closest === "function" && element.closest("[data-pfe-native]"));
};

/** Odak bir pencerenin (kit `Modal`) içinde mi: pencere kendi tuşlarını karşılar */
const inModal = (target: EventTarget | null): boolean => {
  const element = target as HTMLElement | null;
  return Boolean(element && typeof element.closest === "function" && element.closest('[aria-modal="true"]'));
};

/** Sayfanın üstünü örten pencereler: açıkken belgeyi değiştiren kısayol çalışmaz */
const MODALS: ReadonlySet<string> = new Set(["add-section", "save-section"]);

/** Seçili bloğun kopyası hemen ardına sığıyor mu */
export const canDuplicate = (store: EditorStore, id: string): boolean => {
  const { doc } = store.getState();
  const found = find(doc, id);
  return found !== null && hasRoom(doc, found.block) && canPlace(doc, BLOCKS, found.block, { ...found.place, index: found.place.index + 1 });
};

export const duplicateBlock = (store: EditorStore, id: string): void => {
  if (canDuplicate(store, id)) store.dispatch({ type: "duplicate", id, ids: newId });
};

/** Bloğun bölümünün katman listesini açar; açıksa kapatır */
export const toggleLayers = (store: EditorStore, id: string): void => {
  const { doc, ui } = store.getState();
  const section = sectionOf(doc, id);
  if (!section) return;
  const open = ui.panel?.kind === "layers" && ui.panel.section === section.id;
  store.dispatch({ type: "panel", panel: open ? null : { kind: "layers", section: section.id } });
};

/**
 * Serbest ızgaradaki bloğu bir hücre kaydırır (`resize`: sağ alt köşesinden bir hücre büyütür ya da küçültür).
 * Blok ızgarada değilse `false`. Telefon görünümünde, yerleşim o ana dek türetiliyorsa önce sabitlenir (`pinMobile`).
 */
export const nudge = (store: EditorStore, id: string, dx: number, dy: number, resize: boolean): boolean => {
  const { doc, ui } = store.getState();
  const found = find(doc, id);
  if (!found || !found.block.box || !isGridPlace(doc, BLOCKS, found.place)) return false;
  const mode: GridMode = ui.device === "mobile" ? "m" : "d";
  const siblings = zone(doc, found.place.parent, found.place.slot);
  const current = mode === "d" ? found.block.box.d : (found.block.box.m ?? mobileLayout(BLOCKS, siblings)[found.place.index]);
  if (!current) return false;
  const next = resize ? resizeRect(current, "se", dx, dy, colsOf(mode)) : moveRect(current, dx, dy, colsOf(mode));
  if (sameRect(next, current)) return true;
  const pinned = mode === "m" ? pinMobile(BLOCKS, siblings) : {};
  store.dispatch({ type: "boxes", boxes: { ...pinned, [id]: withRect(pinned[id] ?? found.block.box, mode, next) }, at: Date.now() });
  return true;
};

const ARROWS: Readonly<Record<string, readonly [number, number]>> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };

/**
 * Tuşu karşılar; karşıladıysa `true` döner (çağıran `preventDefault` yapar).
 *
 *   ⌘/Ctrl+Z geri al · ⇧⌘Z ya da Ctrl+Y yinele · ⌘/Ctrl+S kaydet · ⌘/Ctrl+D çoğalt
 *   Sil / Geri tuşu bloğu siler · Alt+↑/↓ sırasını değiştirir · L katmanları açar
 *   Oklar serbest ızgaradaki bloğu bir hücre kaydırır, ⇧+oklar boyutlandırır
 *   Esc açık paneli kapatır; panel yoksa üst bloğu seçer, kökteyse seçimi kaldırır
 *
 * Bir pencere (bölüm ekle, bölümü kaydet) açıkken yalnız kaydet ve Esc çalışır: pencerenin bir düğmesindeyken Sil
 * alttaki bloğu silmesin, geri al pencerenin gösterdiği bölümü kaldırmasın.
 */
export const handleKey = (event: KeyboardEvent, store: EditorStore, save: () => void): boolean => {
  const mod = event.metaKey || event.ctrlKey;
  const key = event.key.toLowerCase();
  if (mod && key === "s") {
    save();
    return true;
  }
  if (inModal(event.target)) return false;
  const open = store.getState().ui.panel;
  if (open && MODALS.has(open.kind)) {
    if (key !== "escape" || mod) return false;
    store.dispatch({ type: "panel", panel: null });
    return true;
  }
  // Paneldeki girdiler denetimlidir ve her harf belgeye yazılır: geri alma orada da belgenin geçmişinden yürür
  if (!native(event.target)) {
    if (mod && key === "z") {
      store.dispatch({ type: event.shiftKey ? "redo" : "undo" });
      return true;
    }
    if (mod && key === "y") {
      store.dispatch({ type: "redo" });
      return true;
    }
  }
  if (typing(event.target)) return false;
  const { selected, hovered, doc, ui } = store.getState();
  if (key === "escape" && !mod && ui.panel) {
    store.dispatch({ type: "panel", panel: null });
    return true;
  }
  if (key === "l" && !mod && !event.altKey && !event.shiftKey && (selected ?? hovered)) {
    toggleLayers(store, (selected ?? hovered) as string);
    return true;
  }
  if (!selected) return false;
  if (mod && key === "d") {
    duplicateBlock(store, selected);
    return true;
  }
  if (mod) return false;
  const arrow = ARROWS[key];
  if (arrow && !event.altKey) return nudge(store, selected, arrow[0], arrow[1], event.shiftKey);
  if (event.shiftKey) return false;
  if (key === "delete" || key === "backspace") {
    store.dispatch({ type: "remove", id: selected });
    return true;
  }
  if (event.altKey && (key === "arrowup" || key === "arrowdown")) {
    store.dispatch({ type: "shift", id: selected, by: key === "arrowup" ? -1 : 1 });
    return true;
  }
  if (key === "escape") {
    const parent = find(doc, selected)?.place.parent;
    store.dispatch({ type: "select", id: parent && parent !== ROOT ? parent : null });
    return true;
  }
  return false;
};
