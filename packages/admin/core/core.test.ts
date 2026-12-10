/*
 * Çekirdeğin testleri: `npm test`. React, Next.js ve Perafly gerektirmez; `node:test` ile koşar.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ID, newId } from "./ids";
import { clearMarks, linkRange, plain, rangeMarks, replaceRange, serialize, setMarks, textLength, tidy, tokenize, type Marks, type Token } from "./markup";
import { canPlace, createBlock, docBytes, fieldValue, fits, normalizeDoc, normalizeProps, renderProps } from "./normalize";
import { ROOT, ROOT_SLOT, ancestors, contains, count, duplicate, find, height, insert, move, remove, setProps, shift, zone } from "./tree";
import { LIMITS, type AnyMeta, type Block, type Catalog, type PageDoc } from "./types";
import { isExternal, safeHref, safeSrc } from "./url";

/* ─── Deneme kataloğu ─── */

const metas: AnyMeta[] = [
  {
    type: "band",
    label: "Bant",
    group: "section",
    root: true,
    fields: [
      { type: "text", name: "title", label: "Başlık", max: 20 },
      { type: "url", name: "href", label: "Adres" },
      { type: "select", name: "tone", label: "Ton", options: [{ value: "dark", label: "Koyu" }, { value: "light", label: "Açık" }] },
    ],
    defaults: { title: "Merhaba", href: "/teklif-al", tone: "light" },
  },
  {
    type: "box",
    label: "Kutu",
    group: "layout",
    root: true,
    fields: [],
    defaults: {},
    slots: [{ name: "content", label: "İçerik" }],
    starter: { content: [{ type: "note", props: { text: "İlk not" } }, { type: "band" }] },
  },
  {
    type: "pair",
    label: "İkili",
    group: "layout",
    fields: [{ type: "number", name: "gap", label: "Aralık", min: 0, max: 10 }],
    defaults: { gap: 4 },
    slots: [
      { name: "left", label: "Sol", max: 2 },
      { name: "right", label: "Sağ", accepts: ["note"] },
    ],
  },
  {
    type: "note",
    label: "Not",
    group: "element",
    fields: [
      { type: "text", name: "text", label: "Metin", multiline: true },
      { type: "boolean", name: "strong", label: "Kalın" },
      { type: "image", name: "image", label: "Görsel" },
      { type: "list", name: "items", label: "Ögeler", max: 3, fields: [{ type: "text", name: "label", label: "Ad" }, { type: "number", name: "value", label: "Değer", min: 0 }] },
    ],
    defaults: { text: "", strong: false, image: { src: "", alt: "" }, items: [] },
  },
];

const catalog: Catalog = new Map(metas.map((meta) => [meta.type, meta]));

const note = (id: string, text = ""): Block => ({ id, type: "note", props: { text, strong: false, image: { src: "", alt: "" }, items: [] } });
const pair = (id: string, left: Block[] = [], right: Block[] = []): Block => ({ id, type: "pair", props: { gap: 4 }, slots: { left, right } });
const box = (id: string, content: Block[] = []): Block => ({ id, type: "box", props: {}, slots: { content } });
const band = (id: string): Block => ({ id, type: "band", props: { title: "Bant", href: "/", tone: "dark" } });

/** band-1, box-1 [ note-1, pair-1 { left: [note-2], right: [note-3] } ], band-2 */
const sample = (): PageDoc => ({ v: 1, blocks: [band("band-1"), box("box-1", [note("note-1"), pair("pair-1", [note("note-2")], [note("note-3")])]), band("band-2")] });

const ids = (blocks: readonly Block[]): string[] => blocks.map((block) => block.id);

/* ─── Adresler ─── */

test("safeHref yalnız sitede yolu, parçayı ve bilinen şemaları geçirir", () => {
  for (const href of ["/teklif-al", "/a/b?x=1#y", "#form", "https://example.com/a", "http://example.com", "mailto:info@example.com", "tel:+905337106956"]) assert.equal(safeHref(href), href);
  assert.equal(safeHref("  /iletisim  "), "/iletisim");
  for (const href of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,x", "//evil.example", "/a b", "/a\\b", "vbscript:x", "https://", "", "htt", 5, null, undefined, "/a\u0000b", "/" + "a".repeat(LIMITS.url)]) {
    assert.equal(safeHref(href), "", String(href));
  }
});

