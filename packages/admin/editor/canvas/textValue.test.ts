/*
 * Yerinde yazmanın değer yarısı (./textValue.ts): saklanan değer ↔ parçalar, paragrafların biçimi. DOM gerekmez.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Token } from "../../core/markup";
import {
  contentLength,
  contentValue,
  enterFormats,
  fieldMax,
  hasBreak,
  joinParas,
  paraRange,
  paraState,
  paragraphsOf,
  plainTokens,
  restyle,
  shiftIndent,
  spanAt,
  spliceContent,
  splitParas,
  tidyParagraphs,
  toggleStyle,
  tokensValue,
  valueContent,
  valueLength,
  valueTokens,
  type Content,
  type ParaSpan,
  type TextMode,
} from "./textValue";

const vars = { firma: "Europcar" };
const text = (value: string): Token => ({ kind: "text", text: value });
const br: Token = { kind: "break" };
const span = (style: ParaSpan["style"], size: number, indent = 0): ParaSpan => ({ style, indent, size });
/** Paragrafların biçimi ve metni, okunur biçimde */
const shape = (content: Content): string[][] => splitParas(content.tokens, content.spans ?? []).map((part, index) => [`${content.spans?.[index].style}:${content.spans?.[index].indent}`, part.map((token) => (token.kind === "break" ? "⏎" : token.text)).join("")]);

test("biçimli alanda yazılan işaret metin olarak saklanır", () => {
  const mode: TextMode = { markup: true, lines: "single" };
  const typed = [text("5*3*2 ve {firma}")];
  const stored = tokensValue(typed, mode, vars);
  assert.equal(stored, "5\\*3*2 ve \\{firma}");
  assert.deepEqual(valueTokens(stored, mode, vars), typed);
  // Sınır saklanan yazılışla ölçülür: sunucu da onu sayar
  assert.equal(valueLength(typed, mode, vars), stored.length);
  // Değişken parçası değişken olarak kalır
  const withVar: Token[] = [text("Biz "), { kind: "var", name: "firma", text: "Europcar" }];
  assert.equal(tokensValue(withVar, mode, vars), "Biz {firma}");
  assert.deepEqual(valueTokens("Biz {firma}", mode, vars), withVar);
});

test("düz alanda işaretler olduğu gibi kalır", () => {
  const mode: TextMode = { markup: false, lines: "single" };
  assert.equal(tokensValue([text("Neden biz **x** {firma}")], mode, vars), "Neden biz **x** {firma}");
  assert.deepEqual(valueTokens("Neden biz **x** {firma}", mode, vars), [text("Neden biz **x** {firma}")]);
  // Tek satırlı alanda satır sonu boşluktur
  assert.deepEqual(valueTokens("bir\niki", mode, vars), [text("bir iki")]);
  assert.deepEqual(valueTokens("bir\niki", { markup: true, lines: "single" }, vars), [text("bir iki")]);
});

test("çok satırlı ve paragraflı alan", () => {
  assert.deepEqual(plainTokens("bir\r\niki", "multi"), [text("bir"), br, text("iki")]);
  assert.equal(tokensValue([text("bir"), br, text("iki")], { markup: false, lines: "multi" }, vars), "bir\niki");
  // Paragraflar boş satırla ayrılır; fazlası ve kenar boşlukları temizlenir
  assert.equal(tidyParagraphs("  bir \n\n\n\n iki\n \n"), "bir\n\niki");
  const mode: TextMode = { markup: true, lines: "paragraphs" };
  const tokens = valueTokens("bir\nsatır\n\niki", mode, vars);
  assert.deepEqual(tokens, [text("bir"), br, text("satır"), br, br, text("iki")]);
  assert.deepEqual(paragraphsOf(tokens), [[text("bir"), br, text("satır")], [text("iki")]]);
  assert.equal(tokensValue([...tokens, br, br], mode, vars), "bir\nsatır\n\niki");
  assert.deepEqual(paragraphsOf([]), [[]]);
  assert.equal(hasBreak(tokens, 0, 3), false);
  assert.equal(hasBreak(tokens, 0, 4), true);
});

