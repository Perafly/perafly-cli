/* Sayfalar ekranındaki menü düzenlemesinin testleri (./navEdit.ts): `npm test`. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { NAV_LIMITS, normalizeNav, type NavEntry, type NavItem, type SiteNav } from "../../core/nav";
import { appendItem, keyAt, lineAt, moveNav, navKeys, relocate, replaceAt, spotOf, stepTarget, targetAt, type NavRowBox, type NavSource, type NavTarget } from "./navEdit";

const page = (path: string): NavItem => ({ kind: "page", path });
const link = (label: string, href = "https://ornek.com"): NavItem => ({ kind: "link", label, href });
const folder = (label: string, ...items: NavItem[]): NavItem => ({ kind: "folder", label, items: items.filter((item): item is NavEntry => item.kind !== "folder") });
const nav = (...main: NavItem[]): SiteNav => ({ v: 1, main, titles: { "/": "Ana Sayfa" } });
const menu = (from: SiteNav, folderIndex: number | null, index: number): NavSource => {
  const at = { folder: folderIndex, index };
  return { from: "menu", at, key: keyAt(from, at) ?? "" };
};
const slot = (folderIndex: number | null, index: number): NavTarget => ({ to: "menu", slot: { folder: folderIndex, index } });
/** Menünün kısa yazımı: "/a [K: /b, Bağ] /c" */
const show = (value: SiteNav): string =>
  value.main
    .map((item) => (item.kind === "folder" ? `[${item.label}: ${item.items.map((child) => (child.kind === "page" ? child.path : child.label)).join(", ")}]` : item.kind === "page" ? item.path : item.label))
    .join(" ");
/** Kurulan menü normalizeNav'dan değişmeden geçer */
const stable = (value: SiteNav) => assert.equal(JSON.stringify(normalizeNav(value)), JSON.stringify(value));

const base = nav(page("/"), page("/a"), folder("K", page("/b"), link("Bağ")), page("/c"));

test("aynı listede taşıma: aşağı taşırken sıra bir kayar, yerinde bırakmak değişiklik değildir", () => {
  assert.equal(show(moveNav(base, menu(base, null, 0), slot(null, 2))?.nav ?? base), "/a / [K: /b, Bağ] /c");
  assert.equal(show(moveNav(base, menu(base, null, 3), slot(null, 0))?.nav ?? base), "/c / /a [K: /b, Bağ]");
  assert.equal(moveNav(base, menu(base, null, 1), slot(null, 1)), null);
  assert.equal(moveNav(base, menu(base, null, 1), slot(null, 2)), null);
  assert.equal(show(moveNav(base, menu(base, 2, 1), slot(2, 0))?.nav ?? base), "/ /a [K: Bağ, /b] /c");
});

test("açılır menüye girip çıkma; açılır menünün içine açılır menü girmez", () => {
  const into = moveNav(base, menu(base, null, 1), { to: "menu", slot: { folder: 2, index: 2 }, into: true });
  assert.equal(show(into?.nav ?? base), "/ [K: /b, Bağ, /a] /c");
  assert.deepEqual(into?.at, { folder: 1, index: 2 });
  if (into) stable(into.nav);
  const out = moveNav(base, menu(base, 2, 0), slot(null, 4));
  assert.equal(show(out?.nav ?? base), "/ /a [K: Bağ] /c /b");
  const nested = nav(folder("A"), folder("B"));
  assert.equal(moveNav(nested, menu(nested, null, 0), slot(1, 0)), null);
});

test("menüden çıkma yalnız sayfaya; menüye giren sayfa bir kez durur", () => {
  const out = moveNav(base, menu(base, 2, 0), { to: "out" });
  assert.equal(show(out?.nav ?? base), "/ /a [K: Bağ] /c");
  assert.equal(out?.at, null);
  assert.equal(moveNav(base, menu(base, 2, 1), { to: "out" }), null);
  assert.equal(moveNav(base, menu(base, null, 2), { to: "out" }), null);
  const added = moveNav(base, { from: "out", path: "/d" }, slot(2, 0));
  assert.equal(show(added?.nav ?? base), "/ /a [K: /d, /b, Bağ] /c");
  assert.equal(moveNav(base, { from: "out", path: "/a" }, slot(null, 0)), null);
});

test("sınırlar: dolu ana menüye ve dolu açılır menüye yeni satır girmez, kendi içinde sıralanır", () => {
  const full = nav(...Array.from({ length: NAV_LIMITS.items - 1 }, (_, index) => page(`/p${index}`)), folder("K", page("/x")));
  assert.equal(moveNav(full, { from: "out", path: "/y" }, slot(null, 0)), null);
  assert.equal(moveNav(full, menu(full, NAV_LIMITS.items - 1, 0), slot(null, 0)), null);
  assert.equal(show(moveNav(full, menu(full, null, 0), slot(null, 2))?.nav ?? full).split(" ").slice(0, 2).join(" "), "/p1 /p0");
  assert.ok(moveNav(full, menu(full, null, 0), slot(NAV_LIMITS.items - 1, 0)));
  const crowded = nav(folder("K", ...Array.from({ length: NAV_LIMITS.folder }, (_, index) => page(`/k${index}`))), page("/z"));
  assert.equal(moveNav(crowded, menu(crowded, null, 1), slot(0, 0)), null);
  assert.equal(appendItem(full, link("Yeni")), null);
  assert.equal(appendItem(base, page("/a")), null);
});

