/*
 * Düzenleyici durumunun ve sayfa ayarlarının testleri: `npm test`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizePath, pageSettings } from "./page";
import { HISTORY, MERGE_MS, canRedo, canUndo, createStore, initialState, isDirty, reduce, snapshotOf, type Action, type EditorState, type PageSettings } from "./state";
import { ROOT, ROOT_SLOT } from "./tree";
import type { Block, PageDoc } from "./types";

const page: PageSettings = { title: "Deneme", path: "/deneme", description: "", image: { src: "", alt: "" }, noindex: false, hideHeader: false, hideFooter: false };

const block = (id: string, props: Record<string, unknown> = {}, slots?: Record<string, Block[]>): Block => ({ id, type: "note", props, ...(slots ? { slots } : {}) });

const start = (): EditorState => initialState({ v: 1, blocks: [block("aaa", { text: "bir" }), block("bbb", {}, { content: [block("ccc")] })] }, page);

const run = (state: EditorState, ...actions: Action[]): EditorState => actions.reduce(reduce, state);

const ids = (doc: PageDoc): string[] => doc.blocks.map((entry) => entry.id);

const rootAt = (index: number) => ({ parent: ROOT, slot: ROOT_SLOT, index });

/* ─── Durum ─── */

test("eklenen blok seçilir ve işlem geri alınabilir", () => {
  const first = start();
  const next = reduce(first, { type: "insert", block: block("yeni"), place: rootAt(1) });
  assert.deepEqual(ids(next.doc), ["aaa", "yeni", "bbb"]);
  assert.equal(next.selected, "yeni");
  assert.equal(canUndo(next), true);
  assert.equal(isDirty(next), true);
  const undone = reduce(next, { type: "undo" });
  assert.equal(undone.doc, first.doc);
  assert.equal(undone.selected, null);
  assert.equal(isDirty(undone), false);
  assert.equal(canRedo(undone), true);
  const redone = reduce(undone, { type: "redo" });
  assert.equal(redone.doc, next.doc);
  assert.equal(canRedo(redone), false);
});

test("hiçbir şeyi değiştirmeyen eylem durumu ve geçmişi değiştirmez", () => {
  const first = start();
  assert.equal(reduce(first, { type: "remove", id: "yok" }), first);
  assert.equal(reduce(first, { type: "shift", id: "aaa", by: -1 }), first);
  assert.equal(reduce(first, { type: "props", id: "aaa", patch: { text: "bir" }, at: 0 }), first);
  assert.equal(reduce(first, { type: "page", patch: { title: "Deneme" }, at: 0 }), first);
  assert.equal(reduce(first, { type: "undo" }), first);
  assert.equal(reduce(first, { type: "redo" }), first);
  assert.equal(reduce(first, { type: "select", id: "yok" }), first);
});

test("aynı alana art arda yazılanlar tek geri alma adımıdır", () => {
  const first = start();
  const typed = run(
    first,
    { type: "props", id: "aaa", patch: { text: "bir i" }, at: 1000 },
    { type: "props", id: "aaa", patch: { text: "bir ik" }, at: 1200 },
    { type: "props", id: "aaa", patch: { text: "bir iki" }, at: 1900 },
  );
  assert.equal(typed.past.length, 1);
  assert.equal(reduce(typed, { type: "undo" }).doc, first.doc);

  // Ara verince, başka alana geçince ya da seçim değişince yeni adım başlar
  const paused = reduce(typed, { type: "props", id: "aaa", patch: { text: "bir iki üç" }, at: 1900 + MERGE_MS });
  assert.equal(paused.past.length, 2);
  const other = reduce(typed, { type: "props", id: "aaa", patch: { strong: true }, at: 2000 });
  assert.equal(other.past.length, 2);
  const reselected = run(typed, { type: "select", id: "bbb" }, { type: "select", id: "aaa" }, { type: "props", id: "aaa", patch: { text: "x" }, at: 2000 });
  assert.equal(reselected.past.length, 2);
});

test("sayfa ayarları da geçmişe girer", () => {
  const first = start();
  const next = run(first, { type: "page", patch: { title: "Yeni" }, at: 10 }, { type: "page", patch: { title: "Yeni ad" }, at: 20 }, { type: "page", patch: { noindex: true }, at: 30 });
  assert.equal(next.page.title, "Yeni ad");
  assert.equal(next.page.noindex, true);
  assert.equal(next.past.length, 2);
  assert.equal(next.doc, first.doc);
  assert.equal(run(next, { type: "undo" }, { type: "undo" }).page, first.page);
});

