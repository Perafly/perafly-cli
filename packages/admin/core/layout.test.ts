/*
 * Serbest ızgaranın, görünümün, animasyonun, temanın ve alan yollarının testleri: `npm test`.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { GRID, below, clampRect, firstFit, lastRow, mobileRects, moveRect, normalizeBox, overlaps, resizeRect, trackAt, withRect, type BlockBox, type Rect } from "./box";
import { THEMES, THEME_PAINT, colorCss, isColor, lookStyle, mergeLook, normalizeLook, transformCss } from "./look";
import { MOTION_PRESETS, blankTrigger, easingCss, fromPreset, motionAttr, normalizeMotion, parseMotion, springAt } from "./motion";
import { createBlock, fitBlock, isGridPlace, mobileLayout, normalizeDoc, seedBlock } from "./normalize";
import { fieldAt, listPath, parsePath, patchAt, valueAt } from "./path";
import { canUndo, initialState, isDirty, isPageDirty, isThemeDirty, reduce, type Action, type EditorState, type PageSettings, snapshotOf } from "./state";
import { DEFAULT_THEME, isDefaultTheme, normalizeTheme, themeCss, type SiteTheme } from "./theme";
import { ROOT, ROOT_SLOT, duplicate, find, move, sectionOf, setBoxes, setLook, setMotion } from "./tree";
import type { AnyMeta, Block, Catalog, PageDoc } from "./types";

/* ─── Deneme kataloğu ─── */

const metas: AnyMeta[] = [
  {
    type: "free",
    label: "Serbest bölüm",
    group: "section",
    root: true,
    fields: [],
    defaults: {},
    slots: [{ name: "content", label: "İçerik", grid: true }],
    starter: { content: [{ type: "note" }, { type: "photo" }, { type: "note" }] },
  },
  { type: "flow", label: "Akış bölümü", group: "section", root: true, fields: [], defaults: {}, slots: [{ name: "content", label: "İçerik" }] },
  {
    type: "note",
    label: "Not",
    group: "element",
    fields: [
      { type: "text", name: "text", label: "Metin", markup: true },
      { type: "list", name: "items", label: "Ögeler", fields: [{ type: "text", name: "label", label: "Ad" }] },
    ],
    defaults: { text: "", items: [] },
    sizing: { w: 10, h: 2 },
  },
  { type: "photo", label: "Görsel", group: "element", fields: [], defaults: {}, sizing: { w: 12, h: 6, fill: true } },
];

const catalog: Catalog = new Map(metas.map((meta) => [meta.type, meta]));

const note = (id: string, box?: BlockBox): Block => ({ id, type: "note", props: { text: "", items: [] }, ...(box ? { box } : {}) });
const photo = (id: string, box?: BlockBox): Block => ({ id, type: "photo", props: {}, ...(box ? { box } : {}) });
const free = (id: string, content: Block[] = []): Block => ({ id, type: "free", props: {}, slots: { content } });
const flow = (id: string, content: Block[] = []): Block => ({ id, type: "flow", props: {}, slots: { content } });
const rect = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

const page: PageSettings = { title: "Deneme", path: "/deneme", description: "", image: { src: "", alt: "" }, noindex: false, hideHeader: false, hideFooter: false };

const run = (state: EditorState, ...actions: Action[]): EditorState => actions.reduce(reduce, state);

/* ─── Kutular ─── */

test("clampRect kutuyu ızgaranın içine sığdırır", () => {
  assert.deepEqual(clampRect(rect(1, 1, 8, 2), 24), rect(1, 1, 8, 2));
  assert.deepEqual(clampRect(rect(20, 0, 8, 0), 24), rect(17, 1, 8, 1));
  assert.deepEqual(clampRect(rect(-5, 3.4, 40, 500), 24), rect(1, 3, 24, GRID.span));
  assert.deepEqual(clampRect(rect(1, GRID.rows + 50, 2, 3), 24), rect(1, GRID.rows - 2, 2, 3));
});

test("normalizeBox bozuk girdiyi kutu saymaz, telefon yerini isteğe bağlı tutar", () => {
  assert.equal(normalizeBox(null), null);
  assert.equal(normalizeBox({ d: { x: 1, y: 1, w: "8", h: 2 } }), null);
  assert.deepEqual(normalizeBox({ d: { x: 3, y: 2, w: 8, h: 2 }, fazla: 1 }), { d: rect(3, 2, 8, 2) });
  assert.deepEqual(normalizeBox({ d: { x: 3, y: 2, w: 8, h: 2 }, m: { x: 5, y: 1, w: 12, h: 1 } }), { d: rect(3, 2, 8, 2), m: rect(1, 1, 8, 1) });
  assert.deepEqual(normalizeBox({ d: { x: 3, y: 2, w: 8, h: 2 }, m: "yok" }), { d: rect(3, 2, 8, 2) });
});