test("safeSrc yalnız sitede yolu ve https adresini geçirir", () => {
  assert.equal(safeSrc("/images/a.jpg"), "/images/a.jpg");
  assert.equal(safeSrc("/_files/uploads/2026/a%20b.webp"), "/_files/uploads/2026/a%20b.webp");
  assert.equal(safeSrc("https://cdn.example.com/a.png"), "https://cdn.example.com/a.png");
  for (const src of ["http://example.com/a.png", "//example.com/a.png", "javascript:alert(1)", "data:image/png;base64,AAAA", "a.png", ""]) assert.equal(safeSrc(src), "", src);
});

test("isExternal siteden çıkan bağlantıyı tanır", () => {
  assert.equal(isExternal("https://example.com"), true);
  assert.equal(isExternal("/a"), false);
  assert.equal(isExternal("mailto:a@b.c"), false);
});

/* ─── Satır içi biçim ─── */

test("tokenize vurguyu, kalını, bağlantıyı, değişkeni ve satır sonunu ayırır", () => {
  assert.deepEqual(tokenize("Doğru ekipman, *güvenli proje*"), [
    { kind: "text", text: "Doğru ekipman, " },
    { kind: "text", text: "güvenli proje", marks: { mark: true } },
  ]);
  assert.deepEqual(tokenize("**Kalın** ve [teklif](/teklif-al)\nikinci satır"), [
    { kind: "text", text: "Kalın", marks: { strong: true } },
    { kind: "text", text: " ve " },
    { kind: "text", text: "teklif", marks: { href: "/teklif-al" } },
    { kind: "break" },
    { kind: "text", text: "ikinci satır" },
  ]);
  assert.deepEqual(tokenize("Merkez: {ilce}.", { ilce: "Gebze / Kocaeli" }), [
    { kind: "text", text: "Merkez: " },
    { kind: "var", name: "ilce", text: "Gebze / Kocaeli" },
    { kind: "text", text: "." },
  ]);
});

test("tokenize işaret olmayanı metin bırakır ve güvensiz bağlantıyı bağlantı yapmaz", () => {
  assert.deepEqual(tokenize("5 * 3 * 2 = 30"), [{ kind: "text", text: "5 * 3 * 2 = 30" }]);
  assert.deepEqual(tokenize("{bilinmeyen} kalır", { firma: "X" }), [{ kind: "text", text: "{bilinmeyen} kalır" }]);
  assert.deepEqual(tokenize("[tıkla](javascript:alert(1))"), [{ kind: "text", text: "tıkla)" }]);
  assert.deepEqual(tokenize("*{firma}* ile", { firma: "Europcar" }), [
    { kind: "var", name: "firma", text: "Europcar", marks: { mark: true } },
    { kind: "text", text: " ile" },
  ]);
  assert.deepEqual(tokenize(""), []);
});

test("plain işaretleri atar", () => {
  assert.equal(plain("Beş adımda *sahada*\n**hemen** [ara](tel:+90)"), "Beş adımda sahada hemen ara");
  assert.equal(plain("{firma} hakkında", { firma: "Europcar" }), "Europcar hakkında");
  assert.equal(plain("[renkli]{b #ff6600} ve [eğik]{i}(/a)"), "renkli ve eğik");
});

test("tokenize köşeli ayraçtaki biçimleri, rengi ve adresi birlikte okur", () => {
  assert.deepEqual(tokenize("[Kalın eğik]{b i} [renk]{#FF6600} [palet]{m @3} [hepsi]{b i s #abc}(/teklif-al)"), [
    { kind: "text", text: "Kalın eğik", marks: { strong: true, em: true } },
    { kind: "text", text: " " },
    { kind: "text", text: "renk", marks: { color: "#ff6600" } },
    { kind: "text", text: " " },
    { kind: "text", text: "palet", marks: { mark: true, color: "@3" } },
    { kind: "text", text: " " },
    { kind: "text", text: "hepsi", marks: { strong: true, em: true, strike: true, color: "#abc", href: "/teklif-al" } },
  ]);
  // Değişken biçimin içinde de değişkendir; yan yana aynı biçim tek parçadır
  assert.deepEqual(tokenize("[{firma} ekibi]{i}[ sahada]{i}", { firma: "Europcar" }), [
    { kind: "var", name: "firma", text: "Europcar", marks: { em: true } },
    { kind: "text", text: " ekibi sahada", marks: { em: true } },
  ]);
  // Biçim sözü olmayan süslü ayraç biçim değildir; güvensiz adres atılır ama biçim kalır
  assert.deepEqual(tokenize("[x]{firma}", { firma: "E" }), [{ kind: "text", text: "[x]" }, { kind: "var", name: "firma", text: "E" }]);
  assert.deepEqual(tokenize("[x]{#12345}"), [{ kind: "text", text: "[x]{#12345}" }]);
  assert.deepEqual(tokenize("[x]{b}(javascript:1)"), [{ kind: "text", text: "x", marks: { strong: true } }]);
});

