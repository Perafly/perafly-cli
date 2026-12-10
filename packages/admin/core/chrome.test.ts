/*
 * Paragraf biçimlerinin, vurgunun, bölüm arka planlarının, menünün, üst bilginin, kaydedilen bölümlerin ve alt bilgi
 * kipinin testleri: `npm test`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_HEADER, isDefaultHeader, normalizeHeader } from "./header";
import { filterCss, normalizeLook } from "./look";
import { serialize, tokenize, type Token } from "./markup";
import { dropPath, flatNav, navFrom, normalizeNav, renamePath, resolveNav, withTitle } from "./nav";
import { isPlain, parasText, parseParas, serializeParas, type Para } from "./paras";
import { normalizeSaved, savedBlock, savedLabel } from "./saved";
import { footerDoc, initialState, isDirty, isFooterDirty, isHeaderDirty, isPageDirty, pageDoc, reduce, snapshotOf, type Action, type EditorState, type PageSettings } from "./state";
import { canPlace } from "./normalize";
import { ROOT, ROOT_SLOT } from "./tree";
import type { AnyMeta, Block, Catalog, PageDoc } from "./types";

const metas: AnyMeta[] = [
  { type: "band", label: "Bant", group: "section", root: true, fields: [{ type: "text", name: "title", label: "Başlık", max: 40 }], defaults: { title: "Bant" } },
  { type: "foot", label: "Alt", group: "section", root: true, part: "footer", fields: [], defaults: {} },
  { type: "note", label: "Not", group: "element", fields: [{ type: "text", name: "text", label: "Metin" }], defaults: { text: "" } },
];
const catalog: Catalog = new Map(metas.map((meta) => [meta.type, meta]));

const band = (id: string, title = "Bant"): Block => ({ id, type: "band", props: { title } });
const page: PageSettings = { title: "Deneme", path: "/deneme", description: "", image: { src: "", alt: "" }, noindex: false, hideHeader: false, hideFooter: false };
const run = (state: EditorState, ...actions: Action[]): EditorState => actions.reduce(reduce, state);
const ids = (doc: PageDoc): string[] => doc.blocks.map((block) => block.id);

/* ─── Paragraf biçimleri ─── */

test("işaretsiz metin önceki gibidir: her paragraf Paragraf 2", () => {
  const paras = parseParas("Bir *vurgu*\nikinci satır\n\n  \n\nİki");
  assert.deepEqual(paras, [
    { style: "p2", indent: 0, text: "Bir *vurgu*\nikinci satır" },
    { style: "p2", indent: 0, text: "İki" },
  ]);
  assert.equal(isPlain(paras), true);
  assert.equal(serializeParas(paras), "Bir *vurgu*\nikinci satır\n\nİki");
});

test("paragraf işaretleri okunur ve aynı yazıma döner", () => {
  const value = "# Başlık\n\n#### Küçük\n\n#p1 Büyük\n\n#p3 Küçük yazı\n\n#mono kod\n\n> Alıntı\n\n- bir\n\n  - alt\n\n#1 ilk\n\n#2 ikinci\n\nDüz";
  const paras = parseParas(value);
  assert.deepEqual(
    paras.map((para) => [para.style, para.indent, para.text]),
    [
      ["h1", 0, "Başlık"],
      ["h4", 0, "Küçük"],
      ["p1", 0, "Büyük"],
      ["p3", 0, "Küçük yazı"],
      ["mono", 0, "kod"],
      ["quote", 0, "Alıntı"],
      ["ul", 0, "bir"],
      ["ul", 1, "alt"],
      ["ol", 0, "ilk"],
      ["ol", 0, "ikinci"],
      ["p2", 0, "Düz"],
    ],
  );
  assert.equal(isPlain(paras), false);
  assert.equal(serializeParas(paras), value);
});

test("numaralı maddeler her listede birden sayılır; işaretle başlayan düz paragraf kaçışla korunur", () => {
  const paras: Para[] = [
    { style: "ol", indent: 0, text: "a" },
    { style: "ol", indent: 1, text: "a1" },
    { style: "ol", indent: 1, text: "a2" },
    { style: "ol", indent: 0, text: "b" },
    { style: "p2", indent: 0, text: "# başlık değil" },
    { style: "ol", indent: 0, text: "yeni" },
    { style: "p2", indent: 0, text: "\\ters bölü" },
    { style: "p2", indent: 0, text: "- madde değil" },
  ];
  const value = serializeParas(paras);
  assert.equal(value, "#1 a\n\n  #1 a1\n\n  #2 a2\n\n#2 b\n\n\\# başlık değil\n\n#1 yeni\n\n\\\\ters bölü\n\n\\- madde değil");
  assert.deepEqual(parseParas(value), paras);
});

