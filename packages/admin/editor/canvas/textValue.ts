/*
 * Yerinde yazmanın değer yarısı: alanın saklanan değeri ile yazılırken tutulan parçalar (../../core/markup.ts
 * `Token`) arasındaki dönüşüm. DOM yoktur (düğümlerin işi ./textDom.ts'tedir): fonksiyonlar saftır, tarayıcısız
 * sınanabilir.
 *
 * Alanın iki türü vardır: biçimli (`markup: true`; değer markup.ts'in satır içi biçimidir) ve düz (değer metnin
 * kendisidir, `*` ve `{…}` olduğu gibi kalır). Satırların üç düzeni vardır:
 *
 *   single      tek satır: değerde satır sonu yoktur
 *   multi       çok satırlı: satır sonu bir `break` parçasıdır (`\n`, `<br>`)
 *   paragraphs  paragraflı (Metin bloğu gibi, ögenin çocukları `<p>`): paragraflar boş bir satırla ayrılır (`\n\n`,
 *               art arda iki `break`); paragrafın içindeki tek satır sonu satırı kırar
 *
 * Paragraflarının biçimi olan alanda (`paras: true`, Metin bloğu; ../../core/paras.ts) her paragrafın bir biçimi
 * (başlık, paragraf boyu, eş aralıklı, alıntı, liste maddesi) ve maddede girintisi vardır. Parçalar yine düz bir
 * dizidir, paragraflar aralarında iki `break` ile; biçimler ve paragrafların boyu (birimle) yanlarında ayrı bir
 * listededir (`ParaSpan`, `Content.spans`). Sınırı boylar söyler, satır sonlarının sayısı değil: paragrafın kendi
 * satır sonu sınırın yanında durabilir ("a⏎" ardından yeni paragraf: art arda üç `break`), sınır onlardan
 * okunamazdı. Paragrafların sayısını değiştiren her iş (Enter, yapıştırma, paragraflar arası silme) bu yüzden
 * `spliceContent`'ten geçer; biçim işleri (`restyle`, `shiftIndent`) yalnız listeyi değiştirir, parçalara dokunmaz.
 */
import { replaceRange, serialize, textLength, tidy, tokenize, type MarkPatch, type Marks, type Token, type Vars } from "../../core/markup";
import { isHeadingStyle, isListStyle, MAX_INDENT, parseParas, serializeParas, type Para, type ParaStyle } from "../../core/paras";
import { LIMITS, type TextField } from "../../core/types";

export type Lines = "single" | "multi" | "paragraphs";

export interface TextMode {
  /** Biçimli alan: kalın, eğik, vurgu, renk, bağlantı ve değişken taşır */
  markup: boolean;
  lines: Lines;
  /** Paragrafların biçimi vardır (`TextField.paras`); yalnız `paragraphs` düzeninde */
  paras?: boolean;
}

/** Seçim, birimle (markup.ts: bir karakter, bir değişken ya da bir satır sonu = 1). `backward`: odak başta */
export interface UnitRange {
  start: number;
  end: number;
  backward?: boolean;
}

/** Bir paragrafın biçimi: paras.ts'in biçimi ve girinti (yalnız maddede 0'dan büyük) */
export interface ParaFormat {
  style: ParaStyle;
  indent: number;
}

/** Bir paragrafın biçimi ve boyu, birimle (paragraflar arasındaki iki satır sonu sayılmaz) */
export interface ParaSpan extends ParaFormat {
  size: number;
}

/** Yazılanın tamamı: parçalar ve, paragraflarının biçimi olan alanda, paragrafların sırasıyla biçimi ve boyu */
export interface Content {
  tokens: Token[];
  spans: ParaSpan[] | null;
}

const BREAK: Token = { kind: "break" };

const PLAIN: ParaFormat = { style: "p2", indent: 0 };

/** Alanın en çok uzunluğu: tanımdaki `max`, yoksa tek satırda 300, çok satırda 2000 */
export const fieldMax = (field: TextField): number => field.max ?? (field.multiline ? LIMITS.text : LIMITS.line);