test("serialize, tokenize'ın tersidir", () => {
  const vars = { firma: "Europcar", telefon: "0533" };
  for (const value of [
    "",
    "Düz metin, 5 * 3 * 2 = 30 ve [köşeli] ayraç",
    "Doğru ekipman, *güvenli proje*",
    "**Kalın** ve [teklif](/teklif-al)\nikinci satır\n\nüçüncü",
    "*{firma}* ile **{telefon}** ve {bilinmeyen}",
    "[Kalın eğik]{b i} [renk]{#ff6600} [palet]{m @3} [hepsi]{b i s #abc}(/teklif-al)",
    "[ boşlukla başlayan ]{b} ve [yıl*dız]{m}",
    "[kalın]{b}(/a)[ düz](/a) sonra",
  ]) {
    const tokens = tokenize(value, vars);
    assert.equal(serialize(tokens), value);
    assert.deepEqual(tokenize(serialize(tokens), vars), tokens);
  }
  // Tek biçimli parça kısa yazılır; içi kısa yazıma uymuyorsa köşeli ayraçla
  assert.equal(serialize([{ kind: "text", text: "kalın", marks: { strong: true } }]), "**kalın**");
  assert.equal(serialize([{ kind: "text", text: "kalın ", marks: { strong: true } }]), "[kalın ]{b}");
  assert.equal(serialize([{ kind: "text", text: "vurgu", marks: { mark: true } }]), "*vurgu*");
  // Biçimin içinde yazılamayanlar (`]`, satır sonu) biçimin dışında kalır; bozuk biçim atılır
  assert.equal(serialize([{ kind: "text", text: "a]b\nc", marks: { em: true } }]), "[a]{i}][b]{i}\n[c]{i}");
  assert.equal(serialize([{ kind: "text", text: "x", marks: { color: "kırmızı", href: "javascript:1" } }]), "x");
});

test("ters bölüyle yazılan işaret metindir", () => {
  assert.deepEqual(tokenize("5\\*3\\*2"), [{ kind: "text", text: "5*3*2" }]);
  assert.deepEqual(tokenize("\\[teklif](/teklif-al) ve \\{firma}", { firma: "Europcar" }), [{ kind: "text", text: "[teklif](/teklif-al) ve {firma}" }]);
  // Başka bir harfin önündeki ters bölü olduğu gibi kalır; çift ters bölü tek ters bölüdür
  assert.deepEqual(tokenize("C:\\Users ve a\\\\*b*"), [
    { kind: "text", text: "C:\\Users ve a\\" },
    { kind: "text", text: "b", marks: { mark: true } },
  ]);
  // İşaretin içinde de geçerlidir; biçimin ardındaki ayraç adres sayılmaz
  assert.deepEqual(tokenize("**\\{firma} A.Ş.**", { firma: "Europcar" }), [{ kind: "text", text: "{firma} A.Ş.", marks: { strong: true } }]);
  assert.deepEqual(tokenize("[a]{b}\\(x)"), [
    { kind: "text", text: "a", marks: { strong: true } },
    { kind: "text", text: "(x)" },
  ]);
  assert.equal(plain("5\\*3\\*2 = 30"), "5*3*2 = 30");
});