test("boş biçimli paragraf kalır, boş düz paragraf atılır; girinti sınırlıdır", () => {
  assert.deepEqual(parseParas("## \n\n-\n\n\n\nmetin"), [
    { style: "h2", indent: 0, text: "" },
    { style: "ul", indent: 0, text: "" },
    { style: "p2", indent: 0, text: "metin" },
  ]);
  assert.deepEqual(parseParas(serializeParas([{ style: "h3", indent: 0, text: "" }])), [{ style: "h3", indent: 0, text: "" }]);
  assert.equal(serializeParas([{ style: "ul", indent: 9, text: "x" }]), "    - x");
});

/* ─── Vurgu ─── */

test("vurgu işareti okunur, yazılır ve yanlışı atılır", () => {
  const tokens = tokenize("a [b]{h2 b} c");
  const marked = tokens.find((token): token is Extract<Token, { kind: "text" }> => token.kind === "text" && token.text === "b");
  assert.ok(marked);
  assert.equal(marked.marks?.highlight, 2);
  assert.equal(marked.marks?.strong, true);
  assert.equal(serialize(tokens), "a [b]{b h2} c");
  // Bilinmeyen vurgu atılır, metin kalır
  assert.equal(serialize(tokenize("[b]{h9}")), "b");
});

/* ─── Bölüm arka planları ─── */

test("video ve sanat zemini kökte okunur; süzgeç yalnız görselde ve videoda", () => {
  assert.deepEqual(normalizeLook({ media: "video", video: "/_files/a.mp4", filter: "sepia", filterAmount: 40, overlay: 30 }, true), {
    media: "video",
    video: "/_files/a.mp4",
    filter: "sepia",
    filterAmount: 40,
    overlay: 30,
  });
  assert.equal(normalizeLook({ media: "video", video: "javascript:alert(1)" }, true), undefined);
  assert.deepEqual(normalizeLook({ media: "art", art: "waves", artColor: "@1", artSpeed: 100, artScale: 150, filter: "blur", overlay: 10 }, true), {
    media: "art",
    art: "waves",
    artColor: "@1",
    artScale: 150,
    overlay: 10,
  });
  assert.equal(normalizeLook({ media: "art", art: "yok" }, true), undefined);
  // Öge görünümünde arka plan alanları yoktur
  assert.equal(normalizeLook({ media: "video", video: "/_files/a.mp4" }, false), undefined);
  // Önceki görsel arka planı değişmez
  assert.deepEqual(normalizeLook({ image: { src: "/images/a.jpg", alt: "" }, overlay: 40 }, true), { image: { src: "/images/a.jpg", alt: "" }, overlay: 40 });
  assert.equal(filterCss({ filter: "grayscale", filterAmount: 50 }), "grayscale(0.5)");
  assert.equal(filterCss({ filter: "blur" }), "blur(12px)");
  assert.equal(filterCss({}), "");
});

/* ─── Menü ─── */

test("menü güvenilmeyen girdiden kurulur: aynı sayfa bir kez, iç içe açılır menü yok, güvensiz adres atılır", () => {
  const nav = normalizeNav({
    main: [
      { kind: "page", path: "/hakkimizda/" },
      { kind: "page", path: "/hakkimizda" },
      { kind: "link", label: "  Blog ", href: "/blog", blank: true },
      { kind: "link", label: "Kötü", href: "javascript:alert(1)" },
      { kind: "folder", label: "Hizmetler", items: [{ kind: "page", path: "/iletisim" }, { kind: "folder", label: "iç", items: [] }, { kind: "page", path: "/hakkimizda" }] },
      { kind: "folder", label: "", items: [] },
    ],
    titles: { "/iletisim/": "Bize ulaşın", "/x": "" },
  });
  assert.ok(nav);
  assert.deepEqual(nav.main, [
    { kind: "page", path: "/hakkimizda" },
    { kind: "link", label: "Blog", href: "/blog", blank: true },
    { kind: "folder", label: "Hizmetler", items: [{ kind: "page", path: "/iletisim" }] },
  ]);
  assert.deepEqual(nav.titles, { "/iletisim": "Bize ulaşın" });
  assert.equal(normalizeNav(null), null);
  assert.equal(normalizeNav({ main: "x" }), null);
});