/**
 * Paragraflı değerin temiz hâli, Metin bloğunun çizdiği gibi: boş (ya da yalnız boşluk taşıyan) satırla ayrılmış,
 * kırpılmış, boş paragrafı atılmış paragraflar.
 */
export const tidyParagraphs = (value: string): string =>
  value
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .join("\n\n");

/** Düz metnin parçaları: satır sonları satır düzenine göre `break` ya da boşluk olur */
export const plainTokens = (text: string, lines: Lines): Token[] => {
  const normalized = text.replace(/\r\n?/g, "\n");
  if (lines === "single") return tidy([{ kind: "text", text: normalized.replace(/\n+/g, " ") }]);
  // Paragraflıda üç ve daha çok satır sonu tek bir paragraf sınırıdır
  const source = lines === "paragraphs" ? normalized.replace(/\n{3,}/g, "\n\n") : normalized;
  const out: Token[] = [];
  source.split("\n").forEach((line, index) => {
    if (index > 0) out.push(BREAK);
    if (line) out.push({ kind: "text", text: line });
  });
  return tidy(out);
};

/** Saklanan değerin parçaları */
export const valueTokens = (value: string, mode: TextMode, vars: Vars): Token[] => {
  const text = mode.lines === "paragraphs" ? tidyParagraphs(value) : value;
  if (!mode.markup) return plainTokens(text, mode.lines);
  const tokens = tokenize(text, vars);
  return mode.lines === "single" ? tidy(tokens.map((token): Token => (token.kind === "break" ? { kind: "text", text: " " } : token))) : tokens;
};

/**
 * Parçaların ham metni: biçimli alanda markup.ts'in yazılışı, düz alanda metnin kendisi. `vars` okurken kullanılan
 * değişkenlerdir: kişinin elle yazdığı `{firma}` değişkene dönüşmesin diye ters bölüyle yazılır (markup.ts `serialize`).
 */
const rawValue = (tokens: readonly Token[], mode: TextMode, vars: Vars): string =>
  mode.markup ? serialize(tokens, vars) : tokens.map((token) => (token.kind === "break" ? "\n" : token.text)).join("");

/** Parçaların saklanacak değeri */
export const tokensValue = (tokens: readonly Token[], mode: TextMode, vars: Vars): string => {
  const raw = rawValue(tokens, mode, vars);
  return mode.lines === "paragraphs" ? tidyParagraphs(raw) : raw;
};

/** Sınırla karşılaştırılan uzunluk: temizlenmeden önceki metin (saklanan hiçbir zaman bundan uzun değildir) */
export const valueLength = (tokens: readonly Token[], mode: TextMode, vars: Vars): number => rawValue(tokens, mode, vars).length;

/**
 * Paragraflara bölme: art arda iki satır sonu bir paragraf sınırıdır, soldan eşlenir (üç satır sonu: sınır ve yeni
 * paragrafın başında bir satır sonu). Hiç parça yoksa tek boş paragraf.
 */
export const paragraphsOf = (tokens: readonly Token[]): Token[][] => {
  const out: Token[][] = [[]];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.kind === "break" && tokens[index + 1]?.kind === "break") {
      out.push([]);
      index += 1;
      continue;
    }
    out[out.length - 1].push(token);
  }
  return out;
};

/** Birim aralığında (`start` dahil, `end` hariç) satır sonu var mı */
export const hasBreak = (tokens: readonly Token[], start: number, end: number): boolean => {
  let at = 0;
  for (const token of tokens) {
    if (at >= end) return false;
    const size = token.kind === "text" ? token.text.length : 1;
    if (token.kind === "break" && at >= start) return true;
    at += size;
  }
  return false;
};

/** Biçime değişikliği uygular: verilen alan yazılır, `null` olan kalkar (markup.ts `setMarks` ile aynı kural) */
export const patchMarks = (marks: Marks, patch: MarkPatch): Marks => {
  const next: Record<string, unknown> = { ...marks };
  for (const [name, value] of Object.entries(patch)) {
    if (value === null || value === undefined) delete next[name];
    else next[name] = value;
  }
  return next as Marks;
};

/** İki parça dizisi aynı mı */
export const sameTokens = (a: readonly Token[], b: readonly Token[]): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