test("serialize kişinin yazdığı işareti ters bölüyle yazar: okununca aynı parçalar çıkar", () => {
  const vars = { firma: "Europcar" };
  const text = (value: string, marks?: Marks): Token => (marks ? { kind: "text", text: value, marks } : { kind: "text", text: value });
  const firma = (marks?: Marks): Token => (marks ? { kind: "var", name: "firma", text: "Europcar", marks } : { kind: "var", name: "firma", text: "Europcar" });
  const br: Token = { kind: "break" };
  const cases: [Token[], string][] = [
    // Yalnız gereken yerde kaçış: işaret olmayan yıldız ve ayraç olduğu gibi kalır
    [[text("5 * 3 * 2 ve [köşeli] ayraç")], "5 * 3 * 2 ve [köşeli] ayraç"],
    [[text("5*3*2")], "5\\*3*2"],
    [[text("**kalın** değil")], "\\*\\*kalın** değil"],
    [[text("[teklif](/teklif-al)")], "\\[teklif](/teklif-al)"],
    // Değişken gibi görünen metin yalnız o ad bir değişkense kaçışla yazılır
    [[text("[x]{b} ve {firma} ve {bilinmeyen}")], "\\[x]{b} ve \\{firma} ve {bilinmeyen}"],
    // Ters bölü: yalnız bir işaretin önündeyse çiftlenir
    [[text("C:\\Users\\*a*")], "C:\\Users\\\\\\*a*"],
    [[text("sonda ters bölü\\"), firma()], "sonda ters bölü\\\\{firma}"],
    [[text("a\\"), text("b", { mark: true })], "a\\\\*b*"],
    [[text("a\\")], "a\\"],
    // Parçaların birleştiği yerde doğan işaret de kesilir
    [[text("*a"), firma(), text("b*")], "\\*a{firma}b*"],
    [[text("*"), text("a", { mark: true }), text("*")], "\\**a**"],
    [[text("["), text("a", { href: "/x" }), text("](/y)")], "\\[[a](/x)](/y)"],
    [[text("x", { strong: true }), text("*y*")], "**x**\\*y*"],
    [[text("a", { strong: true, em: true }), text("(x)")], "[a]{b i}\\(x)"],
    // Biçimli parçanın içinde
    [[text("{firma} A.Ş.", { strong: true })], "**\\{firma} A.Ş.**"],
    [[text("{", { em: true }), firma({ em: true }), text("}", { em: true })], "[{{firma}}]{i}"],
    [[text("x\\", { mark: true }), text("*")], "*x\\**"],
    [[text("a\\{b", { em: true })], "[a\\\\{b]{i}"],
    [[text("a\\"), br, text("*b*")], "a\\\n\\*b*"],
  ];
  for (const [tokens, value] of cases) {
    assert.equal(serialize(tokens, vars), value);
    assert.deepEqual(tokenize(value, vars), tidy(tokens));
  }
  // Değişkenler verilmezse süslü ayraç kaçışla yazılmaz: hiçbiri değişken değildir
  assert.equal(serialize([text("{firma}")]), "{firma}");
  // Kaçışla yazılmış değer okunup yazılınca aynı kalır
  for (const value of ["5\\*3*2", "\\[teklif](/teklif-al) ve \\{firma}", "C:\\Users\\\\\\*a*", "**\\{firma} A.Ş.** ve [a]{b i}\\(x)"]) {
    assert.equal(serialize(tokenize(value, vars), vars), value);
  }
});

test("setMarks, clearMarks ve rangeMarks seçimin biçimini yönetir", () => {
  const tokens = tokenize("Doğru ekipman, güvenli proje");
  const bold = setMarks(tokens, 6, 13, { strong: true });
  assert.equal(serialize(bold), "Doğru **ekipman**, güvenli proje");
  const both = setMarks(bold, 9, 21, { em: true });
  assert.equal(serialize(both), "Doğru **eki**[pman]{b i}[, güvenl]{i}i proje");
  assert.deepEqual(rangeMarks(both, 9, 13), { strong: true, em: true });
  assert.deepEqual(rangeMarks(both, 6, 13), { strong: true });
  assert.deepEqual(rangeMarks(both, 0, 28), {});
  // Yalnız imleç: solundaki birimin biçimi
  assert.deepEqual(rangeMarks(both, 13, 13), { strong: true, em: true });
  assert.deepEqual(rangeMarks(both, 0, 0), {});
  // Kaldırma, renk ve bağlantı
  assert.equal(serialize(setMarks(both, 0, 28, { strong: null, em: null })), "Doğru ekipman, güvenli proje");
  const linked = setMarks(setMarks(tokens, 0, 5, { href: "/teklif-al", color: "#FF6600" }), 2, 5, { strong: true });
  assert.equal(serialize(linked), "[Do]{#ff6600}(/teklif-al)[ğru]{b #ff6600}(/teklif-al) ekipman, güvenli proje");
  assert.deepEqual(linkRange(linked, 3), { start: 0, end: 5, href: "/teklif-al" });
  assert.equal(linkRange(linked, 9), null);
  assert.equal(serialize(clearMarks(linked, 0, 28)), "[Doğru](/teklif-al) ekipman, güvenli proje");
  // Değişken ve satır sonu birer birimdir
  const mixed = tokenize("{firma}\nmerhaba", { firma: "Europcar" });
  assert.equal(textLength(mixed), 9);
  assert.equal(serialize(setMarks(mixed, 0, 4, { strong: true })), "**{firma}**\n**me**rhaba");
});