test("menü sitede olmayan sayfayı ve boş açılır menüyü çizmez; adres değişince ve silinince izler", () => {
  const blog = navFrom([{ href: "/", label: "Ana Sayfa" }], [{ kind: "link", label: "Blog", href: "/blog" }]);
  assert.deepEqual(blog.main, [{ kind: "page", path: "/" }, { kind: "link", label: "Blog", href: "/blog" }]);
  assert.deepEqual(normalizeNav(blog), blog);
  // Sayfanın kendi adıyla aynı etiket menü adı olarak saklanmaz
  const named = navFrom([{ href: "/", label: "Ana Sayfa" }, { href: "/hakkimizda", label: "Biz" }], [], (path) => (path === "/" ? "Ana Sayfa" : "Hakkımızda"));
  assert.deepEqual(named.titles, { "/hakkimizda": "Biz" });
  const nav = withTitle(navFrom([{ href: "/", label: "Ana Sayfa" }, { href: "/eski", label: "Eski" }]), "/eski", "Kampanya");
  const names: Record<string, string> = { "/": "Ana sayfa", "/yeni": "Yeni" };
  const name = (path: string): string | null => names[path] ?? null;
  // Koddaki menünün adları menü adı olarak kalır
  assert.deepEqual(resolveNav(nav, name), [{ label: "Ana Sayfa", href: "/" }]);
  const moved = renamePath(nav, "/eski", "/yeni");
  assert.deepEqual(resolveNav(moved, name), [
    { label: "Ana Sayfa", href: "/" },
    { label: "Kampanya", href: "/yeni" },
  ]);
  const dropped = dropPath(moved, "/yeni");
  assert.deepEqual(dropped.main, [{ kind: "page", path: "/" }]);
  assert.deepEqual(dropped.titles, { "/": "Ana Sayfa" });
  const folder = normalizeNav({ main: [{ kind: "folder", label: "Daha", items: [{ kind: "page", path: "/yok" }] }, { kind: "folder", label: "Sayfalar", items: [{ kind: "page", path: "/" }] }] });
  assert.ok(folder);
  const views = resolveNav(folder, name);
  assert.deepEqual(views, [{ label: "Sayfalar", href: "", items: [{ label: "Ana sayfa", href: "/" }] }]);
  assert.deepEqual(flatNav(views), [{ label: "Ana sayfa", href: "/" }]);
});

/* ─── Üst bilgi ─── */

test("üst bilgi ayarları güvenilmeyen girdiden kurulur; eksik ayar varsayılandır", () => {
  assert.deepEqual(normalizeHeader(null), DEFAULT_HEADER);
  assert.equal(isDefaultHeader(normalizeHeader({ layout: "yok", logo: -3, buttonHref: "javascript:x" })), true);
  const header = normalizeHeader({ layout: "center", height: "l", fill: "solid", color: "#ABCDEF", angle: -90, logo: 500, buttonLabel: "  Hemen   ara ", sticky: false });
  assert.equal(header.layout, "center");
  assert.equal(header.color, "#abcdef");
  assert.equal(header.angle, 270);
  assert.equal(header.logo, 72);
  assert.equal(header.buttonLabel, "Hemen ara");
  assert.equal(header.sticky, false);
});

/* ─── Kaydedilen bölümler ─── */

test("kaydedilen bölüm kökte durabilen bir bölümdür; alt bilginin bölümü ve öge kaydedilmez", () => {
  assert.deepEqual(savedBlock(band("bandaaa", "Merhaba"), catalog), band("bandaaa", "Merhaba"));
  assert.equal(savedBlock({ id: "footaaa", type: "foot", props: {} }, catalog), null);
  assert.equal(savedBlock({ id: "noteaaa", type: "note", props: {} }, catalog), null);
  assert.equal(savedLabel("  Ana   bölüm \n", "x"), "Ana bölüm");
  assert.equal(savedLabel("   ", "Kaydedilen bölüm"), "Kaydedilen bölüm");
  const items = normalizeSaved(
    {
      v: 1,
      items: [
        { id: "kayit1", label: "Bir", at: "2026-12-10T10:00:00.000Z", block: band("bandbbb") },
        { id: "kayit1", label: "Aynı", block: band("bandccc") },
        { id: "KÖTÜ", label: "Kimlik", block: band("bandddd") },
        { id: "kayit2", block: { id: "footbbb", type: "foot", props: {} } },
        { id: "kayit3", at: "yok", block: band("bandeee") },
      ],
    },
    catalog,
  );
  assert.deepEqual(
    items.map((item) => [item.id, item.label, item.at]),
    [
      ["kayit1", "Bir", "2026-12-10T10:00:00.000Z"],
      ["kayit3", "Kaydedilen bölüm", new Date(0).toISOString()],
    ],
  );
});

/* ─── Alt bilgi kipi ve üst bilgi ─── */