export const caret = (at: number): UnitRange => ({ start: at, end: at });

/* ─── Paragrafların biçimi ─── */

const unitsOf = (token: Token): number => (token.kind === "text" ? token.text.length : 1);

/** Parçaların `[from, to)` birim aralığı; kenara düşen metin bölünür */
export const sliceUnits = (tokens: readonly Token[], from: number, to: number): Token[] => {
  const out: Token[] = [];
  let at = 0;
  for (const token of tokens) {
    const size = unitsOf(token);
    const start = Math.max(from, at) - at;
    const end = Math.min(to, at + size) - at;
    at += size;
    if (start >= end) continue;
    out.push(token.kind === "text" ? { ...token, text: token.text.slice(start, end) } : token);
  }
  return out;
};

/** Paragrafların parçaları art arda, aralarında birer paragraf sınırı (iki satır sonu) */
export const joinParas = (parts: readonly (readonly Token[])[]): Token[] => tidy(parts.flatMap((part, index) => (index > 0 ? [BREAK, BREAK, ...part] : [...part])));

/** Parçaları paragraflarına böler: her paragraf boyu kadardır, aralarındaki iki birim sınırdır */
export const splitParas = (tokens: readonly Token[], spans: readonly ParaSpan[]): Token[][] => {
  let at = 0;
  return spans.map((span) => {
    const part = sliceUnits(tokens, at, at + span.size);
    at += span.size + 2;
    return part;
  });
};

/** Paragrafın başladığı birim */
export const spanStart = (spans: readonly ParaSpan[], index: number): number => spans.slice(0, index).reduce((total, span) => total + span.size + 2, 0);

/** Birimin paragrafı ve paragraftaki yeri. Sınırın ortası (iki satır sonunun arası) sonraki paragrafın başıdır */
export const spanAt = (spans: readonly ParaSpan[], at: number): { index: number; offset: number } => {
  let start = 0;
  for (let index = 0; index < spans.length; index += 1) {
    const end = start + spans[index].size;
    if (at <= end || index === spans.length - 1) return { index, offset: Math.min(spans[index].size, Math.max(0, at - start)) };
    start = end + 2;
  }
  return { index: 0, offset: 0 };
};

/**
 * Boylar parçalarla uyuşuyor mu: uyuşuyorsa olduğu gibi döner. Uyuşmuyorsa (olmamalı) paragraflar satır
 * sonlarından yeniden çıkarılır, biçimler sırayla kalır, artan paragraf düz paragraftır.
 */
export const fitSpans = (tokens: readonly Token[], spans: readonly ParaSpan[]): ParaSpan[] => {
  const total = spans.reduce((sum, span) => sum + span.size, 0) + 2 * Math.max(0, spans.length - 1);
  if (spans.length && total === textLength(tokens)) return [...spans];
  return paragraphsOf(tokens).map((part, index) => ({ ...(spans[index] ? formatOf(spans[index]) : PLAIN), size: textLength(part) }));
};

export const formatOf = (span: ParaFormat): ParaFormat => ({ style: span.style, indent: isListStyle(span.style) ? span.indent : 0 });

/** Paragrafın ardından açılan paragrafın biçimi: başlık ve alıntıdan sonra düz paragraf, öteki biçimler sürer */
export const nextFormat = (format: ParaFormat): ParaFormat => (isHeadingStyle(format.style) || format.style === "quote" ? { ...PLAIN } : formatOf(format));

/**
 * Enter'ın böldüğü paragrafın iki yarısının biçimi. `offset` imlecin paragraftaki yeri, `size` paragrafın (seçim
 * silindikten sonraki) boyu: sonunda bölünen paragrafın ardına `nextFormat` (başlıktan sonra düz paragraf, maddeden
 * sonra madde), dolu paragrafın başında bölünenin önüne boş bir `nextFormat`, ortada iki yarı da aynı biçim.
 */
export const enterFormats = (format: ParaFormat, offset: number, size: number): [ParaFormat, ParaFormat] => {
  if (offset >= size) return [formatOf(format), nextFormat(format)];
  if (offset === 0) return [nextFormat(format), formatOf(format)];
  return [formatOf(format), formatOf(format)];
};