test("replaceRange aralığı siler, değiştirir ya da araya ekler", () => {
  const tokens = tokenize("Doğru **ekipman**, proje");
  const variable: Token = { kind: "var", name: "firma", text: "Europcar" };
  assert.equal(serialize(replaceRange(tokens, 0, 6, [])), "**ekipman**, proje");
  assert.equal(serialize(replaceRange(tokens, 8, 10, [])), "Doğru **ekman**, proje");
  assert.equal(serialize(replaceRange(tokens, 6, 6, [variable])), "Doğru {firma}**ekipman**, proje");
  assert.equal(serialize(replaceRange(tokens, 15, 20, [{ kind: "break" }, { kind: "text", text: "saha" }])), "Doğru **ekipman**, \nsaha");
  assert.equal(serialize(replaceRange(tokens, 20, 20, [{ kind: "text", text: "!" }])), "Doğru **ekipman**, proje!");
});

/* ─── Kimlikler ─── */

test("newId geçerli ve birbirinden farklı kimlikler üretir", () => {
  const made = new Set(Array.from({ length: 500 }, newId));
  assert.equal(made.size, 500);
  for (const id of made) assert.match(id, ID);
});

/* ─── Ağaç ─── */

test("find, zone, count, contains, ancestors ve height ağacı okur", () => {
  const doc = sample();
  assert.equal(count(doc), 7);
  assert.deepEqual(find(doc, "note-3")?.place, { parent: "pair-1", slot: "right", index: 0 });
  assert.equal(find(doc, "note-3")?.depth, 3);
  assert.equal(find(doc, "yok"), null);
  assert.deepEqual(ids(zone(doc, ROOT, ROOT_SLOT)), ["band-1", "box-1", "band-2"]);
  assert.deepEqual(ids(zone(doc, "pair-1", "left")), ["note-2"]);
  assert.deepEqual(ids(zone(doc, "yok", "left")), []);
  assert.equal(contains(doc.blocks[1], "note-2"), true);
  assert.equal(contains(doc.blocks[0], "note-2"), false);
  assert.deepEqual(ids(ancestors(doc, "note-2")), ["pair-1", "box-1"]);
  assert.equal(height(doc.blocks[1]), 3);
  assert.equal(height(doc.blocks[0]), 1);
});

test("insert bloğu yerine koyar ve değişmeyen dalları aynı nesne bırakır", () => {
  const doc = sample();
  const next = insert(doc, note("yeni"), { parent: "pair-1", slot: "left", index: 0 });
  assert.deepEqual(ids(zone(next, "pair-1", "left")), ["yeni", "note-2"]);
  assert.notEqual(next, doc);
  assert.equal(next.blocks[0], doc.blocks[0]);
  assert.equal(next.blocks[2], doc.blocks[2]);
  assert.notEqual(next.blocks[1], doc.blocks[1]);
  assert.equal(find(next, "note-1")?.block, find(doc, "note-1")?.block);
  assert.equal(find(next, "note-3")?.block, find(doc, "note-3")?.block);
  // Belgenin eski hâli değişmedi
  assert.deepEqual(ids(zone(doc, "pair-1", "left")), ["note-2"]);
  // Sıra sınırlara çekilir; olmayan ebeveyn belgeyi değiştirmez
  assert.deepEqual(ids(insert(doc, band("son"), { parent: ROOT, slot: ROOT_SLOT, index: 99 }).blocks), ["band-1", "box-1", "band-2", "son"]);
  assert.equal(insert(doc, note("x"), { parent: "yok", slot: "left", index: 0 }), doc);
});

test("remove bloğu içindekilerle kaldırır; olmayan kimlik belgeyi değiştirmez", () => {
  const doc = sample();
  const next = remove(doc, "pair-1");
  assert.equal(count(next), 4);
  assert.equal(find(next, "note-2"), null);
  assert.equal(remove(doc, "yok"), doc);
});

