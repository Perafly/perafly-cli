/*
 * Metin alanlarının satır içi biçimi.
 *
 * Bir blok metni düz metindir; içinde HTML yoktur ve HTML olarak basılmaz. `markup: true` olan alanlarda birkaç
 * işaret anlam taşır:
 *
 *   *vurgu*              başlıktaki renkli sözcükler
 *   **kalın**            kalın metin
 *   [metin](/adres)      bağlantı; adres `safeHref`'ten geçer
 *   [metin]{b i}         biçimli parça: `b` kalın, `i` eğik, `s` üstü çizili, `m` vurgu, `h1` … `h6` vurgu kalemi
 *                        (`HIGHLIGHTS`), `#c2410c` ya da `@3` renk (palet sırası). Birden çoğu boşlukla ayrılır;
 *                        ardından adres gelebilir: `[metin]{b}(/adres)`
 *   {firma}              değişken: site ayarlarından gelen değer (hangileri olduğunu çizen taraf söyler)
 *   satır sonu           çok satırlı alanda yeni satır
 *   \*  \[  \{  \(  \\       işaretin kendisi: başına ters bölü gelen işaret anlam taşımaz ("5\*3\*2" → 5*3*2)
 *
 * İşaretler iç içe yazılmaz: bir parçanın birden çok biçimi varsa hepsi aynı köşeli ayraçta söylenir. Böylece metin
 * tek yönde okunur ve yazılır: `tokenize` metni parçalarına ayırır, `serialize` parçalardan aynı metni kurar.
 * Tuvalde yerinde yazma (../editor/canvas) parçalar üzerinde çalışır: seçime biçim vermek `setMarks`'tır.
 * Yerinde yazılan metin göründüğü gibidir: kişinin yazdığı `*`, `[` ya da `{firma}` işaret değil metindir, `serialize`
 * onu ters bölüyle yazar ki sonraki okumada biçime dönüşmesin.
 *
 * Parçaları ögeye çeviren builder/blocks/Rich.tsx'tir. Çıktı hiçbir zaman `dangerouslySetInnerHTML` ile basılmaz:
 * yazılan metin sayfaya kod sokamaz.
 */
import type { UiLang } from "./lang";
import { isColor } from "./look";
import { safeHref } from "./url";

/** Bir parçanın biçimi. Birden çoğu birlikte olabilir; hiçbiri olmayan parça düz metindir */
export interface Marks {
  /** Vurgu: sitenin renk geçişli yazısı */
  mark?: true;
  strong?: true;
  em?: true;
  strike?: true;
  /** Vurgu kalemi: `HIGHLIGHTS` listesinde 1'den başlayan sıra (sitede `pf-hl pf-hl-<sıra>`, ../react/text.css) */
  highlight?: number;
  /** Yazı rengi: onaltılık ya da palet sırası (`@3`; ./look.ts `colorCss`) */
  color?: string;
  /** Bağlantı adresi; `safeHref`'ten geçmiştir */
  href?: string;
}

export type Token =
  | { kind: "text"; text: string; marks?: Marks }
  /** Değeri bulunan değişken: `name` hangi değişken olduğunu söyler, `text` sitedeki değeridir */
  | { kind: "var"; name: string; text: string; marks?: Marks }
  | { kind: "break" };

/** Değişken adı → değeri */
export type Vars = Readonly<Record<string, string>>;

/* ─── Biçim ─── */

const HIGHLIGHT_LIST: readonly { label: Readonly<Record<UiLang, string>> }[] = [
  { label: { tr: "Fosforlu kalem", en: "Highlighter" } },
  { label: { tr: "Kalın alt çizgi", en: "Thick underline" } },
  { label: { tr: "Dalgalı alt çizgi", en: "Wavy underline" } },
  { label: { tr: "Çerçeve", en: "Box" } },
  { label: { tr: "Yuvarlak çerçeve", en: "Rounded box" } },
  { label: { tr: "Üstünü çiz", en: "Cross out" } },
];

/** Vurgu kalemleri `lang` dilindeki adlarıyla (düzenleyici `highlights(UI_LANG)` kullanır) */
export const highlights = (lang: UiLang): readonly { label: string }[] => HIGHLIGHT_LIST.map(({ label }) => ({ label: label[lang] }));

/**
 * Vurgu kalemleri: metnin altına ya da arkasına çizilen süs. Sıra kalıcıdır (belgede `h<sıra>` yazılır): yeni kalem
 * sona eklenir, var olanın yeri değişmez.
 */