/**
 * Aralığı `insert` ile değiştirir. Paragraflarının biçimi olan içerikte `insert` paragraflarına ayrılır (art arda iki
 * satır sonu sınırdır): aralığın başındaki paragrafın başı ilk parçayla, sonundaki paragrafın kalanı son parçayla
 * birleşir, arada kalan paragraflar düşer. Ortaya çıkan paragrafların biçimi `formats`'tır (parça başına); verilmezse
 * ilki aralığın başındaki paragrafın biçimidir (o paragraf boşsa sonundakinin: boş satırı ⌫ ya da ⌦ ile silmek
 * ardındaki başlığı bozmaz), ötekiler onun `nextFormat`'ı. Öteki içerikte `replaceRange`'dir.
 */
export const spliceContent = (content: Content, start: number, end: number, insert: readonly Token[], formats?: readonly ParaFormat[]): Content => {
  if (!content.spans) return { tokens: replaceRange(content.tokens, start, end, insert), spans: null };
  const spans = fitSpans(content.tokens, content.spans);
  const all = splitParas(content.tokens, spans);
  const from = spanAt(spans, Math.min(start, end));
  const to = spanAt(spans, Math.max(start, end));
  const parts = paragraphsOf(insert);
  parts[0] = [...sliceUnits(all[from.index], 0, from.offset), ...parts[0]];
  parts[parts.length - 1] = [...parts[parts.length - 1], ...sliceUnits(all[to.index], to.offset, spans[to.index].size)];
  const base = formatOf(spans[from.index].size === 0 && to.index > from.index ? spans[to.index] : spans[from.index]);
  const made = parts.map((part, index): ParaSpan => ({ ...formatOf(formats?.[index] ?? (index > 0 ? nextFormat(base) : base)), size: textLength(part) }));
  all.splice(from.index, to.index - from.index + 1, ...parts);
  return { tokens: joinParas(all), spans: [...spans.slice(0, from.index), ...made, ...spans.slice(to.index + 1)] };
};

/**
 * Seçimin değdiği paragraflar: ilk ve son sıra. Bir sonraki paragrafın en başında biten seçim (paragrafın tamamını
 * sonundaki sınırla birlikte seçmek) o paragrafı kapsamaz.
 */
export const paraRange = (spans: readonly ParaSpan[], range: UnitRange): { from: number; to: number } => {
  const first = spanAt(spans, Math.min(range.start, range.end));
  const last = spanAt(spans, Math.max(range.start, range.end));
  const to = range.start !== range.end && last.index > first.index && last.offset === 0 ? last.index - 1 : last.index;
  return { from: first.index, to };
};

/** `from` … `to` paragraflarına biçim verir. Madde maddeye dönerken girintisini korur; öteki her biçim girintisizdir */
export const restyle = (spans: readonly ParaSpan[], from: number, to: number, style: ParaStyle): ParaSpan[] =>
  spans.map((span, index) => (index < from || index > to ? span : { ...span, style, indent: isListStyle(style) && isListStyle(span.style) ? span.indent : 0 }));

/** Liste ya da alıntı düğmesi: paragrafların hepsi o biçimdeyse düz paragrafa döner, değilse o biçimi alır */
export const toggleStyle = (spans: readonly ParaSpan[], from: number, to: number, style: ParaStyle): ParaSpan[] =>
  restyle(spans, from, to, spans.slice(from, to + 1).every((span) => span.style === style) ? "p2" : style);

/**
 * Maddelerin girintisini bir düzey değiştirir; seçimdeki maddelerin ardından gelen daha derin maddeler (alt maddeleri)
 * de birlikte kayar. İçeri: ilk madde üstündeki maddeden en çok bir düzey derin olabilir, hiçbir madde `MAX_INDENT`'i
 * aşamaz. Dışarı: seçimdeki maddelerin hepsi girintisizse olmaz; girintisiz madde yerinde kalır. Seçimde madde yoksa
 * ya da iş olmuyorsa `null`.
 */