test("move aynı yuvada sırayı düzeltir", () => {
  const doc: PageDoc = { v: 1, blocks: [band("a"), band("b"), band("c"), band("d")] };
  const at = (index: number): Parameters<typeof move>[2] => ({ parent: ROOT, slot: ROOT_SLOT, index });
  assert.deepEqual(ids(move(doc, "a", at(3)).blocks), ["b", "c", "a", "d"]);
  assert.deepEqual(ids(move(doc, "a", at(4)).blocks), ["b", "c", "d", "a"]);
  assert.deepEqual(ids(move(doc, "d", at(0)).blocks), ["d", "a", "b", "c"]);
  // Kendi önüne ya da hemen ardına bırakmak hiçbir şeyi değiştirmez
  assert.equal(move(doc, "b", at(1)), doc);
  assert.equal(move(doc, "b", at(2)), doc);
});

test("move bloğu başka bir yuvaya taşır ama kendi içine taşımaz", () => {
  const doc = sample();
  const next = move(doc, "note-2", { parent: "pair-1", slot: "right", index: 1 });
  assert.deepEqual(ids(zone(next, "pair-1", "left")), []);
  assert.deepEqual(ids(zone(next, "pair-1", "right")), ["note-3", "note-2"]);
  assert.equal(count(next), count(doc));
  assert.equal(move(doc, "box-1", { parent: "pair-1", slot: "left", index: 0 }), doc);
  assert.equal(move(doc, "pair-1", { parent: "pair-1", slot: "left", index: 0 }), doc);
  assert.equal(move(doc, "yok", { parent: ROOT, slot: ROOT_SLOT, index: 0 }), doc);
  assert.equal(move(doc, "note-1", { parent: "yok", slot: "left", index: 0 }), doc);
});

test("setProps yalnız değişen ayarı yazar", () => {
  const doc = sample();
  const next = setProps(doc, "note-2", { text: "yeni" });
  assert.equal(find(next, "note-2")?.block.props.text, "yeni");
  assert.equal(find(next, "note-2")?.block.props.strong, false);
  assert.equal(find(next, "note-3")?.block, find(doc, "note-3")?.block);
  assert.equal(setProps(doc, "note-2", { text: "" }), doc);
  assert.equal(setProps(doc, "yok", { text: "x" }), doc);
});

test("duplicate kopyayı yeni kimliklerle bloğun ardına koyar", () => {
  const doc = sample();
  let n = 0;
  const result = duplicate(doc, "box-1", () => `kopya-${++n}`);
  assert.equal(result.id, "kopya-1");
  assert.deepEqual(ids(result.doc.blocks), ["band-1", "box-1", "kopya-1", "band-2"]);
  assert.equal(count(result.doc), 12);
  const copy = find(result.doc, "kopya-1")!.block;
  assert.deepEqual(ids(copy.slots!.content), ["kopya-2", "kopya-3"]);
  // Kopya ayrı bir nesnedir: birini değiştirmek ötekini değiştirmez
  assert.notEqual(copy.slots!.content[0].props, find(doc, "note-1")!.block.props);
  assert.equal(duplicate(doc, "yok", () => "x").id, null);
});

test("shift bloğu yuvasında bir sıra kaydırır", () => {
  const doc: PageDoc = { v: 1, blocks: [band("a"), band("b"), band("c")] };
  assert.deepEqual(ids(shift(doc, "a", 1).blocks), ["b", "a", "c"]);
  assert.deepEqual(ids(shift(doc, "c", -1).blocks), ["a", "c", "b"]);
  assert.equal(shift(doc, "a", -1), doc);
  assert.equal(shift(doc, "c", 1), doc);
});

/* ─── Ayarlar ─── */

test("normalizeProps her alanı tanımının biçimine getirir", () => {
  const meta = catalog.get("note")!;
  const props = normalizeProps(meta, {
    text: "satır 1\r\nsatır 2\u0007 ",
    strong: "evet",
    image: { src: "javascript:alert(1)", alt: "Açıklama", width: 10 },
    items: [{ label: "Bir", value: -5, fazla: true }, "bozuk", { label: 7 }, { label: "Dört" }],
    fazla: "taşınmaz",
  });
  assert.deepEqual(props, {
    text: "satır 1\nsatır 2 ",
    strong: false,
    image: { src: "", alt: "Açıklama" },
    items: [{ label: "Bir", value: 0 }, { label: "", value: 0 }, { label: "7", value: 0 }],
  });
});