test("anahtarlar: aynı içerikli satırlar ayrılır, taşınınca satır yeniden bulunur", () => {
  const twins = nav(link("Bağ"), link("Bağ"), page("/a"));
  const keys = navKeys(twins);
  assert.equal(new Set(keys.main).size, 3);
  assert.deepEqual(spotOf(twins, keys.main[1]), { folder: null, index: 1 });
  const source = menu(base, null, 3);
  const moved = moveNav(base, menu(base, null, 0), slot(null, 2));
  assert.deepEqual(moved && relocate(moved.nav, source), { ...source, at: { folder: null, index: 3 } });
  assert.equal(relocate(base, { from: "out", path: "/a" }), null);
});

test("klavye: görünüş sırasıyla bir adım, açılır menünün içinden geçer, sonunda menünün dışı", () => {
  const steps: string[] = [];
  let current = base;
  let source: NavSource = menu(base, null, 1);
  for (;;) {
    const target = stepTarget(current, source, 1, true);
    const moved = target && moveNav(current, source, target);
    if (!moved) break;
    current = moved.nav;
    steps.push(show(current));
    if (!moved.at) break;
    source = menu(current, moved.at.folder, moved.at.index);
  }
  assert.deepEqual(steps, ["/ [K: /a, /b, Bağ] /c", "/ [K: /b, /a, Bağ] /c", "/ [K: /b, Bağ, /a] /c", "/ [K: /b, Bağ] /a /c", "/ [K: /b, Bağ] /c /a", "/ [K: /b, Bağ] /c"]);
  assert.equal(show(moveNav(current, { from: "out", path: "/a" }, stepTarget(current, { from: "out", path: "/a" }, -1, true) ?? { to: "out" })?.nav ?? current), "/ [K: /b, Bağ] /c /a");
  const folderSource = menu(base, null, 2);
  assert.deepEqual(stepTarget(base, folderSource, -1, false), slot(null, 1));
  assert.deepEqual(stepTarget(base, folderSource, 1, false), slot(null, 4));
});

test("sürükleme: imlecin yeri satır yarılarından, açılır menünün ortası içine", () => {
  const rows: NavRowBox[] = [
    { kind: "item", folder: null, index: 0, open: false, top: 0, bottom: 44 },
    { kind: "item", folder: null, index: 1, open: false, top: 44, bottom: 88 },
    { kind: "item", folder: null, index: 2, open: true, top: 88, bottom: 132 },
    { kind: "child", folder: 2, index: 0, open: false, top: 132, bottom: 176 },
    { kind: "child", folder: 2, index: 1, open: false, top: 176, bottom: 220 },
    { kind: "item", folder: null, index: 3, open: false, top: 220, bottom: 264 },
  ];
  const source = menu(base, null, 0);
  assert.deepEqual(targetAt(base, rows, 70, source), slot(null, 2));
  assert.deepEqual(targetAt(base, rows, 110, source), { to: "menu", slot: { folder: 2, index: 2 }, into: true });
  assert.deepEqual(targetAt(base, rows, 128, source), slot(2, 0));
  assert.deepEqual(targetAt(base, rows, 210, source), slot(2, 2));
  assert.deepEqual(targetAt(base, rows, 225, source), slot(null, 3));
  assert.deepEqual(targetAt(base, rows, 400, source), slot(null, 4));
  assert.equal(targetAt(base, rows, 10, source), null);
  assert.deepEqual(lineAt(base, rows, slot(2, 2)), { y: 220, depth: 1 });
  assert.deepEqual(lineAt(base, rows, slot(null, 3)), { y: 220, depth: 0 });
  assert.deepEqual(lineAt(base, rows, slot(null, 4)), { y: 264, depth: 0 });
  // Açılır menü sürüklenirken başka bir açılır menünün içi ana menüdeki en yakın kenarıdır
  const two = nav(folder("A", page("/x")), page("/"), folder("K", page("/b"), link("Bağ")));
  const twoRows: NavRowBox[] = [
    { kind: "item", folder: null, index: 0, open: false, top: 0, bottom: 44 },
    { kind: "item", folder: null, index: 1, open: false, top: 44, bottom: 88 },
    { kind: "item", folder: null, index: 2, open: true, top: 88, bottom: 132 },
    { kind: "child", folder: 2, index: 0, open: false, top: 132, bottom: 176 },
    { kind: "child", folder: 2, index: 1, open: false, top: 176, bottom: 220 },
  ];
  assert.deepEqual(targetAt(two, twoRows, 200, menu(two, null, 0)), slot(null, 3));
});

test("bağlantıyı yerinde değiştirmek türünü korur", () => {
  const next = replaceAt(base, { folder: 2, index: 1 }, { kind: "link", label: "Yeni", href: "/teklif-al", blank: true });
  assert.equal(show(next ?? base), "/ /a [K: /b, Yeni] /c");
  if (next) stable(next);
  assert.equal(replaceAt(base, { folder: 2, index: 0 }, link("Yeni")), null);
});