test("firstFit boş yeri satır satır arar, yoksa en alta koyar", () => {
  assert.deepEqual(firstFit([], 8, 2, 24), rect(1, 1, 8, 2));
  assert.deepEqual(firstFit([rect(1, 1, 8, 2)], 8, 2, 24), rect(9, 1, 8, 2));
  assert.deepEqual(firstFit([rect(1, 1, 8, 2), rect(9, 1, 16, 2)], 8, 2, 24), rect(1, 3, 8, 2));
  assert.deepEqual(firstFit([rect(1, 1, 24, 3)], 30, 1, 24), rect(1, 4, 24, 1));
  // Araya sığmayan kutu, üstüne binmeyeceği ilk satıra iner
  assert.deepEqual(firstFit([rect(1, 1, 12, 4), rect(13, 3, 12, 2)], 12, 3, 24), rect(1, 5, 12, 3));
  assert.deepEqual(firstFit([rect(1, 1, 12, 4), rect(13, 3, 12, 2)], 12, 2, 24), rect(13, 1, 12, 2));
  assert.equal(overlaps(rect(1, 1, 2, 2), rect(3, 1, 2, 2)), false);
  assert.equal(overlaps(rect(1, 1, 3, 2), rect(3, 2, 2, 2)), true);
  assert.equal(lastRow([]), 0);
  assert.equal(lastRow([rect(1, 2, 3, 4), rect(1, 1, 1, 1)]), 5);
});

test("moveRect ve resizeRect kutuyu ızgaranın dışına çıkarmaz", () => {
  assert.deepEqual(moveRect(rect(5, 5, 8, 2), 3, -2, 24), rect(8, 3, 8, 2));
  assert.deepEqual(moveRect(rect(5, 5, 8, 2), 30, -20, 24), rect(17, 1, 8, 2));
  assert.deepEqual(resizeRect(rect(5, 5, 8, 2), "e", 4, 9, 24), rect(5, 5, 12, 2));
  assert.deepEqual(resizeRect(rect(5, 5, 8, 2), "se", 40, 3, 24), rect(5, 5, 20, 5));
  assert.deepEqual(resizeRect(rect(5, 5, 8, 2), "w", -10, 0, 24), rect(1, 5, 12, 2));
  // Karşı kenar yerinde kalır; kutu bir hücreden küçülmez
  assert.deepEqual(resizeRect(rect(5, 5, 8, 2), "w", 20, 0, 24), rect(12, 5, 1, 2));
  assert.deepEqual(resizeRect(rect(5, 5, 8, 2), "nw", 2, -3, 24), rect(7, 2, 6, 5));
  assert.deepEqual(resizeRect(rect(5, 5, 8, 2), "n", 0, 9, 24), rect(5, 6, 8, 1));
  assert.deepEqual(resizeRect(rect(5, 5, 8, 2), "s", 0, -9, 24), rect(5, 5, 8, 1));
  assert.deepEqual(resizeRect(rect(1, 1, 8, 2), "s", 0, 999, 24), rect(1, 1, 8, GRID.span));
});

test("mobileRects telefon yerini okuma sırasıyla türetir, elle verileni korur", () => {
  const items = [
    { box: { d: rect(13, 1, 12, 6) }, fill: true },
    { box: { d: rect(1, 1, 10, 2) }, fill: false },
    { box: { d: rect(1, 4, 10, 2) }, fill: false },
  ];
  // Sol üstteki önce: not, görsel (12 × 6 → 8 × 4), alttaki not
  assert.deepEqual(mobileRects(items), [rect(1, 2, 8, 4), rect(1, 1, 8, 1), rect(1, 6, 8, 1)]);
  // Elle verilmiş yer dokunulmadan kalır; kutusu olmayan en alta düşer; gizli blok yer tutmaz
  assert.deepEqual(mobileRects([{ box: { d: rect(1, 1, 8, 2), m: rect(3, 9, 4, 2) }, fill: false }, { fill: false }, { box: { d: rect(1, 1, 8, 2) }, fill: false }]), [rect(3, 9, 4, 2), rect(1, 2, 8, 1), rect(1, 1, 8, 1)]);
  assert.deepEqual(mobileRects([{ box: { d: rect(1, 1, 8, 2) }, fill: false, hidden: true }, { box: { d: rect(1, 3, 8, 2) }, fill: false }]), [rect(1, 1, 8, 1), rect(1, 1, 8, 1)]);
  assert.deepEqual(withRect({ d: rect(1, 1, 8, 2) }, "m", rect(1, 5, 8, 1)), { d: rect(1, 1, 8, 2), m: rect(1, 5, 8, 1) });
  assert.deepEqual(below({ d: rect(3, 2, 8, 2), m: rect(1, 4, 8, 1) }), { d: rect(3, 4, 8, 2), m: rect(1, 5, 8, 1) });
});

test("trackAt pikseli ize çevirir", () => {
  const tracks = [50, 50, 50, 50];
  assert.equal(trackAt(tracks, 10, -20), 1);
  assert.equal(trackAt(tracks, 10, 0), 1);
  assert.equal(trackAt(tracks, 10, 54), 1);
  assert.equal(trackAt(tracks, 10, 56), 2);
  assert.equal(trackAt(tracks, 10, 229), 4);
  assert.equal(trackAt(tracks, 10, 900), 4);
  // Izgaranın ötesi: aynı boyda hayali izlerle sayılır
  assert.equal(trackAt(tracks, 10, 245, 50), 5);
  assert.equal(trackAt(tracks, 10, 310, 50), 6);
  assert.equal(trackAt([], 10, 50), 1);
});