const footer: PageDoc = { v: 1, blocks: [{ id: "sitefooter", type: "foot", props: {} }] };
const start = (): EditorState => initialState({ v: 1, blocks: [band("aaa"), band("bbb")] }, page, undefined, { footer });

test("alt bilgi kipinde düzenlenen belge alt bilgidir; sayfa yerinde kalır", () => {
  const first = run(start(), { type: "select", id: "aaa" });
  const switched = reduce(first, { type: "part", part: "footer" });
  assert.equal(switched.part, "footer");
  assert.equal(switched.doc, footer);
  assert.deepEqual(ids(switched.aside), ["aaa", "bbb"]);
  assert.equal(switched.selected, null);
  assert.equal(reduce(switched, { type: "part", part: "footer" }), switched);

  const edited = reduce(switched, { type: "insert", block: band("ccc"), place: { parent: ROOT, slot: ROOT_SLOT, index: 1 } });
  assert.deepEqual(ids(footerDoc(edited)), ["sitefooter", "ccc"]);
  assert.deepEqual(ids(pageDoc(edited)), ["aaa", "bbb"]);
  assert.equal(isFooterDirty(edited), true);
  assert.equal(isPageDirty(edited), false);

  // Sayfaya dönünce geri alma alt bilginin değişikliğini yine geri alır
  const back = reduce(edited, { type: "part", part: "page" });
  assert.deepEqual(ids(back.doc), ["aaa", "bbb"]);
  const undone = reduce(back, { type: "undo" });
  assert.equal(undone.part, "page");
  assert.deepEqual(ids(undone.doc), ["aaa", "bbb"]);
  assert.deepEqual(ids(undone.aside), ["sitefooter"]);
  assert.equal(isDirty(undone), false);
  const redone = reduce(undone, { type: "redo" });
  assert.deepEqual(ids(footerDoc(redone)), ["sitefooter", "ccc"]);
});

test("üst bilgi ayarları geri alınır, kaydedilince kaydedilmiş sayılır", () => {
  const first = start();
  const changed = run(first, { type: "header", header: { ...DEFAULT_HEADER, layout: "center" }, key: "layout", at: 0 }, { type: "header", header: { ...DEFAULT_HEADER, layout: "left" }, key: "layout", at: 100 });
  assert.equal(changed.header.layout, "left");
  assert.equal(isHeaderDirty(changed), true);
  assert.equal(changed.past.length, 1);
  // Kaydedilmiş hâline dönen ayar "değişiklik yok" demektir
  assert.equal(isDirty(reduce(changed, { type: "header", header: { ...DEFAULT_HEADER }, key: "layout", at: 5000 })), false);
  assert.equal(reduce(first, { type: "header", header: { ...DEFAULT_HEADER }, key: "x", at: 0 }), first);
  const saved = reduce(changed, { type: "saved", snapshot: snapshotOf(changed) });
  assert.equal(isDirty(saved), false);
  assert.equal(reduce(saved, { type: "undo" }).header.layout, "split");
});

test("kaydedilen bölümler geçmişe girmez", () => {
  const first = start();
  const next = reduce(first, { type: "library", items: [{ id: "kayit1", label: "Bir", at: new Date(0).toISOString(), block: band("zzz") }] });
  assert.equal(next.library.length, 1);
  assert.equal(next.past.length, 0);
  assert.equal(isDirty(next), false);
});

test("ortak parçanın bölümü belgede bir kez durur: ikinci kopya eklenemez, kendisi taşınabilir", () => {
  const doc: PageDoc = { v: 1, blocks: [{ id: "sitefooter", type: "foot", props: {} }, band("aaa")] };
  const at = (index: number) => ({ parent: ROOT, slot: ROOT_SLOT, index });
  assert.equal(canPlace(doc, catalog, { id: "yeni", type: "foot", props: {} }, at(2)), false);
  assert.equal(canPlace(doc, catalog, doc.blocks[0], at(1)), false);
  assert.equal(canPlace(doc, catalog, doc.blocks[0], at(2), "sitefooter"), true);
  assert.equal(canPlace({ v: 1, blocks: [band("aaa")] }, catalog, { id: "yeni", type: "foot", props: {} }, at(1)), true);
});

test("paragraf biçimli değerin kısa yazısı işaretsizdir", () => {
  assert.equal(parasText("# Kiralama rehberi\n\n- Birinci\n\n  - İkinci\n\n> Söz *vurgu*"), "Kiralama rehberi Birinci İkinci Söz *vurgu*");
  assert.equal(parasText("\\# işaret değil"), "# işaret değil");
  assert.equal(parasText(""), "");
});