export const HIGHLIGHTS: readonly { label: string }[] = highlights("tr");

const isHighlight = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= HIGHLIGHTS.length;

/** Köşeli ayraçtaki harfler ve karşılıkları, yazılış sırasıyla */
const FLAGS = [
  ["b", "strong"],
  ["i", "em"],
  ["s", "strike"],
  ["m", "mark"],
] as const;

/** Biçimin karşılaştırma anahtarı: aynı biçimdeki iki parça aynı anahtarı verir, düz metin boş metni */
export const markKey = (marks: Marks | undefined): string => {
  if (!marks) return "";
  let key = "";
  for (const [flag, name] of FLAGS) if (marks[name]) key += flag;
  if (marks.highlight) key += ` h${marks.highlight}`;
  if (marks.color) key += ` ${marks.color}`;
  if (marks.href) key += ` (${marks.href})`;
  return key;
};

/** Biçimin temiz hâli: geçersiz renk ve güvensiz adres atılır; hiçbir şey kalmadıysa `undefined` */
export const cleanMarks = (marks: Marks | undefined): Marks | undefined => {
  if (!marks) return undefined;
  const out: Marks = {};
  if (marks.mark) out.mark = true;
  if (marks.strong) out.strong = true;
  if (marks.em) out.em = true;
  if (marks.strike) out.strike = true;
  if (isHighlight(marks.highlight)) out.highlight = marks.highlight;
  if (isColor(marks.color)) out.color = marks.color.toLowerCase();
  const href = marks.href ? safeHref(marks.href) : "";
  if (href) out.href = href;
  return Object.keys(out).length ? out : undefined;
};

const attrMarks = (attrs: string | undefined): Marks => {
  const marks: Marks = {};
  for (const attr of attrs ? attrs.split(" ") : []) {
    const flag = FLAGS.find(([letter]) => letter === attr);
    if (flag) marks[flag[1]] = true;
    else if (/^h\d$/.test(attr)) marks.highlight = Number(attr.slice(1));
    else marks.color = attr;
  }
  return marks;
};

/* ─── Okuma ─── */

/** İşaretin içi boşlukla başlamaz ve bitmez: "5 * 3 * 2" bir vurgu değildir */
const INNER = "([^*\\s](?:[^*\\n]*[^*\\s])?)";

/** Ters bölüyle yazılabilen işaretler: `\*` yıldızın kendisidir. Başka bir harfin önündeki ters bölü olduğu gibi kalır */
const ESCAPABLE = "[\\\\*\\[{(]";

/** Köşeli ayracın ardındaki süslü ayraçta bir söz: biçim harfi ya da renk */
const ATTR = "(?:[bism]|h[1-9]|#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})|@[1-5])";

/**
 * Gruplar: 1 ters bölüyle yazılmış işaret, 2 kalın, 3 vurgu, 4 köşeli ayracın içi, 5 biçimler, 6 biçimlerin
 * ardındaki adres, 7 yalın bağlantının adresi, 8 değişken adı. Hiçbiri yoksa eşleşen satır sonudur.
 */
const PATTERN = new RegExp(
  `\\\\(${ESCAPABLE})|\\*\\*${INNER}\\*\\*|\\*${INNER}\\*|\\[([^\\]\\n]+)\\](?:\\{(${ATTR}(?: ${ATTR})*)\\}(?:\\(([^)\\s]+)\\))?|\\(([^)\\s]+)\\))|\\{([a-z][a-z0-9]*)\\}|\\r?\\n`,
  "g",
);

/** Bir işaretin içinde aranan: 1 ters bölüyle yazılmış işaret, 2 değişken adı */
const INSIDE = new RegExp(`\\\\(${ESCAPABLE})|\\{([a-z][a-z0-9]*)\\}`, "g");

const SIMPLE = new RegExp(`^${INNER}$`);