/* ─── Görünüm ─── */

test("normalizeLook ögede ve bölümde ayrı ayarları tutar, etkisizi atar", () => {
  assert.equal(normalizeLook(null, false), undefined);
  assert.equal(normalizeLook({ opacity: 100, rotate: 0, bg: "kırmızı", radius: 0 }, false), undefined);
  assert.deepEqual(normalizeLook({ bg: "#FA6102", radius: 12.4, opacity: 250, rotate: -400, stroke: "dashed", strokeColor: "@3", strokeWidth: 3, blend: "multiply", theme: "dark-1", valign: "center", pin: true }, false), {
    bg: "#FA6102",
    radius: 12,
    stroke: "dashed",
    strokeColor: "@3",
    strokeWidth: 3,
    blend: "multiply",
    rotate: -360,
    valign: "center",
    pin: true,
  });
  // Çerçeve çizgisi yoksa rengi ve kalınlığı da yoktur
  assert.deepEqual(normalizeLook({ strokeColor: "#fff", strokeWidth: 4, blend: "normal", hidden: true }, false), { hidden: true });
  assert.deepEqual(normalizeLook({ theme: "light-2", bg: "#fff", image: { src: "/images/a.jpg", alt: "A" }, focalX: 20, focalY: 50, overlay: 40, inset: true }, true), {
    theme: "light-2",
    image: { src: "/images/a.jpg", alt: "A" },
    focalX: 20,
    overlay: 40,
    inset: true,
  });
  // Görsel yoksa odak ve karartma da taşınmaz; güvensiz adres görsel değildir
  assert.deepEqual(normalizeLook({ theme: "yok", image: { src: "javascript:1" }, overlay: 40 }, true), undefined);
});

test("mergeLook ayarı ekler ve kaldırır; lookStyle CSS'e çevirir", () => {
  const look = mergeLook(undefined, { bg: "@2", radius: 16, pad: 24, opacity: 80 }, false);
  assert.deepEqual(look, { bg: "@2", radius: 16, pad: 24, opacity: 80 });
  assert.deepEqual(mergeLook(look, { bg: undefined, opacity: 100 }, false), { radius: 16, pad: 24 });
  assert.equal(mergeLook(look, { bg: undefined, radius: 0, pad: 0, opacity: 100 }, false), undefined);
  assert.deepEqual(lookStyle({ bg: "@2", radius: 16, pad: 24, opacity: 80, stroke: "solid", blur: 8, rotate: 3, offsetX: 10, valign: "bottom" }), {
    backgroundColor: "var(--pf-p2)",
    borderRadius: 16,
    overflow: "hidden",
    padding: 24,
    border: "1px solid currentColor",
    backdropFilter: "blur(8px)",
    WebkitBackdropFilter: "blur(8px)",
    opacity: 0.8,
    transform: "translate(10px, 0px) rotate(3deg)",
    "--pf-va": "flex-end",
  });
  assert.equal(transformCss({}), "");
  assert.equal(transformCss({ scaleX: 120, skewY: 4 }), "scale(1.2, 1) skew(0deg, 4deg)");
  assert.equal(colorCss("#fa6102"), "#fa6102");
  assert.equal(isColor("@6"), false);
  assert.equal(isColor("#12345"), false);
});

/* ─── Animasyon ─── */

test("normalizeMotion her türden bir tetikleyici tutar ve alanları sınırlar", () => {
  assert.equal(normalizeMotion("yok"), undefined);
  assert.equal(normalizeMotion([{ on: "uçarken" }]), undefined);
  assert.deepEqual(normalizeMotion([{ on: "hover", preset: "grow", state: { scaleX: 106, scaleY: 9999, opacity: 100, bilinmeyen: 1 }, ease: "yok", bounce: 4, duration: 0, delay: -1 }, { on: "hover" }, { on: "appear", preset: "grow" }]), [
    { on: "hover", preset: "grow", state: { scaleX: 106, scaleY: 400 }, ease: "spring", bounce: 1, duration: 0.1, delay: 0 },
    { on: "appear", state: {}, ease: "spring", bounce: 0.1, duration: 0.8, delay: 0 },
  ]);
  const pop = MOTION_PRESETS.find((preset) => preset.name === "pop");
  assert.ok(pop);
  assert.deepEqual(fromPreset(pop), { on: "appear", preset: "pop", state: { opacity: 0, scaleX: 80, scaleY: 80 }, ease: "spring", bounce: 0.3, duration: 0.6, delay: 0 });
  assert.deepEqual(blankTrigger("loop"), { on: "loop", state: {}, ease: "spring", bounce: 0.1, duration: 0.8, delay: 0 });
  // Her hazır ayar doğrulamadan değişmeden geçer
  for (const preset of MOTION_PRESETS) assert.deepEqual(normalizeMotion([fromPreset(preset)]), [fromPreset(preset)]);
});