export const shiftIndent = (spans: readonly ParaSpan[], from: number, to: number, delta: 1 | -1): ParaSpan[] | null => {
  const items: number[] = [];
  for (let index = from; index <= to && index < spans.length; index += 1) if (isListStyle(spans[index].style)) items.push(index);
  if (!items.length) return null;
  const base = Math.min(...items.map((index) => spans[index].indent));
  let last = Math.max(to, items[items.length - 1]);
  while (last + 1 < spans.length && isListStyle(spans[last + 1].style) && spans[last + 1].indent > base) last += 1;
  const moved = spans.map((span, index) => index >= from && index <= last && isListStyle(span.style));
  if (delta > 0) {
    const first = items[0];
    const above = first > 0 && isListStyle(spans[first - 1].style) ? spans[first - 1].indent : -1;
    if (spans[first].indent > above) return null;
    if (spans.some((span, index) => moved[index] && span.indent >= MAX_INDENT)) return null;
  } else if (items.every((index) => spans[index].indent === 0)) return null;
  return spans.map((span, index) => (moved[index] ? { ...span, indent: Math.min(MAX_INDENT, Math.max(0, span.indent + delta)) } : span));
};

/** Araç çubuğunun paragraf hâli */
export interface ParaState {
  /** Seçimdeki paragrafların ortak biçimi; karışıksa `null` */
  style: ParaStyle | null;
  /** Seçimde liste maddesi var: girinti düğmeleri görünür */
  list: boolean;
  canIndent: boolean;
  canOutdent: boolean;
}

export const paraState = (spans: readonly ParaSpan[], range: UnitRange): ParaState => {
  const { from, to } = paraRange(spans, range);
  const chosen = spans.slice(from, to + 1);
  const style = chosen.every((span) => span.style === chosen[0]?.style) ? (chosen[0]?.style ?? null) : null;
  return {
    style,
    list: chosen.some((span) => isListStyle(span.style)),
    canIndent: shiftIndent(spans, from, to, 1) !== null,
    canOutdent: shiftIndent(spans, from, to, -1) !== null,
  };
};

/* ─── İçerik ↔ değer ─── */

/** Saklanan değerin içeriği. Paragraflarının biçimi olan alanda değer paras.ts'le okunur; boş değer tek boş paragraftır */
export const valueContent = (value: string, mode: TextMode, vars: Vars): Content => {
  if (!mode.paras) return { tokens: valueTokens(value, mode, vars), spans: null };
  const paras = parseParas(value);
  if (!paras.length) return { tokens: [], spans: [{ ...PLAIN, size: 0 }] };
  const parts = paras.map((para) => (mode.markup ? tokenize(para.text, vars) : plainTokens(para.text, "multi")));
  return { tokens: joinParas(parts), spans: paras.map((para, index) => ({ ...formatOf(para), size: textLength(parts[index]) })) };
};

/**
 * İçeriğin saklanacak değeri. Paragraflarının biçimi olan alanda her paragraf kırpılır ve paras.ts'le yazılır; boş düz
 * paragraf atılır (okurken de atılırdı), boş biçimli paragraf kalır (yazılmayı bekleyen başlık ya da madde).
 */
export const contentValue = (content: Content, mode: TextMode, vars: Vars): string => {
  if (!content.spans) return tokensValue(content.tokens, mode, vars);
  const spans = fitSpans(content.tokens, content.spans);
  const parts = splitParas(content.tokens, spans);
  const paras: Para[] = [];
  spans.forEach((span, index) => {
    const text = rawValue(parts[index], mode, vars).trim();
    if (text || span.style !== "p2") paras.push({ ...formatOf(span), text });
  });
  return serializeParas(paras);
};

/** Sınırla karşılaştırılan uzunluk; paragraflarının biçimi olan alanda saklanacak değerin kendisi (işaretleriyle) */
export const contentLength = (content: Content, mode: TextMode, vars: Vars): number => (content.spans ? contentValue(content, mode, vars).length : valueLength(content.tokens, mode, vars));

export const sameContent = (a: Content, b: Content): boolean => sameTokens(a.tokens, b.tokens) && (a.spans === b.spans || JSON.stringify(a.spans) === JSON.stringify(b.spans));