/** Metni parçalarına ayırır. Değeri bilinmeyen değişken yazıldığı gibi kalır */
export const tokenize = (value: string, vars: Vars = {}): Token[] => {
  const tokens: Token[] = [];
  const text = (piece: string, marks?: Marks) => {
    if (!piece) return;
    const last = tokens[tokens.length - 1];
    if (last?.kind === "text" && markKey(last.marks) === markKey(marks)) last.text += piece;
    else tokens.push(marks ? { kind: "text", text: piece, marks } : { kind: "text", text: piece });
  };
  /** Bir işaretin içi: değişkenler ayrı parçadır, ters bölüyle yazılan işaret kendisidir, başka işaret aranmaz */
  const label = (piece: string, marks?: Marks) => {
    let from = 0;
    for (const match of piece.matchAll(INSIDE)) {
      text(piece.slice(from, match.index), marks);
      from = match.index + match[0].length;
      if (match[1] !== undefined) {
        text(match[1], marks);
        continue;
      }
      const known = vars[match[2]];
      if (known === undefined) text(match[0], marks);
      else tokens.push(marks ? { kind: "var", name: match[2], text: known, marks } : { kind: "var", name: match[2], text: known });
    }
    text(piece.slice(from), marks);
  };
  let at = 0;
  for (const match of value.matchAll(PATTERN)) {
    text(value.slice(at, match.index));
    at = match.index + match[0].length;
    const [whole, escaped, strong, mark, bracket, attrs, styledHref, href, name] = match;
    if (escaped !== undefined) text(escaped);
    else if (strong !== undefined) label(strong, { strong: true });
    else if (mark !== undefined) label(mark, { mark: true });
    // Adresi güvensiz bağlantı bağlantı olmaz: metni kalır
    else if (bracket !== undefined) label(bracket, cleanMarks({ ...attrMarks(attrs), href: styledHref ?? href }));
    else if (name !== undefined) label(whole);
    else tokens.push({ kind: "break" });
  }
  text(value.slice(at));
  return tokens;
};

/** Metnin işaretsiz hâli: arama motoru açıklaması, alternatif metin, katman adı için */
export const plain = (value: string, vars: Vars = {}): string =>
  tokenize(value, vars)
    .map((token) => (token.kind === "break" ? " " : token.text))
    .join("")
    .replace(/\s+/g, " ")
    .trim();

/* ─── Yazma ───
 * Yazılan metin iki tür parçadan kurulur: kişinin metni (`literal`) ve bizim koyduğumuz işaretler (değişken, biçimli
 * parçanın bütünü). Kişinin metni okunurken işarete dönüşmemelidir: metin kurulduktan sonra `tokenize`'ın yapacağı
 * okuma soldan sağa izlenir ve kişinin metninde başlayan her eşleşmenin ilk harfi ters bölüyle yazılır. Böylece
 * yalnız gereken yerde kaçış olur: "5 * 3" olduğu gibi kalır, "5*3*2" `5\*3*2` olur.
 */

/** Yazılacak metnin bir parçası. `literal`: kişinin metni; değilse bizim koyduğumuz işaret, bütün olarak okunur */
interface Piece {
  text: string;
  literal: boolean;
}

/** Parçaların birleşik metni ve işaretlerin yeri: başladığı konum → bittiği konum */
const assemble = (pieces: readonly Piece[]): { text: string; units: Map<number, number> } => {
  const units = new Map<number, number>();
  let text = "";
  for (const piece of pieces) {
    if (!piece.text) continue;
    if (!piece.literal) units.set(text.length, text.length + piece.text.length);
    text += piece.text;
  }
  return { text, units };
};

/**
 * Parçaları, okununca aynı parçaları verecek biçimde yazar. `pattern` okuyanın düzenli ifadesidir (`PATTERN` ya da
 * işaretin içinde `INSIDE`): ilk grubu kaçışlı işaret, `name` grubu değişken adıdır.
 */
const protect = (pieces: readonly Piece[], pattern: RegExp, name: number, vars: Vars): string => {
  const { text, units } = assemble(pieces);
  let out = "";
  let at = 0;
  for (;;) {
    pattern.lastIndex = at;
    const hit = pattern.exec(text);
    if (!hit) break;
    const start = hit.index;
    const end = units.get(start);
    out += text.slice(at, start);
    if (end !== undefined) {
      // Bizim işaretimiz: bütün olarak geçer. Okuyan onu ardındaki metne uzatacaksa (`[a]{b}` ardından "(x)") uzantı kesilir
      out += text.slice(start, end);
      at = end;
      if (start + hit[0].length > end && text[end] === "(") {
        out += "\\(";
        at = end + 1;
      }
      continue;
    }
    at = start + 1;
    // Satır sonu ve değeri bilinmeyen değişken okunurken de metindir: olduğu gibi kalır
    const harmless = hit[0] === "\n" || hit[0] === "\r\n" || (hit[name] !== undefined && vars[hit[name]] === undefined);
    out += harmless ? text[start] : `\\${text[start]}`;
  }
  // Aynı ifadeyi `tokenize` da kullanır (`matchAll` konumu kopyalar): konum başa döner
  pattern.lastIndex = 0;
  return out + text.slice(at);
};