test("alanın sınırı tanımdan, yoksa türünden gelir", () => {
  assert.equal(fieldMax({ type: "text", name: "a", label: "A", max: 60 }), 60);
  assert.equal(fieldMax({ type: "text", name: "a", label: "A" }), 300);
  assert.equal(fieldMax({ type: "text", name: "a", label: "A", multiline: true }), 2000);
});

/* ─── Paragrafların biçimi (Metin bloğu) ─── */

const paras: TextMode = { markup: true, lines: "paragraphs", paras: true };

test("biçimli paragraflar okunur ve aynı yazıma döner", () => {
  const value = "## Başlık\n\nBir **kalın**\nsatır\n\n- madde\n\n  - alt\n\n#1 bir\n\n> Söz\n\n#mono kod";
  const content = valueContent(value, paras, vars);
  assert.deepEqual(shape(content), [
    ["h2:0", "Başlık"],
    ["p2:0", "Bir kalın⏎satır"],
    ["ul:0", "madde"],
    ["ul:1", "alt"],
    ["ol:0", "bir"],
    ["quote:0", "Söz"],
    ["mono:0", "kod"],
  ]);
  assert.equal(contentValue(content, paras, vars), value);
  assert.equal(contentLength(content, paras, vars), value.length);
  // İşaretsiz metin önceki gibi okunur; boş değer tek boş paragraftır
  assert.equal(contentValue(valueContent("bir\n\niki", paras, vars), paras, vars), "bir\n\niki");
  assert.deepEqual(valueContent("", paras, vars), { tokens: [], spans: [span("p2", 0)] });
});

test("yazılan işaret harfiyle başlayan düz paragraf kaçışla saklanır; boş düz paragraf atılır, boş başlık kalır", () => {
  const content: Content = { tokens: joinParas([[text("# değil")], [], [text("  ")], []]), spans: [span("p2", 7), span("p2", 0), span("p2", 2), span("h3", 0)] };
  const stored = contentValue(content, paras, vars);
  assert.equal(stored, "\\# değil\n\n### ");
  assert.deepEqual(shape(valueContent(stored, paras, vars)), [
    ["p2:0", "# değil"],
    ["h3:0", ""],
  ]);
});

test("paragrafın kendi satır sonu sınırın yanında da kendisinde kalır", () => {
  // "a⏎" + yeni paragraf "b": art arda üç satır sonu; boylar olmadan satır sonu ikinci paragrafa geçerdi
  const content: Content = { tokens: [text("a"), br, br, br, text("b")], spans: [span("h2", 2), span("p2", 1)] };
  assert.deepEqual(shape(content), [
    ["h2:0", "a⏎"],
    ["p2:0", "b"],
  ]);
  assert.deepEqual(spanAt(content.spans ?? [], 2), { index: 0, offset: 2 });
  assert.deepEqual(spanAt(content.spans ?? [], 3), { index: 1, offset: 0 });
  assert.deepEqual(spanAt(content.spans ?? [], 4), { index: 1, offset: 0 });
});

test("Enter paragrafı böler: başlığın sonunda düz paragraf, maddenin sonunda madde, başında öne boş paragraf", () => {
  const heading = valueContent("## Başlık", paras, vars);
  const [head, tail] = enterFormats({ style: "h2", indent: 0 }, 6, 6);
  const split = spliceContent(heading, 6, 6, [br, br], [head, tail]);
  assert.deepEqual(shape(split), [
    ["h2:0", "Başlık"],
    ["p2:0", ""],
  ]);
  assert.deepEqual(enterFormats({ style: "ul", indent: 1 }, 3, 3), [
    { style: "ul", indent: 1 },
    { style: "ul", indent: 1 },
  ]);
  assert.deepEqual(enterFormats({ style: "h1", indent: 0 }, 0, 4), [
    { style: "p2", indent: 0 },
    { style: "h1", indent: 0 },
  ]);
  assert.deepEqual(enterFormats({ style: "quote", indent: 0 }, 2, 4), [
    { style: "quote", indent: 0 },
    { style: "quote", indent: 0 },
  ]);
});