test("motionAttr ve parseMotion birbirinin tersidir; yay 0'dan 1'e gider", () => {
  const motion = [fromPreset(MOTION_PRESETS[0]), blankTrigger("hover")];
  const parsed = parseMotion(motionAttr(motion));
  assert.deepEqual(parsed, [{ ...motion[0], preset: undefined }, motion[1]].map((trigger) => JSON.parse(JSON.stringify(trigger))));
  assert.deepEqual(parseMotion("{bozuk"), []);
  assert.deepEqual(parseMotion(null), []);
  assert.equal(springAt(0, 0.3), 0);
  assert.equal(springAt(1, 0.3), 1);
  assert.ok(springAt(0.5, 0) > 0.9 && springAt(0.5, 0) < 1);
  // Esnek yay hedefi aşar
  assert.ok(Math.max(...Array.from({ length: 50 }, (_, index) => springAt(index / 50, 0.8))) > 1.05);
  assert.equal(easingCss("ease-out", 0), "ease-out");
  assert.match(easingCss("spring", 0.2), /^linear\(0, .+, 1\)$/);
});

/* ─── Tema ─── */

test("normalizeTheme bozuk alanı varsayılandan tamamlar", () => {
  assert.deepEqual(normalizeTheme(null), DEFAULT_THEME);
  assert.deepEqual(normalizeTheme({ palette: ["#FFFFFF", "mavi", 5], heading: { font: "comic", weight: 650, scale: 900 }, body: { size: 3, line: 9 }, button: { shape: "yıldız", pad: 10 }, form: { shape: "square" } }), {
    ...DEFAULT_THEME,
    palette: ["#ffffff", DEFAULT_THEME.palette[1], DEFAULT_THEME.palette[2], DEFAULT_THEME.palette[3], DEFAULT_THEME.palette[4]],
    heading: { ...DEFAULT_THEME.heading, weight: 700, scale: 160 },
    body: { ...DEFAULT_THEME.body, size: 13, line: 2.4 },
    button: { ...DEFAULT_THEME.button, pad: 60 },
    form: { shape: "square" },
  });
  assert.equal(isDefaultTheme(normalizeTheme({})), true);
});