/** Aynı biçimdeki bir parçanın yazılışı. Köşeli ayracın içinde `]` ve satır sonu duramaz: çağıran böler */
const wrap = (label: string, marks: Marks): string => {
  if (!label) return "";
  const key = markKey(marks);
  if (key === "b" && SIMPLE.test(label)) return `**${label}**`;
  if (key === "m" && SIMPLE.test(label)) return `*${label}*`;
  const attrs = [...FLAGS.filter(([, name]) => marks[name]).map(([flag]) => flag), ...(marks.highlight ? [`h${marks.highlight}`] : []), ...(marks.color ? [marks.color] : [])].join(" ");
  return `[${label}]${attrs ? `{${attrs}}` : ""}${marks.href ? `(${marks.href})` : ""}`;
};

/** Biçimli bir parçanın içi, `]` ve satır sonundan bölünmüş hâliyle: her dilim ayrı işarettir, ayraç aralarında kalır */
const slices = (pieces: readonly Piece[]): (Piece[] | string)[] => {
  const out: (Piece[] | string)[] = [[]];
  for (const piece of pieces) {
    if (!piece.literal) {
      (out[out.length - 1] as Piece[]).push(piece);
      continue;
    }
    piece.text.split(/(\n|\])/).forEach((part, index) => {
      if (index % 2) out.push(part, []);
      else if (part) (out[out.length - 1] as Piece[]).push({ text: part, literal: true });
    });
  }
  return out;
};

/**
 * Parçalardan metni kurar: `tokenize`'ın tersi. Yan yana aynı biçimdeki parçalar tek işarette toplanır; değişken
 * `{ad}` olarak yazılır. Biçimli metnin içindeki `]` biçimin dışında kalır (işaretin içinde yazılamaz). `vars`
 * okurken verilecek değişkenlerdir: kişinin yazdığı `{firma}` yalnız `firma` bir değişkense ters bölüyle yazılır.
 */
export const serialize = (tokens: readonly Token[], vars: Vars = {}): string => {
  const pieces: Piece[] = [];
  let index = 0;
  while (index < tokens.length) {
    const first = tokens[index];
    if (first.kind === "break") {
      pieces.push({ text: "\n", literal: true });
      index += 1;
      continue;
    }
    const marks = cleanMarks(first.marks);
    const key = markKey(marks);
    const group: Piece[] = [];
    while (index < tokens.length) {
      const token = tokens[index];
      if (token.kind === "break" || markKey(cleanMarks(token.marks)) !== key) break;
      group.push(token.kind === "var" ? { text: `{${token.name}}`, literal: false } : { text: token.text.replace(/\r\n?/g, "\n"), literal: true });
      index += 1;
    }
    if (!marks) pieces.push(...group);
    else for (const slice of slices(group)) pieces.push(typeof slice === "string" ? { text: slice, literal: true } : { text: wrap(protect(slice, INSIDE, 2, vars), marks), literal: false });
  }
  return protect(pieces, PATTERN, 8, vars);
};

/* ─── Aralık işlemleri ───
 * Yerinde yazarken seçim bir aralıktır: `[start, end)`, birim sayısıyla. Metnin her karakteri bir birimdir;
 * değişken ve satır sonu birer birimdir.
 */

const unit = (token: Token): number => (token.kind === "text" ? token.text.length : 1);

/** Parçaların toplam boyu, birim olarak */
export const textLength = (tokens: readonly Token[]): number => tokens.reduce((total, token) => total + unit(token), 0);

const restyle = <T extends Exclude<Token, { kind: "break" }>>(token: T, marks: Marks | undefined): T => {
  const next = { ...token };
  const clean = cleanMarks(marks);
  if (clean) next.marks = clean;
  else delete next.marks;
  return next;
};

/** Yan yana aynı biçimdeki metinleri birleştirir, boş metni atar */
export const tidy = (tokens: readonly Token[]): Token[] => {
  const out: Token[] = [];
  for (const token of tokens) {
    if (token.kind === "break") {
      out.push(token);
      continue;
    }
    const clean = restyle(token, token.marks);
    if (clean.kind === "text") {
      if (!clean.text) continue;
      const last = out[out.length - 1];
      if (last?.kind === "text" && markKey(last.marks) === markKey(clean.marks)) {
        out[out.length - 1] = { ...last, text: last.text + clean.text };
        continue;
      }
    }
    out.push(clean);
  }
  return out;
};