test("paragraflar arası silme ilk paragrafın biçimini korur; çok paragraflı yapıştırma yeni paragraflar açar", () => {
  const content = valueContent("# Bir\n\n- iki\n\nüç", paras, vars);
  // "Bi|r" … "i|ki": baştaki başlık kalır, sondaki maddenin kalanı ona katılır
  const merged = spliceContent(content, 2, 6, []);
  assert.deepEqual(shape(merged), [
    ["h1:0", "Biki"],
    ["p2:0", "üç"],
  ]);
  assert.equal(contentValue(merged, paras, vars), "# Biki\n\nüç");
  // Maddenin ortasına iki paragraflı metin: ilki maddeye katılır, ikincisi yeni madde olur, maddenin kalanını alır
  const pasted = spliceContent(content, 6, 6, plainTokens("X\n\nY", "paragraphs"));
  assert.deepEqual(shape(pasted), [
    ["h1:0", "Bir"],
    ["ul:0", "iX"],
    ["ul:0", "Yki"],
    ["p2:0", "üç"],
  ]);
  // Tek parçalı değişiklik paragraf sayısını değiştirmez
  assert.deepEqual(shape(spliceContent(content, 0, 1, [text("B")])), shape(content));
  // Boş paragraf ardındakiyle birleşince (başlığın başında ⌫) kalan ardındakinin biçimidir
  const blank = valueContent("a\n\n## \n\n### Başlık", paras, vars);
  assert.deepEqual(shape(spliceContent(blank, 3, 5, [])), [
    ["p2:0", "a"],
    ["h3:0", "Başlık"],
  ]);
  // Paragraflarının biçimi olmayan içerikte değiştirme düzdür
  assert.deepEqual(spliceContent({ tokens: [text("ab")], spans: null }, 1, 1, [br, br]), { tokens: [text("a"), br, br, text("b")], spans: null });
});

test("biçim ve liste düğmeleri; seçimin değdiği paragraflar", () => {
  const spans = [span("p2", 3), span("p2", 3), span("ul", 3)];
  // İkinci paragrafın başında biten seçim onu kapsamaz
  assert.deepEqual(paraRange(spans, { start: 0, end: 5 }), { from: 0, to: 0 });
  assert.deepEqual(paraRange(spans, { start: 0, end: 6 }), { from: 0, to: 1 });
  assert.deepEqual(paraRange(spans, { start: 6, end: 6 }), { from: 1, to: 1 });
  assert.deepEqual(
    toggleStyle(spans, 0, 1, "ul").map((entry) => entry.style),
    ["ul", "ul", "ul"],
  );
  assert.deepEqual(
    toggleStyle(restyle(spans, 0, 1, "ul"), 0, 2, "ul").map((entry) => entry.style),
    ["p2", "p2", "p2"],
  );
  // Madde numaralı maddeye dönerken girintisini korur, başlık olurken bırakır
  assert.deepEqual(restyle([span("ul", 1, 1)], 0, 0, "ol"), [span("ol", 1, 1)]);
  assert.deepEqual(restyle([span("ul", 1, 1)], 0, 0, "h2"), [span("h2", 1)]);
  assert.deepEqual(paraState(spans, { start: 0, end: 0 }), { style: "p2", list: false, canIndent: false, canOutdent: false });
  assert.equal(paraState(spans, { start: 0, end: 11 }).style, null);
});

test("girinti: ilk madde üstündekinden en çok bir düzey derin; alt maddeler birlikte kayar", () => {
  const list = [span("ul", 1), span("ul", 1), span("ul", 1, 1), span("ul", 1)];
  // İlk madde içeri giremez: üstünde madde yok
  assert.equal(shiftIndent(list, 0, 0, 1), null);
  // İkinci madde alt maddesiyle birlikte içeri
  assert.deepEqual(
    shiftIndent(list, 1, 1, 1)?.map((entry) => entry.indent),
    [0, 1, 2, 0],
  );
  // Girintisiz madde dışarı çıkamaz; alt madde çıkar
  assert.equal(shiftIndent(list, 1, 1, -1), null);
  assert.deepEqual(
    shiftIndent(list, 2, 2, -1)?.map((entry) => entry.indent),
    [0, 0, 0, 0],
  );
  // En derin düzeydeki madde daha içeri giremez
  assert.equal(shiftIndent([span("ul", 1), span("ul", 1, 1), span("ul", 1, 2), span("ul", 1, 2)], 3, 3, 1), null);
  // Madde olmayan paragrafta girinti yok
  assert.equal(shiftIndent([span("p2", 1)], 0, 0, 1), null);
});