test("silinen bloğun seçimi kalkar; geri alınca belge eski hâline döner", () => {
  const selected = reduce(start(), { type: "select", id: "ccc" });
  assert.equal(selected.selected, "ccc");
  const removed = reduce(selected, { type: "remove", id: "bbb" });
  assert.equal(removed.selected, null);
  assert.deepEqual(ids(removed.doc), ["aaa"]);
  assert.equal(reduce(removed, { type: "undo" }).doc, selected.doc);
});

test("çoğaltılan blok seçilir, taşıma ve kaydırma sırayı değiştirir", () => {
  let n = 0;
  const copied = reduce(start(), { type: "duplicate", id: "bbb", ids: () => `kopya${++n}` });
  assert.deepEqual(ids(copied.doc), ["aaa", "bbb", "kopya1"]);
  assert.equal(copied.selected, "kopya1");
  assert.deepEqual(ids(reduce(copied, { type: "shift", id: "kopya1", by: -1 }).doc), ["aaa", "kopya1", "bbb"]);
  assert.deepEqual(ids(reduce(copied, { type: "move", id: "aaa", place: rootAt(3) }).doc), ["bbb", "kopya1", "aaa"]);
});

test("kayıt, gönderilen hâli kaydedilmiş sayar; sonradan yapılan değişiklik kaydedilmemiş kalır", () => {
  const edited = reduce(start(), { type: "props", id: "aaa", patch: { text: "iki" }, at: 0 });
  const sent = snapshotOf(edited);
  const later = reduce(edited, { type: "props", id: "aaa", patch: { text: "üç" }, at: 5000 });
  const saved = reduce(later, { type: "saved", snapshot: sent });
  assert.equal(isDirty(saved), true);
  assert.equal(isDirty(reduce(edited, { type: "saved", snapshot: sent })), false);
  // Kaydedilen hâle geri dönmek "değişiklik yok" demektir
  assert.equal(isDirty(reduce(saved, { type: "undo" })), false);
});

test("geçmiş en çok HISTORY adım tutar", () => {
  let state = start();
  for (let index = 0; index < HISTORY + 20; index++) state = reduce(state, { type: "insert", block: block(`blok${index}`), place: rootAt(0) });
  assert.equal(state.past.length, HISTORY);
});

test("depo dinleyicilere haber verir; hata fırlatan dinleyici düşer", () => {
  const store = createStore(reduce, start());
  let calls = 0;
  let broken = 0;
  store.subscribe(() => {
    broken++;
    throw new Error("ölü çerçeve");
  });
  const stop = store.subscribe(() => void calls++);
  store.dispatch({ type: "select", id: "aaa" });
  store.dispatch({ type: "select", id: "aaa" });
  store.dispatch({ type: "select", id: "bbb" });
  assert.equal(calls, 2);
  assert.equal(broken, 1);
  stop();
  store.dispatch({ type: "select", id: null });
  assert.equal(calls, 2);
  assert.equal(store.getState().selected, null);
});

/* ─── Sayfa ayarları ─── */

test("normalizePath yalnız küçük harf, rakam ve tireden oluşan adresi kabul eder", () => {
  assert.equal(normalizePath("/"), "/");
  assert.equal(normalizePath("/kampanyalar"), "/kampanyalar");
  assert.equal(normalizePath("kampanyalar/"), "/kampanyalar");
  assert.equal(normalizePath(" /kurumsal/ekibimiz "), "/kurumsal/ekibimiz");
  assert.equal(normalizePath("/2026-yaz-kampanyasi"), "/2026-yaz-kampanyasi");
  for (const bad of ["", "//", "/Kampanya", "/kampanya lar", "/çay", "/a/b/c/d", "/a//b", "/-a", "/a-", "/a--b", "/a.html", "/a?b", "/../admin", "/a/%2e%2e", `/${"a".repeat(61)}`, null, 5, undefined]) {
    assert.equal(normalizePath(bad), null, String(bad));
  }
});

test("pageSettings güvenilmeyen girdiyi sayfa ayarlarına çevirir", () => {
  assert.deepEqual(pageSettings({ title: "  Başlık\n", path: " /x ", description: 5, image: { src: "javascript:x", alt: "a" }, noindex: "evet", fazla: 1 }), {
    title: "Başlık",
    path: "/x",
    description: "5",
    image: { src: "", alt: "a" },
    noindex: false,
    hideHeader: false,
    hideFooter: false,
  });
  assert.equal(pageSettings({ hideHeader: true, hideFooter: "evet" }).hideHeader, true);
  assert.equal(pageSettings({ hideHeader: true, hideFooter: "evet" }).hideFooter, false);
  assert.deepEqual(pageSettings(null, page), page);
  assert.deepEqual(pageSettings({ title: null, noindex: true }, page), { ...page, noindex: true });
  assert.equal(pageSettings({ title: "x".repeat(500) }).title.length, 120);
});