test("normalizeProps eksik ayarı varsayılandan, bozuk ayarı boş değerden tamamlar", () => {
  const meta = catalog.get("band")!;
  assert.deepEqual(normalizeProps(meta, {}), { title: "Merhaba", href: "/teklif-al", tone: "light" });
  assert.deepEqual(normalizeProps(meta, { title: "x".repeat(50), href: "ftp://x", tone: "mor" }), { title: "x".repeat(20), href: "", tone: "dark" });
  assert.deepEqual(normalizeProps(meta, null), { title: "Merhaba", href: "/teklif-al", tone: "light" });
  // Kişinin boşalttığı alan boş kalır: varsayılan geri gelmez
  assert.equal(normalizeProps(meta, { title: "" }).title, "");
  assert.equal(fieldValue({ type: "number", name: "n", label: "n", min: 2, max: 8 }, 100), 8);
  assert.equal(fieldValue({ type: "number", name: "n", label: "n", min: 2, max: 8 }, "9"), 2);
});

test("renderProps aynı ayar nesnesi için aynı sonucu döner", () => {
  const meta = catalog.get("band")!;
  const props = { title: "Bir", href: "htt", tone: "dark" };
  const first = renderProps(meta, props);
  assert.equal(first.href, "");
  assert.equal(renderProps(meta, props), first);
  assert.notEqual(renderProps(meta, { ...props }), first);
});

/* ─── Yerleşim ─── */

test("fits bölümü köke, ögeyi yuvaya koyar", () => {
  assert.equal(fits(catalog, null, "", "band"), true);
  assert.equal(fits(catalog, null, "", "note"), false);
  assert.equal(fits(catalog, catalog.get("box")!, "content", "note"), true);
  assert.equal(fits(catalog, catalog.get("box")!, "content", "band"), false);
  assert.equal(fits(catalog, catalog.get("pair")!, "right", "pair"), false);
  assert.equal(fits(catalog, catalog.get("pair")!, "left", "pair"), true);
  assert.equal(fits(catalog, catalog.get("pair")!, "yok", "note"), false);
  assert.equal(fits(catalog, catalog.get("note")!, "content", "note"), false);
  assert.equal(fits(catalog, null, "", "bilinmeyen"), false);
});

test("canPlace doluluğu, derinliği ve kendi içine bırakmayı denetler", () => {
  const doc = sample();
  const left = { parent: "pair-1", slot: "left", index: 0 };
  assert.equal(canPlace(doc, catalog, note("n"), left), true);
  const full = insert(doc, note("n"), left);
  assert.equal(canPlace(full, catalog, note("m"), left), false);
  // Dolu yuvada yer değiştiren blok yuvayı doldurmuş sayılmaz
  assert.equal(canPlace(full, catalog, find(full, "note-2")!.block, left, "note-2"), true);
  assert.equal(canPlace(doc, catalog, find(doc, "pair-1")!.block, left, "pair-1"), false);
  assert.equal(canPlace(doc, catalog, band("b"), left), false);
  assert.equal(canPlace(doc, catalog, note("n"), { parent: "yok", slot: "left", index: 0 }), false);
  // Derinlik: kök 1, kutu > ikili > ikili > ikili > ikili 6. kattadır; bir kat daha sığmaz
  let deep: PageDoc = { v: 1, blocks: [box("k")] };
  let parent = "k";
  let slot = "content";
  for (let level = 2; level <= LIMITS.depth; level++) {
    deep = insert(deep, pair(`p${level}`), { parent, slot, index: 0 });
    parent = `p${level}`;
    slot = "left";
  }
  assert.equal(find(deep, `p${LIMITS.depth}`)?.depth, LIMITS.depth);
  assert.equal(canPlace(deep, catalog, note("n"), { parent, slot, index: 0 }), false);
  assert.equal(canPlace(deep, catalog, note("n"), { parent: `p${LIMITS.depth - 1}`, slot: "left", index: 0 }), true);
  assert.equal(canPlace(deep, catalog, pair("q", [note("n")]), { parent: `p${LIMITS.depth - 1}`, slot: "left", index: 0 }), false);
});