test("themeCss varsayılan temada boştur, yalnız değişeni yazar", () => {
  assert.equal(themeCss(DEFAULT_THEME), "");
  const fonts: SiteTheme = { ...DEFAULT_THEME, heading: { ...DEFAULT_THEME.heading, font: "playfair", weight: 700 }, body: { ...DEFAULT_THEME.body, size: 18 } };
  const css = themeCss(fonts);
  assert.match(css, /--font-display:"Playfair Display", ui-serif/);
  assert.match(themeCss(fonts, { playfair: "'__Playfair_x', serif" }), /--font-display:'__Playfair_x', serif/);
  assert.match(css, /html\{font-size:18px\}/);
  assert.match(css, /:is\(h1,h2,h3,h4,h5\)\{font-weight:700\}/);
  assert.doesNotMatch(css, /--pf-p1|\.pf-btn|\.pf-field/);
  const colors = themeCss({ ...DEFAULT_THEME, palette: ["#ffffff", "#eeeeee", "#0055ff", "#222222", "#000000"], button: { ...DEFAULT_THEME.button, shape: "square" }, form: { shape: "pill" } });
  assert.match(colors, /--pf-p3:#0055ff/);
  assert.match(colors, /--color-ink-950:#000000/);
  assert.match(colors, /--color-ink-50:#ffffff/);
  assert.match(colors, /--color-brand-500:#0055ff/);
  assert.match(colors, /\.pf-btn\{border-radius:0\}/);
  assert.match(colors, /\.pf-field\{border-radius:9999px\}/);
});

test("themeCss kapsam verilince temayı o seçicinin içine yazar, kök yazı boyutuna dokunmaz", () => {
  const theme: SiteTheme = {
    ...DEFAULT_THEME,
    palette: ["#ffffff", "#eeeeee", "#0055ff", "#222222", "#000000"],
    heading: { ...DEFAULT_THEME.heading, font: "lora", weight: 700 },
    body: { ...DEFAULT_THEME.body, size: 18 },
    button: { ...DEFAULT_THEME.button, shape: "square" },
  };
  const css = themeCss(theme, {}, ".pf-thumb");
  assert.match(css, /^\.pf-thumb\{--pf-p1:#ffffff/);
  assert.match(css, /\.pf-thumb\{--font-display:"Lora"/);
  // Küçük resimler düzenleyici pencerelerinin (data-pfb-ui) içindedir: kapsamlı başlık kuralı o korumayı taşımaz
  assert.match(css, /\.pf-thumb :is\(h1,h2,h3,h4,h5\)\{font-weight:700\}/);
  assert.doesNotMatch(css, /data-pfb-ui/);
  assert.match(themeCss(theme), /:where\(:not\(\[data-pfb-ui\] \*\):not\(\[data-pfb-ui\]\)\):is\(h1,h2,h3,h4,h5\)\{font-weight:700\}/);
  assert.match(css, /\.pf-thumb \.pf-btn\{border-radius:0\}/);
  assert.doesNotMatch(css, /:root|html\{|body\{/);
});

/** Paketin bir dosyası: sitede `vendor/perafly-admin` altındadır, paketin kendi deposunda çalışma dizininde */
const packageFile = (path: string): string => {
  const found = [join(process.cwd(), "vendor/perafly-admin", path), join(process.cwd(), path)].find((candidate) => existsSync(candidate));
  assert.ok(found, path);
  return found;
};

test("bölüm temalarının palet eşlemi frame.css ile aynıdır", () => {
  // Sitede eşlemi CSS uygular, düzenleyici temaları THEME_PAINT ile çizer: biri değişip öteki unutulursa burada görülür
  const css = readFileSync(packageFile("react/frame.css"), "utf8");
  for (const { key } of THEMES) {
    const rule = new RegExp(`\\[data-pf-theme="${key}"\\][^{]*\\{([^}]*)\\}`).exec(css);
    assert.ok(rule, key);
    const slot = (name: string): number => Number(new RegExp(`--pf-${name}:\\s*var\\(--pf-p(\\d)\\)`).exec(rule[1])?.[1]) - 1;
    const paint = THEME_PAINT[key];
    assert.deepEqual({ bg: slot("bg"), fg: slot("fg"), ac: slot("ac") }, { bg: paint.bg, fg: paint.fg, ac: paint.ac }, key);
    // Başlığı vurgu renginde olanlar: frame.css'teki `[data-pf-theme$="-2"]:not([data-pf-theme^="bright"])` kuralı
    assert.equal(paint.heading, key.endsWith("-2") && !key.startsWith("bright"), key);
  }
  assert.match(css, /\[data-pf-theme\$="-2"\]:not\(\[data-pf-theme\^="bright"\]\) :is\(h1, h2, h3, h4, h5\)/);
});

/* ─── Belgede ızgara ─── */

test("normalizeDoc ızgaradaki bloğa kutu verir, ızgara dışındakinin kutusunu atar", () => {
  const raw = {
    v: 1,
    blocks: [
      {
        id: "free-1",
        type: "free",
        props: {},
        look: { theme: "dark-2", bg: "#fff" },
        slots: {
          content: [
            { id: "note-1", type: "note", props: {}, box: { d: { x: 1, y: 1, w: 10, h: 2 } }, look: { opacity: 50, theme: "dark-1" }, motion: [{ on: "appear", state: { opacity: 0 } }] },
            { id: "photo-1", type: "photo", props: {} },
            { id: "note-2", type: "note", props: {}, box: "bozuk" },
          ],
        },
      },
      { id: "flow-1", type: "flow", props: {}, slots: { content: [{ id: "note-3", type: "note", props: {}, box: { d: { x: 1, y: 1, w: 10, h: 2 } } }] } },
    ],
  };
  const { doc, dropped } = normalizeDoc(raw, catalog);
  assert.equal(dropped, 0);
  assert.deepEqual(doc.blocks[0].look, { theme: "dark-2" });
  const [first, second, third] = doc.blocks[0].slots?.content ?? [];
  assert.deepEqual(first.box, { d: rect(1, 1, 10, 2) });
  assert.deepEqual(first.look, { opacity: 50 });
  assert.deepEqual(first.motion, [{ on: "appear", state: { opacity: 0 }, ease: "spring", bounce: 0.1, duration: 0.8, delay: 0 }]);
  // Kutusu olmayanlar sırayla ilk boş yere: görsel notun yanına, ikinci not altına
  assert.deepEqual(second.box, { d: rect(11, 1, 12, 6) });
  assert.deepEqual(third.box, { d: rect(1, 3, 10, 2) });
  assert.equal(doc.blocks[1].slots?.content[0].box, undefined);
  // Temiz belge değişmeden geçer
  assert.deepEqual(normalizeDoc(doc, catalog).doc, doc);
});

test("createBlock ızgaranın başlangıç bloklarını yerleştirir; fitBlock konacak bloğa yer bulur", () => {
  let n = 0;
  const made = createBlock(catalog, "free", () => `yeni-${++n}`);
  assert.deepEqual(
    made?.slots?.content.map((block) => block.box),
    [{ d: rect(1, 1, 10, 2) }, { d: rect(11, 1, 12, 6) }, { d: rect(1, 3, 10, 2) }],
  );
  const doc: PageDoc = { v: 1, blocks: [free("free-1", [note("note-1", { d: rect(1, 1, 10, 2) })]), flow("flow-1", [note("note-2")])] };
  assert.equal(isGridPlace(doc, catalog, { parent: "free-1", slot: "content" }), true);
  assert.equal(isGridPlace(doc, catalog, { parent: "flow-1", slot: "content" }), false);
  assert.equal(isGridPlace(doc, catalog, { parent: ROOT, slot: ROOT_SLOT }), false);
  // Akıştan ızgaraya: ilk boş yer ya da bırakıldığı yer; ızgaradan akışa: kutu kalkar
  assert.deepEqual(fitBlock(doc, catalog, note("note-2"), { parent: "free-1", slot: "content" }).box, { d: rect(11, 1, 10, 2) });
  assert.deepEqual(fitBlock(doc, catalog, note("note-2"), { parent: "free-1", slot: "content" }, rect(20, 4, 10, 2)).box, { d: rect(15, 4, 10, 2) });
  assert.equal(fitBlock(doc, catalog, note("note-1", { d: rect(1, 1, 10, 2) }), { parent: "flow-1", slot: "content" }).box, undefined);
  const same = note("note-2");
  assert.equal(fitBlock(doc, catalog, same, { parent: "flow-1", slot: "content" }), same);
  // Telefon yerleşimi elle düzenlenmiş ızgarada yeni blok telefonda en alta konur
  const manual: PageDoc = { v: 1, blocks: [free("free-1", [note("note-1", { d: rect(1, 1, 10, 2), m: rect(1, 1, 8, 3) }), photo("photo-1", { d: rect(11, 1, 12, 6) })])] };
  assert.deepEqual(mobileLayout(catalog, manual.blocks[0].slots?.content ?? []), [rect(1, 1, 8, 3), rect(1, 1, 8, 4)]);
  assert.deepEqual(fitBlock(manual, catalog, photo("photo-2"), { parent: "free-1", slot: "content" }).box, { d: rect(1, 7, 12, 6), m: rect(1, 5, 8, 4) });
});

test("seedBlock tariften blok kurar: yuvalar, kutular, görünüm", () => {
  let n = 0;
  const made = seedBlock(
    catalog,
    {
      type: "free",
      look: { theme: "light-1", opacity: 50 },
      slots: {
        content: [
          { type: "note", props: { text: "Merhaba" }, box: { d: rect(3, 2, 12, 2) }, look: { opacity: 50, theme: "dark-1" }, motion: [{ on: "appear", state: { opacity: 0 }, ease: "spring", bounce: 0.1, duration: 0.8, delay: 0 }] },
          { type: "photo" },
          { type: "free" },
          { type: "yok" },
        ],
      },
    },
    () => `tohum-${++n}`,
  );
  assert.deepEqual(made?.look, { theme: "light-1" });
  const children = made?.slots?.content ?? [];
  // Bölüm ve bilinmeyen tür yuvaya girmez; tarifteki yuva, türün başlangıç içeriğinin yerine geçer
  assert.deepEqual(children.map((block) => block.type), ["note", "photo"]);
  assert.equal(children[0].props.text, "Merhaba");
  assert.deepEqual(children[0].box, { d: rect(3, 2, 12, 2) });
  assert.deepEqual(children[0].look, { opacity: 50 });
  assert.equal(children[0].motion?.length, 1);
  // Kutusu verilmeyen görsel, notun üstüne binmeyeceği ilk yere iner
  assert.deepEqual(children[1].box, { d: rect(1, 4, 12, 6) });
  assert.equal(new Set([made?.id, ...children.map((block) => block.id)]).size, 3);
  assert.equal(seedBlock(catalog, { type: "yok" }, () => "x"), null);
  // Kurulan blok doğrulamadan değişmeden geçer
  const doc = { v: 1 as const, blocks: made ? [made] : [] };
  assert.deepEqual(normalizeDoc(doc, catalog).doc, doc);
});

test("ağaç işlemleri kutuyu, görünümü ve animasyonu değiştirir", () => {
  const doc: PageDoc = { v: 1, blocks: [free("free-1", [note("note-1", { d: rect(1, 1, 10, 2) }), photo("photo-1", { d: rect(11, 1, 12, 6) })]), flow("flow-1", [note("note-2")])] };
  assert.equal(sectionOf(doc, "photo-1")?.id, "free-1");
  assert.equal(sectionOf(doc, "flow-1")?.id, "flow-1");
  assert.equal(sectionOf(doc, "yok"), null);
  assert.equal(setBoxes(doc, { "note-1": { d: rect(1, 1, 10, 2) }, yok: { d: rect(1, 1, 1, 1) } }), doc);
  const moved = setBoxes(doc, { "note-1": { d: rect(3, 5, 10, 2) }, "photo-1": { d: rect(1, 1, 24, 4) } });
  assert.deepEqual(find(moved, "note-1")?.block.box, { d: rect(3, 5, 10, 2) });
  assert.equal(moved.blocks[1], doc.blocks[1]);
  // Başka yuvaya taşırken kutu verilir ya da kaldırılır; aynı yerde yalnız kutu da değişebilir
  const out = move(doc, "note-1", { parent: "flow-1", slot: "content", index: 0 }, null);
  assert.equal(find(out, "note-1")?.block.box, undefined);
  assert.equal(find(out, "note-1")?.place.parent, "flow-1");
  const into = move(doc, "note-2", { parent: "free-1", slot: "content", index: 2 }, { d: rect(1, 8, 10, 2) });
  assert.deepEqual(find(into, "note-2")?.block.box, { d: rect(1, 8, 10, 2) });
  assert.deepEqual(find(move(doc, "note-1", { parent: "free-1", slot: "content", index: 0 }, { d: rect(2, 2, 2, 2) }), "note-1")?.block.box, { d: rect(2, 2, 2, 2) });
  // Kopya, aslının altına yerleşir
  const copy = duplicate(doc, "photo-1", () => "kopya");
  assert.deepEqual(find(copy.doc, "kopya")?.block.box, { d: rect(11, 7, 12, 6) });
  const looked = setLook(doc, "note-1", { opacity: 50 });
  assert.deepEqual(find(looked, "note-1")?.block.look, { opacity: 50 });
  assert.equal(setLook(looked, "note-1", { opacity: 50 }), looked);
  assert.equal("look" in (find(setLook(looked, "note-1", undefined), "note-1")?.block ?? {}), false);
  const animated = setMotion(doc, "note-1", [blankTrigger("hover")]);
  assert.equal(find(animated, "note-1")?.block.motion?.length, 1);
  assert.equal("motion" in (find(setMotion(animated, "note-1", []), "note-1")?.block ?? {}), false);
});

/* ─── Durum ─── */

const start = (): EditorState => initialState({ v: 1, blocks: [free("free-1", [note("note-1", { d: rect(1, 1, 10, 2) }), photo("photo-1", { d: rect(11, 1, 12, 6) })]), flow("flow-1", [note("note-2")])] }, page);

test("bir sürüklemenin bütün adımları tek geri alma adımıdır", () => {
  const first = start();
  const dragged = run(
    first,
    { type: "boxes", boxes: { "note-1": { d: rect(2, 1, 10, 2) } }, at: 0, gesture: "g1" },
    { type: "boxes", boxes: { "note-1": { d: rect(3, 2, 10, 2) } }, at: 4000, gesture: "g1" },
    { type: "boxes", boxes: { "note-1": { d: rect(4, 3, 10, 2) } }, at: 9000, gesture: "g1" },
  );
  assert.equal(dragged.past.length, 1);
  assert.equal(reduce(dragged, { type: "undo" }).doc, first.doc);
  // Yeni sürükleme yeni adımdır
  assert.equal(reduce(dragged, { type: "boxes", boxes: { "note-1": { d: rect(5, 3, 10, 2) } }, at: 9100, gesture: "g2" }).past.length, 2);
  assert.equal(reduce(first, { type: "boxes", boxes: { "note-1": { d: rect(1, 1, 10, 2) } }, at: 0, gesture: "g3" }), first);
});

test("ayar sürüklemesi de (satır tutamacı) tek geri alma adımıdır", () => {
  const first = start();
  const dragged = run(
    first,
    { type: "props", id: "free-1", patch: { rows: 9 }, at: 0, gesture: "r1" },
    { type: "props", id: "free-1", patch: { rows: 10 }, at: 5000, gesture: "r1" },
    { type: "props", id: "free-1", patch: { rows: 12 }, at: 11000, gesture: "r1" },
  );
  assert.equal(dragged.past.length, 1);
  assert.equal(reduce(dragged, { type: "undo" }).doc, first.doc);
  // Kimliksiz yazım eskisi gibi süreye bakar; yeni sürükleme yeni adımdır
  assert.equal(run(first, { type: "props", id: "free-1", patch: { rows: 9 }, at: 0 }, { type: "props", id: "free-1", patch: { rows: 10 }, at: 5000 }).past.length, 2);
  assert.equal(reduce(dragged, { type: "props", id: "free-1", patch: { rows: 13 }, at: 11100, gesture: "r2" }).past.length, 2);
});

test("görünüm ve animasyon eylemleri belgeye yazar ve geri alınır", () => {
  const first = start();
  const looked = run(first, { type: "look", id: "note-1", patch: { opacity: 60 }, at: 0 }, { type: "look", id: "note-1", patch: { opacity: 40 }, at: 200 }, { type: "look", id: "free-1", patch: { theme: "light-1", opacity: 40 }, at: 300 });
  assert.deepEqual(find(looked.doc, "note-1")?.block.look, { opacity: 40 });
  // Bölüm yalnız bölüm ayarlarını tutar
  assert.deepEqual(find(looked.doc, "free-1")?.block.look, { theme: "light-1" });
  assert.equal(looked.past.length, 2);
  assert.equal(reduce(first, { type: "look", id: "yok", patch: { opacity: 1 }, at: 0 }), first);
  assert.equal(reduce(first, { type: "look", id: "note-1", patch: { opacity: 100 }, at: 0 }), first);
  const animated = reduce(first, { type: "motion", id: "note-1", motion: [blankTrigger("appear"), blankTrigger("appear")], at: 0 });
  assert.equal(find(animated.doc, "note-1")?.block.motion?.length, 1);
  assert.equal(find(reduce(animated, { type: "motion", id: "note-1", motion: [], at: 5000 }).doc, "note-1")?.block.motion, undefined);
});

test("site stilleri geçmişe girer ve sayfadan ayrı kaydedilmiş sayılır", () => {
  const first = start();
  const themed = run(first, { type: "theme", theme: { ...DEFAULT_THEME, body: { ...DEFAULT_THEME.body, size: 17 } }, key: "body.size", at: 0 }, { type: "theme", theme: { ...DEFAULT_THEME, body: { ...DEFAULT_THEME.body, size: 18 } }, key: "body.size", at: 300 });
  assert.equal(themed.theme.body.size, 18);
  assert.equal(themed.past.length, 1);
  assert.equal(isDirty(themed), true);
  assert.equal(isThemeDirty(themed), true);
  assert.equal(isPageDirty(themed), false);
  // Kaydedilmiş hâline dönen tema "değişiklik yok" demektir
  assert.equal(isDirty(reduce(themed, { type: "theme", theme: { ...DEFAULT_THEME }, key: "body.size", at: 5000 })), false);
  assert.equal(isDirty(reduce(themed, { type: "undo" })), false);
  assert.equal(reduce(first, { type: "theme", theme: { ...DEFAULT_THEME }, key: "x", at: 0 }), first);
  const saved = reduce(themed, { type: "saved", snapshot: snapshotOf(themed) });
  assert.equal(isDirty(saved), false);
  assert.equal(canUndo(saved), true);
});

test("panel, cihaz ve yerinde yazma arayüz hâlidir: geçmişe girmez, bloğu yok olunca kapanır", () => {
  const first = start();
  const open = run(first, { type: "select", id: "note-1" }, { type: "panel", panel: { kind: "block", id: "note-1", tab: "design" } }, { type: "device", device: "mobile" });
  assert.deepEqual(open.ui, { panel: { kind: "block", id: "note-1", tab: "design" }, device: "mobile", editing: null });
  assert.equal(open.past.length, 0);
  assert.equal(isDirty(open), false);
  // Olmayan bloğun paneli açılmaz
  assert.equal(reduce(first, { type: "panel", panel: { kind: "section", id: "yok" } }), first);
  // Başka blok seçilince ya da blok silinince panel kapanır; bölüm paneli seçimden etkilenmez
  assert.equal(reduce(open, { type: "select", id: "photo-1" }).ui.panel, null);
  assert.equal(reduce(open, { type: "remove", id: "note-1" }).ui.panel, null);
  const section = run(first, { type: "panel", panel: { kind: "section", id: "free-1" } }, { type: "select", id: "photo-1" });
  assert.deepEqual(section.ui.panel, { kind: "section", id: "free-1" });
  assert.equal(reduce(section, { type: "remove", id: "free-1" }).ui.panel, null);
  // Yerinde yazma bloğu seçer; başka blok seçilince ve geri alınca biter
  const editing = reduce(first, { type: "edit", target: { id: "note-2", field: "text" } });
  assert.equal(editing.selected, "note-2");
  assert.deepEqual(editing.ui.editing, { id: "note-2", field: "text" });
  assert.equal(reduce(editing, { type: "edit", target: { id: "note-2", field: "text" } }), editing);
  assert.equal(reduce(editing, { type: "select", id: "note-1" }).ui.editing, null);
  assert.equal(run(editing, { type: "props", id: "note-2", patch: { text: "a" }, at: 0 }, { type: "undo" }).ui.editing, null);
  assert.equal(reduce(first, { type: "edit", target: { id: "yok", field: "text" } }), first);
  // "Blok ekle" menüsü, blok eklenince kapanır
  const adding = reduce(first, { type: "panel", panel: { kind: "add-block", section: "free-1" } });
  const added = reduce(adding, { type: "insert", block: note("note-9", { d: rect(1, 9, 10, 2) }), place: { parent: "free-1", slot: "content", index: 2 } });
  assert.equal(added.ui.panel, null);
  assert.equal(added.selected, "note-9");
});

/* ─── Alan yolları ─── */

test("alan yolu tek değeri ve liste ögesini gösterir", () => {
  const meta = metas[2];
  assert.deepEqual(parsePath("text"), { name: "text" });
  assert.deepEqual(parsePath(listPath("items", 2, "label")), { name: "items", index: 2, sub: "label" });
  for (const path of ["", "a.b", "items.x.label", "items.1.", "a.1.b.c"]) assert.equal(parsePath(path), null);
  assert.equal(fieldAt(meta, "text")?.name, "text");
  assert.equal(fieldAt(meta, "items.0.label")?.name, "label");
  assert.equal(fieldAt(meta, "items"), null);
  assert.equal(fieldAt(meta, "text.0.label"), null);
  assert.equal(fieldAt(meta, "yok"), null);
  const props = { text: "Merhaba", items: [{ label: "bir" }, { label: "iki" }] };
  assert.equal(valueAt(props, "text"), "Merhaba");
  assert.equal(valueAt(props, "items.1.label"), "iki");
  assert.equal(valueAt(props, "items.5.label"), undefined);
  assert.deepEqual(patchAt(props, "text", "Selam"), { text: "Selam" });
  const patch = patchAt(props, "items.1.label", "üç");
  assert.deepEqual(patch, { items: [{ label: "bir" }, { label: "üç" }] });
  assert.equal((patch?.items as unknown[])[0], props.items[0]);
  assert.equal(patchAt(props, "items.5.label", "x"), null);
});