/** Aralığa düşen parçaların biçimini `change` ile değiştirir; aralığın kenarındaki metin bölünür */
const mapRange = (tokens: readonly Token[], start: number, end: number, change: (marks: Marks) => Marks | undefined): Token[] => {
  const out: Token[] = [];
  let at = 0;
  for (const token of tokens) {
    const size = unit(token);
    const from = Math.max(start, at) - at;
    const to = Math.min(end, at + size) - at;
    at += size;
    if (token.kind === "break" || from >= to) out.push(token);
    else if (token.kind === "var") out.push(restyle(token, change(token.marks ?? {})));
    else {
      if (from > 0) out.push({ ...token, text: token.text.slice(0, from) });
      out.push(restyle({ ...token, text: token.text.slice(from, to) }, change(token.marks ?? {})));
      if (to < size) out.push({ ...token, text: token.text.slice(to) });
    }
  }
  return tidy(out);
};

/** Biçim değişikliği: verilen alan yazılır, `null` olan alan kalkar, verilmeyen alan olduğu gibi kalır */
export type MarkPatch = { [K in keyof Marks]?: Marks[K] | null };

/** Aralığın biçimini değiştirir: `setMarks(tokens, 0, 5, { strong: true })`, `{ href: null }` bağlantıyı kaldırır */
export const setMarks = (tokens: readonly Token[], start: number, end: number, patch: MarkPatch): Token[] =>
  mapRange(tokens, start, end, (marks) => {
    const next: Record<string, unknown> = { ...marks };
    for (const [name, value] of Object.entries(patch)) {
      if (value === null || value === undefined) delete next[name];
      else next[name] = value;
    }
    return next as Marks;
  });

/** Aralığın biçimini temizler; bağlantı kalır */
export const clearMarks = (tokens: readonly Token[], start: number, end: number): Token[] => mapRange(tokens, start, end, (marks) => (marks.href ? { href: marks.href } : undefined));

/**
 * Aralıktaki bütün parçalarda ortak olan biçim: araç çubuğunda hangi düğmenin basılı görüneceği. Boş aralıkta
 * (yalnız imleç) imlecin solundaki birimin biçimidir: kişi yazmaya oradan devam eder.
 */
export const rangeMarks = (tokens: readonly Token[], start: number, end: number): Marks => {
  let common: Marks | null = null;
  let at = 0;
  for (const token of tokens) {
    const size = unit(token);
    const hit = start >= end ? start > at && start <= at + size : Math.max(start, at) < Math.min(end, at + size);
    at += size;
    if (!hit || token.kind === "break") continue;
    const marks = token.marks ?? {};
    if (common === null) {
      common = { ...marks };
      continue;
    }
    for (const [, name] of FLAGS) if (!marks[name]) delete common[name];
    if (common.highlight !== marks.highlight) delete common.highlight;
    if (common.color !== marks.color) delete common.color;
    if (common.href !== marks.href) delete common.href;
  }
  return common ?? {};
};

/** `at` konumundaki bağlantının bütünü: aynı adresi taşıyan yan yana birimler; orada bağlantı yoksa `null` */
export const linkRange = (tokens: readonly Token[], at: number): { start: number; end: number; href: string } | null => {
  const spans: { start: number; end: number; href: string }[] = [];
  let offset = 0;
  for (const token of tokens) {
    const size = unit(token);
    const href = token.kind === "break" ? undefined : token.marks?.href;
    const last = spans[spans.length - 1];
    if (href && last && last.end === offset && last.href === href) last.end += size;
    else if (href) spans.push({ start: offset, end: offset + size, href });
    offset += size;
  }
  return spans.find((span) => at >= span.start && at <= span.end) ?? null;
};

/** Aralığı `insert` ile değiştirir: boş `insert` aralığı siler, boş aralık `insert`'ü araya koyar */
export const replaceRange = (tokens: readonly Token[], start: number, end: number, insert: readonly Token[]): Token[] => {
  const out: Token[] = [];
  let at = 0;
  let placed = false;
  const place = () => {
    if (placed) return;
    out.push(...insert);
    placed = true;
  };
  for (const token of tokens) {
    const size = unit(token);
    const from = at;
    at += size;
    if (from + size <= start) out.push(token);
    else if (from >= end) {
      place();
      out.push(token);
    } else if (token.kind === "text") {
      const head = token.text.slice(0, Math.max(0, start - from));
      const tail = token.text.slice(Math.min(size, end - from));
      if (head) out.push({ ...token, text: head });
      place();
      if (tail) out.push({ ...token, text: tail });
    } else place();
  }
  place();
  return tidy(out);
};