test("createBlock varsayılan ayarlarla ve başlangıç içeriğiyle blok üretir", () => {
  let n = 0;
  const id = () => `yeni-${++n}`;
  const made = createBlock(catalog, "box", id)!;
  assert.equal(made.id, "yeni-1");
  // Yuvanın kabul etmediği başlangıç bloğu (bölüm) atlanır
  assert.deepEqual(ids(made.slots!.content), ["yeni-2"]);
  assert.equal(made.slots!.content[0].props.text, "İlk not");
  const plainBand = createBlock(catalog, "band", id, { title: "Özel" })!;
  assert.deepEqual(plainBand.props, { title: "Özel", href: "/teklif-al", tone: "light" });
  assert.equal(plainBand.slots, undefined);
  assert.equal(createBlock(catalog, "bilinmeyen", id), null);
  // Varsayılanlar paylaşılmaz
  assert.notEqual(createBlock(catalog, "note", id)!.props.image, catalog.get("note")!.defaults.image);
});

/* ─── Belge ─── */

test("normalizeDoc temiz bir belgeyi değiştirmeden geçirir", () => {
  const doc = sample();
  const result = normalizeDoc(JSON.parse(JSON.stringify(doc)), catalog);
  assert.equal(result.dropped, 0);
  assert.deepEqual(result.doc, doc);
});

test("normalizeDoc tanınmayanı, yanlış yerdekini ve fazlasını atar", () => {
  const raw = {
    v: 7,
    blocks: [
      band("band-1"),
      { id: "eski", type: "kaldırılmış", props: {}, slots: { content: [note("a"), note("b")] } },
      note("kökte-öge"),
      box("box-1", [band("yuvada-bölüm"), pair("pair-1", [note("not-1"), note("not-2"), note("not-3")], [pair("ikili-kabul-edilmez")])]),
      "bozuk",
      null,
    ],
    fazla: true,
  };
  const { doc, dropped } = normalizeDoc(raw, catalog);
  assert.deepEqual(ids(doc.blocks), ["band-1", "box-1"]);
  assert.deepEqual(ids(zone(doc, "box-1", "content")), ["pair-1"]);
  assert.deepEqual(ids(zone(doc, "pair-1", "left")), ["not-1", "not-2"]);
  assert.deepEqual(ids(zone(doc, "pair-1", "right")), []);
  // kaldırılmış (3) + kökte öge (1) + yuvada bölüm (1) + not-3 (1) + ikili (1) + bozuk (1) + null (1)
  assert.equal(dropped, 9);
  assert.deepEqual(Object.keys(doc), ["v", "blocks"]);
  assert.equal(doc.v, 1);
});

test("normalizeDoc yinelenen ve bozuk kimlikleri yeniden adlandırır", () => {
  const { doc } = normalizeDoc({ blocks: [band("ayni"), band("ayni"), { ...band("x"), id: "Geçersiz Kimlik" }, { ...band("y"), id: 5 }] }, catalog);
  const all = ids(doc.blocks);
  assert.equal(all[0], "ayni");
  assert.equal(new Set(all).size, 4);
  for (const id of all.slice(1)) assert.match(id, ID);
});

test("normalizeDoc derinlik ve blok sınırını uygular; bozuk girdi boş belgedir", () => {
  let nested: Block = note("dip");
  for (let level = 0; level < 9; level++) nested = pair(`p${level}`, [nested]);
  const { doc } = normalizeDoc({ blocks: [box("kutu", [nested])] }, catalog);
  let depth = 0;
  const visit = (blocks: readonly Block[], level: number) => {
    for (const block of blocks) {
      depth = Math.max(depth, level);
      for (const children of Object.values(block.slots ?? {})) visit(children, level + 1);
    }
  };
  visit(doc.blocks, 1);
  assert.equal(depth, LIMITS.depth);

  const many = normalizeDoc({ blocks: Array.from({ length: LIMITS.root + 5 }, (_, index) => band(`b${index}`)) }, catalog);
  assert.equal(many.doc.blocks.length, LIMITS.root);
  assert.equal(many.dropped, 5);

  for (const bad of [null, undefined, "metin", 5, [], { blocks: "x" }]) assert.deepEqual(normalizeDoc(bad, catalog), { doc: { v: 1, blocks: [] }, dropped: 0 });
});

test("docBytes belgenin UTF-8 boyutunu verir", () => {
  assert.equal(docBytes({ v: 1, blocks: [] }), '{"v":1,"blocks":[]}'.length);
  const doc: PageDoc = { v: 1, blocks: [{ id: "abc", type: "note", props: { text: "ğüşiöç" } }] };
  assert.equal(docBytes(doc), Buffer.byteLength(JSON.stringify(doc), "utf8"));
});
