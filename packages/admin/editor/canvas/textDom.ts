/*
 * Yerinde yazmanın DOM yarısı: parçalardan (../../core/markup.ts `Token`) yazılan ögenin içini kurar, tarayıcı
 * yerinde değiştirdikten sonra parçaları DOM'dan geri okur, birim (markup.ts'in aralık birimi: bir karakter, bir
 * değişken ya da bir satır sonu = 1) ile DOM'daki yer arasında çevirir. Değerle parçalar arasındaki iş ./textValue.ts'te.
 *
 * Kurulan DOM sitenin çizdiğiyle aynı görünür (builder/blocks/Rich.tsx): kalın `<strong>`, eğik `<em>`, üstü çizili
 * `<s>`, vurgu `text-gradient-brand`, renk satır içi stil, vurgu kalemi `pf-hl pf-hl-<sıra>`; biçimler dıştan içe vurgu
 * kalemi, renk, vurgu, kalın, eğik, üstü çizili. Paragraflarının biçimi olan alanda (Metin bloğu,
 * ../../core/paras.ts) her paragraf Metin bloğunun çizdiği ögedir, aynı sınıflarla (builder/blocks/elements/Text.tsx
 * `PARA_TAG`, `PARA_CLASS`): başlık `h1`…`h4`, paragraf `<p>`, alıntı `<blockquote>`, madde `ul`/`ol` içinde `<li>`,
 * girintili madde üstündeki maddenin içinde iç içe listede. Okurken her paragrafın biçimi ögesinden (etiket, sınıf,
 * listedeki derinlik), boyu birimle okunur (`Scan.spans`).
 * Farklar yazmanın gereğidir:
 *   - bağlantı gitmez: `<a>`'nın `href`'i yoktur, adres `data-pfw-href`'tedir; görünümü sitenin bağlantısıdır;
 *   - değişken bölünmez bir çiptir (`contenteditable="false"`, `data-pfw-var`): sitedeki değerini gösterir;
 *   - renk parçası rengin kendisini `data-pfw-color`'da taşır (palet sırası `@3` CSS'ten geri okunamaz);
 *   - boş satırın ve satır sonuyla biten satırın sonunda bir dolgu `<br>` durur: imleç oraya konabilsin.
 *
 * Okuma kuralı, tarayıcının çizimiyle aynıdır: bir satırın (kök, paragraf ya da blok öge) en sonundaki `<br>` satır
 * sonu sayılmaz (tarayıcı onu yeni satır olarak çizmez). Dolgu `<br>` da böylece kendiliğinden atlanır. Tarayıcının
 * bıraktıkları tolere edilir: başıboş `<br>`, `<div>`/`<p>`, `<b>`/`<i>`, `&nbsp;`, boş metin düğümleri; biçimi
 * bilinmeyen sarmalayıcıların yalnız içi okunur.
 */
import { PARA_CLASS } from "@site/text";
import { colorCss } from "../../core/look";
import { HIGHLIGHTS, markKey, tidy, type Marks, type Token, type Vars } from "../../core/markup";
import { isListStyle, LIST_CLASS, MAX_INDENT, PARA_TAG, paraTree, type ParaList, type ParaStyle } from "../../core/paras";
import { paragraphsOf, splitParas, type Content, type ParaSpan, type TextMode, type UnitRange } from "./textValue";

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

/** Kendi satırında duran ögeler: tarayıcı Enter'da ya da birleştirmede bunlardan birini bırakabilir */
const BLOCK_TAGS = new Set(["P", "DIV", "LI", "UL", "OL", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE", "SECTION", "ARTICLE", "HEADER", "FOOTER", "TABLE", "TR", "TD", "TH"]);

/** Kurulacak DOM'un biçimi: alanın türü ve özgün ögeden öğrenilenler */
export interface Shape {
  doc: Document;
  mode: TextMode;
  /** Paragrafların kalıbı: özgün `<p>` (sınıflarıyla kopyalanır); yoksa çıplak `<p>` */
  paragraph: Element | null;
  /** Bağlantının sınıfları */
  linkClass: string;
  /** Yazılan öge satır içi (`display: inline`): boş metne dolgu `<br>` konmaz, çevresindeki satırı kırardı */
  inline: boolean;
  /** Değişkenin okunur adı: çipin ipucu */
  label: (name: string) => string;
}

export interface DomPoint {
  node: Node;
  offset: number;
}

const isText = (node: Node): node is Text => node.nodeType === TEXT_NODE;
const isElement = (node: Node): node is Element => node.nodeType === ELEMENT_NODE;
const isBlock = (node: Node): boolean => isElement(node) && BLOCK_TAGS.has(node.tagName);
const isChip = (node: Node): boolean => isElement(node) && node.hasAttribute("data-pfw-var");

/* ─── Kurma ─── */

/** Biçimin öğeleri, içten dışa */
const wrap = (shape: Shape, marks: Marks | undefined, parts: Node[]): Node[] => {
  if (!marks) return parts;
  let nodes = parts;
  const put = (tag: string, setup?: (element: HTMLElement) => void) => {
    const element = shape.doc.createElement(tag);
    setup?.(element);
    element.append(...nodes);
    nodes = [element];
  };
  if (marks.strike) put("s");
  if (marks.em) put("em");
  if (marks.strong) put("strong");
  if (marks.mark) put("span", (element) => (element.className = "text-gradient-brand"));
  const color = marks.color;
  if (color)
    put("span", (element) => {
      element.setAttribute("data-pfw-color", color);
      element.style.color = colorCss(color);
    });
  if (marks.highlight) put("span", (element) => (element.className = `pf-hl pf-hl-${marks.highlight}`));
  return nodes;
};

const chip = (shape: Shape, name: string, text: string): HTMLElement => {
  const element = shape.doc.createElement("span");
  element.setAttribute("contenteditable", "false");
  element.setAttribute("data-pfw-var", name);
  element.className = "pfw-var";
  element.title = shape.label(name);
  // Değeri boş değişken de görünür kalır: yerini adıyla tutar
  element.textContent = text || `{${name}}`;
  return element;
};

/** Bir satırın (paragrafın) düğümleri; satır sonları `<br>` */
const line = (shape: Shape, tokens: readonly Token[]): Node[] => {
  const { doc, mode } = shape;
  const hrefOf = (token: Token): string | undefined => (mode.markup && token.kind !== "break" ? token.marks?.href : undefined);
  const keyOf = (token: Token): string => (mode.markup && token.kind !== "break" ? markKey(token.marks) : "");
  const out: Node[] = [];
  let index = 0;
  while (index < tokens.length) {
    const head = tokens[index];
    if (head.kind === "break") {
      out.push(doc.createElement("br"));
      index += 1;
      continue;
    }
    // Aynı adresi taşıyan yan yana parçalar tek bağlantıdır; içlerinde aynı biçimdekiler tek ögedir (Rich gibi)
    const href = hrefOf(head);
    const group: Node[] = [];
    while (index < tokens.length) {
      const first = tokens[index];
      if (first.kind === "break" || hrefOf(first) !== href) break;
      const key = keyOf(first);
      const parts: Node[] = [];
      while (index < tokens.length) {
        const next = tokens[index];
        if (next.kind === "break" || keyOf(next) !== key) break;
        parts.push(next.kind === "var" && mode.markup ? chip(shape, next.name, next.text) : doc.createTextNode(next.text));
        index += 1;
      }
      group.push(...wrap(shape, mode.markup ? first.marks : undefined, parts));
    }
    if (href) {
      const anchor = doc.createElement("a");
      anchor.setAttribute("data-pfw-href", href);
      anchor.className = shape.linkClass;
      anchor.append(...group);
      out.push(anchor);
    } else out.push(...group);
  }
  return out;
};

/** Satırı taşıyan öge: boş satırın ve satır sonuyla biten satırın sonunda dolgu `<br>` durur */
const filled = (shape: Shape, element: Element, tokens: readonly Token[]): Element => {
  element.append(...line(shape, tokens));
  if (!tokens.length || tokens[tokens.length - 1].kind === "break") element.append(shape.doc.createElement("br"));
  return element;
};

/** Paragraflarının biçimi olan içerik: her paragraf Metin bloğunun çizdiği öge, maddeler (iç içe) listelerde */
const buildParas = (shape: Shape, tokens: readonly Token[], spans: readonly ParaSpan[]): Node[] => {
  const parts = splitParas(tokens, spans);
  const paragraph = (index: number): Element => {
    const style = spans[index].style;
    const element = shape.doc.createElement(PARA_TAG[style]);
    if (PARA_CLASS[style]) element.className = PARA_CLASS[style];
    return filled(shape, element, parts[index]);
  };
  const list = (node: ParaList): Element => {
    const element = shape.doc.createElement(node.tag);
    element.className = LIST_CLASS;
    for (const item of node.items) {
      const entry = paragraph(item.index);
      for (const inner of item.lists) entry.append(list(inner));
      element.append(entry);
    }
    return element;
  };
  return paraTree(spans).map((node) => (typeof node === "number" ? paragraph(node) : list(node)));
};

/** İçerikten ögenin yeni çocukları */
export const build = (shape: Shape, content: Content): Node[] => {
  const tokens = tidy(content.tokens);
  if (content.spans) return buildParas(shape, tokens, content.spans);
  const filler = () => shape.doc.createElement("br");
  if (shape.mode.lines === "paragraphs") {
    return paragraphsOf(tokens).map((tokensOfParagraph) => {
      const paragraph = shape.paragraph ? (shape.paragraph.cloneNode(false) as Element) : shape.doc.createElement("p");
      paragraph.append(...line(shape, tokensOfParagraph));
      if (!tokensOfParagraph.length || tokensOfParagraph[tokensOfParagraph.length - 1].kind === "break") paragraph.append(filler());
      return paragraph;
    });
  }
  const nodes = line(shape, tokens);
  const last = tokens[tokens.length - 1];
  if (last?.kind === "break" || (!tokens.length && !shape.inline)) nodes.push(filler());
  return nodes;
};

/**
 * Ögenin içini içeriğe göre kurar; içi zaten tam olarak öyleyse dokunmaz (imleç yerinde kalır). Değiştirdiyse
 * `true`.
 */
export const render = (root: Element, shape: Shape, content: Content): boolean => {
  const scratch = shape.doc.createElement("div");
  scratch.append(...build(shape, content));
  if (scratch.innerHTML === root.innerHTML) return false;
  root.replaceChildren(...Array.from(scratch.childNodes));
  return true;
};

/* ─── Okuma ─── */

/** DOM'un okunmuş hâli: parçalar ve birimle yer arasındaki eşleme */
export interface Scan {
  tokens: Token[];
  /** Paragrafların biçimi ve boyu (paragraflarının biçimi olan alanda); öteki alanda `null` */
  spans: ParaSpan[] | null;
  /** Toplam birim */
  total: number;
  /** Birim → metin düğümündeki yer (öncelikli: tarayıcı imleci metnin içinde ister) */
  text: (DomPoint | undefined)[];
  /** Birim → ögeler arasındaki yer */
  edge: (DomPoint | undefined)[];
  /** Düğümün başladığı ve bittiği birim */
  start: Map<Node, number>;
  end: Map<Node, number>;
  /** Bölünmez ögeler: içlerindeki bir yer ögenin başı ya da sonudur */
  atoms: Set<Node>;
}

/** Bir satırın en sonundaki `<br>`: varsa satır sonu sayılmaz. Satır içi ögelerin içine iner, boş metni atlar */
const trailingBreak = (nodes: readonly Node[]): Node | null => {
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const node = nodes[index];
    if (isText(node)) {
      if (node.data === "") continue;
      return null;
    }
    if (!isElement(node)) continue;
    if (node.tagName === "BR") return node;
    if (isChip(node) || isBlock(node)) return null;
    if (!node.childNodes.length) continue;
    return trailingBreak(Array.from(node.childNodes));
  }
  return null;
};

/** Vurgu kaleminin sırası, sınıfından (`pf-hl-3`); yoksa 0 */
const highlightOf = (element: Element): number => {
  for (const name of Array.from(element.classList)) {
    const found = /^pf-hl-(\d)$/.exec(name);
    const index = found ? Number(found[1]) : 0;
    if (index >= 1 && index <= HIGHLIGHTS.length) return index;
  }
  return 0;
};

const isList = (node: Node): node is Element => isElement(node) && (node.tagName === "UL" || node.tagName === "OL");

/** Boş düğümler: okunacak bir şey taşımayan (boş metin, yorum) */
const isBlank = (nodes: readonly Node[]): boolean => nodes.every((node) => !isElement(node) && !(isText(node) && node.data));

/** Paragraflarının biçimi olan ögede bir paragraf: okunacak düğümleri, biçimi ve girintisi */
interface Unit {
  /** Düğümlerin ebeveyni ve ilk düğümün sırası */
  parent: Node;
  from: number;
  kids: Node[];
  /** Paragrafın kendi ögesi (kökte duran satır içi düğümlerin ögesi yoktur) */
  element: Element | null;
  style: ParaStyle;
  indent: number;
}

/** Paragrafı taşıyan ögenin biçimi: etiketinden ve sınıfından (Metin bloğunun çizdiği gibi); bilinmeyen öge düz paragraftır */
const styleOf = (element: Element): ParaStyle => {
  const tag = element.tagName;
  if (tag === "H1" || tag === "H2" || tag === "H3" || tag === "H4") return tag === "H1" ? "h1" : tag === "H2" ? "h2" : tag === "H3" ? "h3" : "h4";
  if (tag === "BLOCKQUOTE") return "quote";
  if (element.classList.contains("pf-p1")) return "p1";
  if (element.classList.contains("pf-p3")) return "p3";
  if (element.classList.contains("pf-mono")) return "mono";
  return "p2";
};

/**
 * Ögenin paragrafları, sırasıyla: kökteki her blok öge ve kökte duran satır içi düğüm dizisi bir paragraf, listenin
 * her maddesi bir paragraf (maddenin içindeki liste kendi maddeleridir, girintisi bir düzey derin). `groups`'a her
 * listenin ve maddenin kapsadığı paragrafların ilki ve sonuncusu yazılır: ögelerin birimi onlardan okunur.
 */
const paraUnits = (root: Element, groups: { node: Node; first: number; last: number }[]): Unit[] => {
  const out: Unit[] = [];
  const group = (node: Node, visit: () => void) => {
    const first = out.length;
    visit();
    if (out.length > first) groups.push({ node, first, last: out.length - 1 });
  };
  const visitList = (element: Element, depth: number) =>
    group(element, () => {
      const style: ParaStyle = element.tagName === "OL" ? "ol" : "ul";
      const kids = Array.from(element.childNodes);
      kids.forEach((child, index) => {
        if (isList(child)) visitList(child, Math.min(MAX_INDENT, depth + 1));
        else if (isElement(child) && child.tagName === "LI") visitItem(child, style, depth);
        // Listenin içinde başıboş kalan yazı kendi maddesidir
        else if (!isBlank([child])) out.push({ parent: element, from: index, kids: [child], element: null, style, indent: depth });
      });
    });
  const visitItem = (item: Element, style: ParaStyle, depth: number) =>
    group(item, () => {
      const kids = Array.from(item.childNodes);
      let index = 0;
      let first = true;
      do {
        let next = index;
        while (next < kids.length && !isList(kids[next])) next += 1;
        // Maddenin kendi satırı hep vardır; iç listeden sonra kalan yazı aynı biçimde yeni bir maddedir
        const run = kids.slice(index, next);
        if (first || !isBlank(run)) out.push({ parent: item, from: index, kids: run, element: first ? item : null, style, indent: depth });
        first = false;
        if (next < kids.length) visitList(kids[next] as Element, Math.min(MAX_INDENT, depth + 1));
        index = next + 1;
      } while (index < kids.length);
    });
  const kids = Array.from(root.childNodes);
  let index = 0;
  while (index < kids.length) {
    const child = kids[index];
    if (isList(child)) visitList(child, 0);
    else if (isBlock(child)) out.push({ parent: child, from: 0, kids: Array.from(child.childNodes), element: child as Element, style: styleOf(child as Element), indent: 0 });
    else {
      let next = index + 1;
      while (next < kids.length && !isBlock(kids[next])) next += 1;
      const run = kids.slice(index, next);
      if (!isBlank(run)) out.push({ parent: root, from: index, kids: run, element: null, style: "p2", indent: 0 });
      index = next;
      continue;
    }
    index += 1;
  }
  return out;
};

/** Ögenin biçime kattığı */
const marksOf = (element: Element, marks: Marks | undefined): Marks | undefined => {
  const next: Marks = { ...marks };
  const tag = element.tagName;
  if (tag === "STRONG" || tag === "B") next.strong = true;
  else if (tag === "EM" || tag === "I") next.em = true;
  else if (tag === "S" || tag === "STRIKE" || tag === "DEL") next.strike = true;
  if (element.classList.contains("text-gradient-brand")) next.mark = true;
  const highlight = highlightOf(element);
  if (highlight) next.highlight = highlight;
  const color = element.getAttribute("data-pfw-color");
  if (color) next.color = color;
  const href = element.getAttribute("data-pfw-href");
  if (href) next.href = href;
  return Object.keys(next).length ? next : undefined;
};

/** Ögenin içini okur. `vars`: değişkenlerin değerleri (çipin parçası değeri buradan alır, DOM'dan değil) */
export const scan = (root: Element, mode: TextMode, vars: Vars): Scan => {
  const tokens: Token[] = [];
  const text: (DomPoint | undefined)[] = [];
  const edge: (DomPoint | undefined)[] = [];
  const start = new Map<Node, number>();
  const end = new Map<Node, number>();
  const atoms = new Set<Node>();
  let units = 0;
  /** Son birim satır sonu ya da satırın başındayız: blok ögeden önce satır sonu gerekmez */
  let lineStart = true;
  /** Bir blok ögeden sonra gelen satır içi içerik yeni satırda başlar */
  let afterBlock = false;

  // Aynı birime ilk kaydedilen kalır: imleç iki düğümün sınırındaysa soldakinin sonundadır (yazı soldakinin biçimini alır)
  const point = (list: (DomPoint | undefined)[], at: number, node: Node, offset: number) => {
    if (list[at] === undefined) list[at] = { node, offset };
  };
  const push = (token: Token) => {
    tokens.push(token);
    units += token.kind === "text" ? token.text.length : 1;
    lineStart = token.kind === "break";
  };
  const newLine = () => {
    // Tek satırda satır yoktur: blok sınırı yok sayılır
    if (mode.lines !== "single") push({ kind: "break" });
    else lineStart = true;
  };
  const content = () => {
    if (!afterBlock) return;
    afterBlock = false;
    if (!lineStart) newLine();
  };
  const textToken = (piece: string, marks: Marks | undefined): Token => (mode.markup && marks ? { kind: "text", text: piece, marks } : { kind: "text", text: piece });

  const readText = (node: Text, marks: Marks | undefined) => {
    const data = node.data;
    if (data) content();
    start.set(node, units);
    let piece = "";
    const flush = () => {
      if (!piece) return;
      push(textToken(piece, marks));
      piece = "";
    };
    for (let index = 0; index < data.length; index += 1) {
      point(text, units + piece.length, node, index);
      const char = data[index];
      if (char === "\n") {
        flush();
        if (mode.lines === "single") piece += " ";
        else push({ kind: "break" });
      } else piece += char === " " ? " " : char;
    }
    flush();
    point(text, units, node, data.length);
    end.set(node, units);
  };

  const walk = (parent: Node, kids: readonly Node[], from: number, marks: Marks | undefined, trailing: Node | null) => {
    kids.forEach((child, at) => {
      const index = from + at;
      if (isText(child)) {
        readText(child, marks);
        return;
      }
      if (!isElement(child)) return;
      if (mode.markup && isChip(child)) {
        content();
        start.set(child, units);
        atoms.add(child);
        point(edge, units, parent, index);
        const name = child.getAttribute("data-pfw-var") ?? "";
        const value = vars[name] ?? "";
        push(marks ? { kind: "var", name, text: value, marks } : { kind: "var", name, text: value });
        point(edge, units, parent, index + 1);
        end.set(child, units);
        return;
      }
      if (child.tagName === "BR") {
        // Satırın sonundaki `<br>` (dolgu ya da tarayıcının bıraktığı) satır sonu değildir. Tek satırda hiçbiri değildir
        if (child !== trailing && mode.lines !== "single") content();
        start.set(child, units);
        point(edge, units, parent, index);
        if (child !== trailing && mode.lines !== "single") {
          push({ kind: "break" });
          point(edge, units, parent, index + 1);
        }
        end.set(child, units);
        return;
      }
      if (isBlock(child)) {
        // Blok öge kendi satırında durur; ardından gelen de yeni satırda başlar
        if (!lineStart) newLine();
        afterBlock = false;
        const from = units;
        start.set(child, units);
        point(edge, units, child, 0);
        const inner = Array.from(child.childNodes);
        walk(child, inner, 0, marks, trailingBreak(inner));
        point(edge, units, child, inner.length);
        end.set(child, units);
        // Yalnız dolgu `<br>` taşıyan blok boş bir satır olarak çizilir: ardından gelen yine yeni satırdadır
        if (units === from && child.querySelector("br")) lineStart = false;
        afterBlock = true;
        return;
      }
      // Satır içi öge: biçimi okunur (biçimli alanda), içi yürünür
      start.set(child, units);
      point(edge, units, child, 0);
      const inner = Array.from(child.childNodes);
      walk(child, inner, 0, mode.markup ? marksOf(child, marks) : undefined, trailing);
      point(edge, units, child, inner.length);
      end.set(child, units);
    });
  };

  const kids = Array.from(root.childNodes);
  let spans: ParaSpan[] | null = null;
  if (mode.paras) {
    // Paragraflar art arda, aralarında iki satır sonu; her birinin biçimi ögesinden, boyu okunan birimden
    const groups: { node: Node; first: number; last: number }[] = [];
    const bounds: [number, number][] = [];
    const read: ParaSpan[] = [];
    paraUnits(root, groups).forEach((unit, index) => {
      if (index > 0) {
        push({ kind: "break" });
        push({ kind: "break" });
      }
      lineStart = true;
      afterBlock = false;
      const from = units;
      if (unit.element) start.set(unit.element, units);
      point(edge, units, unit.parent, unit.from);
      walk(unit.parent, unit.kids, unit.from, undefined, trailingBreak(unit.kids));
      point(edge, units, unit.parent, unit.from + unit.kids.length);
      if (unit.element) end.set(unit.element, units);
      bounds.push([from, units]);
      read.push({ style: unit.style, indent: isListStyle(unit.style) ? unit.indent : 0, size: units - from });
    });
    // Liste ve madde, kapsadığı paragrafların başından sonuncusunun sonuna (iç listeleriyle) uzanır
    for (const { node, first, last } of groups) {
      start.set(node, bounds[first][0]);
      end.set(node, bounds[last][1]);
    }
    spans = read.length ? read : [{ style: "p2", indent: 0, size: 0 }];
  } else if (mode.lines === "paragraphs") {
    // Her blok öge bir paragraftır; kökte duran satır içi düğümler (tarayıcı paragrafın dışına yazdıysa) de bir paragraf
    let index = 0;
    let first = true;
    while (index < kids.length) {
      const child = kids[index];
      const block = isBlock(child);
      let next = index + 1;
      if (!block) while (next < kids.length && !isBlock(kids[next])) next += 1;
      const run = kids.slice(index, next);
      if (!block && run.every((node) => !isElement(node) && !(isText(node) && node.data))) {
        for (const node of run) {
          start.set(node, units);
          end.set(node, units);
        }
        index = next;
        continue;
      }
      if (!first) {
        push({ kind: "break" });
        push({ kind: "break" });
      }
      first = false;
      lineStart = true;
      afterBlock = false;
      if (block) {
        start.set(child, units);
        point(edge, units, child, 0);
        const inner = Array.from(child.childNodes);
        walk(child, inner, 0, undefined, trailingBreak(inner));
        point(edge, units, child, inner.length);
        end.set(child, units);
      } else {
        point(edge, units, root, index);
        walk(root, run, index, undefined, trailingBreak(run));
      }
      index = next;
    }
  } else walk(root, kids, 0, undefined, trailingBreak(kids));

  point(edge, units, root, kids.length);
  start.set(root, 0);
  end.set(root, units);
  return { tokens: tidy(tokens), spans, total: units, text, edge, start, end, atoms };
};

/* ─── Birim ↔ yer ─── */

/** DOM'daki bir yerin birimi. Ögenin dışındaki yer ögenin başına ya da sonuna sıkıştırılır */
export const unitsAt = (map: Scan, root: Node, node: Node, offset: number): number => {
  if (node !== root && !root.contains(node)) return root.compareDocumentPosition(node) & 2 /* PRECEDING */ ? 0 : map.total;
  // Bölünmez ögenin içi: en baştaysa ögenin başı, değilse sonu
  let atom: Node | null = null;
  for (let current: Node | null = node; current && current !== root; current = current.parentNode) if (map.atoms.has(current)) atom = current;
  if (atom) {
    const head = offset === 0 && (node === atom || node === atom.firstChild);
    return head ? (map.start.get(atom) ?? 0) : (map.end.get(atom) ?? map.total);
  }
  if (isText(node)) {
    const from = map.start.get(node);
    if (from !== undefined) return Math.min(from + offset, map.end.get(node) ?? from + offset);
  } else {
    // Ögenin `offset`'inci çocuğunun başı; çocuk yoksa ögenin sonu
    const kids = node.childNodes;
    for (let index = offset; index < kids.length; index += 1) {
      const from = map.start.get(kids[index]);
      if (from !== undefined) return from;
    }
    const until = map.end.get(node);
    if (until !== undefined) return until;
  }
  // Okunmamış düğüm (okumadan sonra eklenmiş): bilinen ilk atanın başı
  for (let current: Node | null = node.parentNode; current; current = current.parentNode) {
    const from = map.start.get(current);
    if (from !== undefined) return from;
  }
  return map.total;
};

/** Birimin DOM'daki yeri: metin düğümündeki yer öncelikli; birimin yeri yoksa (paragraf sınırının ortası) sonraki */
export const pointAt = (map: Scan, root: Node, units: number): DomPoint => {
  const at = Math.max(0, Math.min(units, map.total));
  for (let index = at; index <= map.total; index += 1) {
    const found = map.text[index] ?? map.edge[index];
    if (found) return found;
  }
  for (let index = at - 1; index >= 0; index -= 1) {
    const found = map.text[index] ?? map.edge[index];
    if (found) return found;
  }
  return { node: root, offset: 0 };
};

/** Belgenin seçimi, birimle; seçim ögenin içinde değilse `null` */
export const readSelection = (root: Element, map: Scan): UnitRange | null => {
  const selection = root.ownerDocument.getSelection();
  if (!selection || !selection.rangeCount || !selection.anchorNode || !selection.focusNode) return null;
  if (!root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return null;
  const anchor = unitsAt(map, root, selection.anchorNode, selection.anchorOffset);
  const focus = unitsAt(map, root, selection.focusNode, selection.focusOffset);
  return anchor <= focus ? { start: anchor, end: focus } : { start: focus, end: anchor, backward: true };
};

/** Seçimi birimle verilen yere koyar */
export const writeSelection = (root: Element, map: Scan, range: UnitRange): void => {
  const selection = root.ownerDocument.getSelection();
  if (!selection) return;
  const from = pointAt(map, root, range.start);
  const to = range.end === range.start ? from : pointAt(map, root, range.end);
  const [anchor, focus] = range.backward ? [to, from] : [from, to];
  try {
    selection.setBaseAndExtent(anchor.node, anchor.offset, focus.node, focus.offset);
  } catch {
    // Düğüm o arada yerinden çıktıysa seçim olduğu yerde kalır
  }
};

/** Bir aralığın (sürükleyip bırakmanın hedefi) birimleri */
export const rangeUnits = (map: Scan, root: Node, range: { startContainer: Node; startOffset: number; endContainer: Node; endOffset: number }): UnitRange => {
  const start = unitsAt(map, root, range.startContainer, range.startOffset);
  const end = unitsAt(map, root, range.endContainer, range.endOffset);
  return start <= end ? { start, end } : { start: end, end: start };
};

/** Görünüm alanındaki bir noktanın altındaki yazı yeri */
export const caretAt = (doc: Document, x: number, y: number): DomPoint | null => {
  if (typeof doc.caretPositionFromPoint === "function") {
    const position = doc.caretPositionFromPoint(x, y);
    return position ? { node: position.offsetNode, offset: position.offset } : null;
  }
  if (typeof doc.caretRangeFromPoint === "function") {
    const range = doc.caretRangeFromPoint(x, y);
    return range ? { node: range.startContainer, offset: range.startOffset } : null;
  }
  return null;
};

/** Ögenin özgün çocukları paragraf mı: hepsi `<p>` (aralarındaki boşluk metni sayılmaz) */
export const isParagraphs = (nodes: readonly Node[]): boolean => {
  const elements = nodes.filter(isElement);
  return elements.length > 0 && elements.every((element) => element.tagName === "P") && nodes.every((node) => !isText(node) || !node.data.trim());
};
