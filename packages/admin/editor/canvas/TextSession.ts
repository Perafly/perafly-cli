/*
 * Bir yazma oturumu: tuvalde tek bir metin ögesinin yerinde yazıldığı süre.
 *
 * Oturum ögeyi devralır: React'in çocuk düğümlerini kenara koyar (yok etmez, React onları bir gün yine arar), yerine
 * kendi DOM'unu kurar (./textDom.ts) ve ögeyi yazılır yapar. Kişi tarayıcının kendi yazmasıyla yazar (harf, silme,
 * seçim, IME); her değişiklikten sonra parçalar DOM'dan geri okunur ve DOM gerekiyorsa düzeltilir. Tarayıcıya
 * bırakılmayanlar parçalar üzerinde yapılır, DOM yeniden kurulur, seçim birimle geri konur: biçim, satır sonu,
 * yapıştırma, bırakma, geri alma. `document.execCommand` kullanılmaz.
 *
 * Geri alma oturumun kendisinindir (içerik ve seçim, duraklamalarla gruplanmış yazı): belgenin geçmişine
 * (../../core/state.ts) yazılan metin ancak oturum bitince tek adım olarak girer.
 *
 * Paragraflarının biçimi olan alanda (Metin bloğu, ../../core/paras.ts) içerik parçalar ve paragrafların biçimidir
 * (./textValue.ts `Content`). Enter başlığın ve alıntının ardında düz paragraf, maddenin ardında madde açar; boş
 * maddede Enter listeden çıkar (girintili madde önce bir düzey dışarı). Maddede Sekme ve ⇧Sekme girintiyi değiştirir.
 * Maddenin ya da alıntının başında ⌫ paragrafı düz paragraf yapar. ⌘⌥1…8 (Mac dışında Ctrl+Alt) biçim listesindeki
 * biçimi verir.
 *
 * Oturum depoyu bilmez. Bittiğinde son parçaları verir; değeri belgeye yazan ./TextController.ts'tir. Bitince ögenin
 * özgün düğümleri ve öznitelikleri olduğu gibi yerine konur.
 */
import { LINK } from "@site/text";
import { clearMarks, linkRange, rangeMarks, setMarks, textLength, type MarkPatch, type Marks, type Token, type Vars } from "../../core/markup";
import { isListStyle, PARA_FORMATS, type ParaStyle } from "../../core/paras";
import type { TextField } from "../../core/types";
import { build, caretAt, isParagraphs, rangeUnits, readSelection, render, scan, unitsAt, writeSelection, type Scan, type Shape } from "./textDom";
import {
  caret,
  contentLength,
  enterFormats,
  fieldMax,
  hasBreak,
  paraRange,
  paraState,
  patchMarks,
  plainTokens,
  restyle,
  sameContent,
  shiftIndent,
  spanAt,
  spliceContent,
  toggleStyle,
  valueContent,
  type Content,
  type ParaSpan,
  type ParaState,
  type TextMode,
  type UnitRange,
} from "./textValue";

/** Geri almanın bir adımı: içerik, değişiklikten önceki ve sonraki seçim */
interface Step {
  content: Content;
  before: UnitRange | null;
  after: UnitRange | null;
}

export interface History {
  steps: Step[];
  index: number;
}

/** Bırakılan oturumun hâli: blok yeniden çizildikten sonra yazmaya buradan devam edilir */
export interface Resume {
  content: Content;
  history: History;
  selection: UnitRange | null;
}

export interface SessionEvents {
  /** Parçalar, seçim ya da bekleyen biçim değişti */
  change(): void;
  /** Kişi bitirdi (Esc, tek satırda Enter, Sekme) */
  finish(): void;
  /** ⌘/Ctrl+S */
  save(): void;
  /** ⌘/Ctrl+K: bağlantı kutusu açılsın */
  link(): void;
  /** Bir girdi sınırı aşacaktı ve geri alındı */
  limit(): void;
}

export interface SessionOptions {
  element: HTMLElement;
  field: TextField;
  /** Alanın saklanan değeri */
  value: string;
  vars: Vars;
  /** Değişkenin okunur adı */
  label: (name: string) => string;
  /** Yeniden çizilen ögede kalınan yerden devam */
  resume: Resume | null;
  /** İmlecin konacağı nokta (görünüm alanı pikseli); ögenin dışındaysa imleç metnin sonuna konur */
  point: { x: number; y: number } | null;
  events: SessionEvents;
}

/** Araç çubuğunun gösterdiği */
export interface SessionView {
  /** Seçimin (ya da imlecin solundaki birimin) biçimi; bekleyen biçim dahil */
  marks: Marks;
  collapsed: boolean;
  /** İmlecin içinde durduğu bağlantı */
  link: { start: number; end: number; href: string } | null;
  /** Seçimin değdiği paragrafların biçimi; paragraflarının biçimi olmayan alanda `null` */
  para: ParaState | null;
}

/** Bu kadar duraklamadan sonra yazılan yeni bir geri alma adımıdır */
const PAUSE = 1000;
const STEPS = 200;

/** Tarayıcının kendisi yapsın: düz yazı, silme, IME, yazım düzeltme */
const NATIVE = new Set(["insertText", "insertReplacementText", "insertCompositionText", "deleteCompositionText", "insertFromComposition", "deleteByComposition", "insertTranspose", "insertFromYank"]);

type Kind = "type" | "delete" | "other";

const BREAK: Token = { kind: "break" };

/** Sözcüğün harfleri (çift tıklamayla seçilen): her dilin harfi, rakam, alt çizgi ve kesme işareti */
const WORD = /[\p{L}\p{N}_'’]/u;

/** DOM'dan okunan içerik */
const contentOf = (map: Scan): Content => ({ tokens: map.tokens, spans: map.spans });

export class TextSession {
  readonly element: HTMLElement;
  readonly mode: TextMode;
  readonly max: number;
  /** Değişkenlerin sitedeki değerleri: metin bunlarla okunur ve yazılır */
  readonly vars: Vars;
  private readonly events: SessionEvents;
  private readonly shape: Shape;
  /** React'in düğümleri: oturum bitince olduğu gibi yerine konur */
  private readonly originals: Node[];
  /** Değiştirilen öznitelikler ve eski değerleri */
  private readonly saved: [Element, string, string | null][] = [];
  private readonly abort = new AbortController();
  private content: Content;
  private map: Scan;
  private history: History;
  /** Son değişikliğin türü ve anı: art arda yazılanlar tek adımdır */
  private kind: Kind | null = null;
  private at = 0;
  /** Girdiden hemen önceki seçim: sınırı aşan girdi geri alınırken imleç buraya döner */
  private before: UnitRange | null = null;
  private composing = false;
  /** İmleçte bekleyen biçim (seçimsiz ⌘B): bir sonraki yazılan onu alır */
  private pending: { at: number; patch: MarkPatch } | null = null;
  /** Ögenin içindeki son seçim: odak araç çubuğundaki bir kutudayken biçim buna uygulanır */
  private last: UnitRange | null = null;
  private done = false;

  constructor(options: SessionOptions) {
    const { element, field, vars, events } = options;
    const doc = element.ownerDocument;
    this.element = element;
    this.vars = vars;
    this.events = events;
    this.max = fieldMax(field);
    this.originals = Array.from(element.childNodes);
    // Paragraflarının biçimi olan alan hep paragraflıdır: paragrafları biçimlerinin ögeleridir (başlık, liste…)
    const paras = field.paras === true && field.multiline === true;
    const paragraphs = paras || (field.multiline === true && isParagraphs(this.originals));
    this.mode = { markup: field.markup === true, lines: paragraphs ? "paragraphs" : field.multiline ? "multi" : "single", paras };
    const display = doc.defaultView?.getComputedStyle(element).display ?? "block";
    this.shape = {
      doc,
      mode: this.mode,
      paragraph: paragraphs && !paras ? (this.originals.find((node): node is Element => node.nodeType === 1) ?? null) : null,
      // Özgün metinde bağlantı varsa onun görünümü, yoksa sitenin varsayılanı
      linkClass: element.querySelector("a")?.getAttribute("class") ?? LINK,
      inline: display === "inline" || display === "contents",
      label: options.label,
    };
    const content = options.resume?.content ?? valueContent(options.value, this.mode, vars);

    // Devralma: React'in düğümleri kenara, yerine bizimkiler
    this.set(element, "data-pfb-editing", "");
    this.set(element, "contenteditable", "true");
    this.set(element, "role", "textbox");
    this.set(element, "aria-label", field.label);
    this.set(element, "aria-multiline", field.multiline ? "true" : "false");
    // İşaretli metin bir bağlantının içinde olabilir: seçmek için sürüklemek bağlantıyı sürüklemesin
    for (let link = element.closest("a"); link; link = link.parentElement?.closest("a") ?? null) this.set(link, "draggable", "false");
    element.replaceChildren(...build(this.shape, content));
    this.map = scan(element, this.mode, vars);
    this.content = contentOf(this.map);

    const signal = { signal: this.abort.signal };
    element.addEventListener("beforeinput", (event) => this.onBeforeInput(event as InputEvent), signal);
    element.addEventListener("input", (event) => this.onInput(event as InputEvent), signal);
    element.addEventListener("compositionstart", () => (this.composing = true), signal);
    element.addEventListener("compositionend", () => {
      this.composing = false;
      this.sync("type");
    }, signal);
    element.addEventListener("paste", (event) => this.onPaste(event), signal);
    element.addEventListener("drop", (event) => this.onDrop(event), signal);
    doc.addEventListener("selectionchange", () => this.onSelectionChange(), signal);

    element.focus({ preventScroll: true });
    // Çift tıklamayla başlayan yazma imlecin altındaki sözcüğü seçer; düğmeyle başlayan imleci sona koyar
    const pointed = this.pointUnits(options.point);
    const selection = options.resume?.selection ?? (pointed ? this.wordAt(pointed.start) : caret(this.map.total));
    writeSelection(element, this.map, selection);
    this.last = selection;
    this.history = options.resume?.history ?? { steps: [{ content: this.content, before: null, after: selection }], index: 0 };
  }

  /** Parçalar: paragraflar arasında iki satır sonu */
  private get tokens(): Token[] {
    return this.content.tokens;
  }

  /* ─── Dışarıya ─── */

  /** Araç çubuğunun gösterdiği hâl */
  view(): SessionView {
    const selection = this.last ?? caret(this.map.total);
    const collapsed = selection.start === selection.end;
    return {
      marks: this.marksAt(selection),
      collapsed,
      link: this.mode.markup ? (collapsed ? linkRange(this.tokens, selection.start) : this.selectedLink(selection)) : null,
      para: this.content.spans ? paraState(this.content.spans, selection) : null,
    };
  }

  /** Bırakılırken saklanacak hâl */
  snapshot(): Resume {
    return { content: this.content, history: this.history, selection: this.selection() };
  }

  /** Oturumu bitirir: ögenin özgün düğümlerini ve özniteliklerini yerine koyar, son içeriği döner */
  finish(): Content {
    if (this.done) return this.content;
    this.done = true;
    // IME ortasında bitiyorsa yazılmakta olan da alınır
    if (this.composing) {
      const read = contentOf(scan(this.element, this.mode, this.vars));
      if (!this.exceeds(read)) this.content = read;
    }
    this.abort.abort();
    const doc = this.element.ownerDocument;
    const selection = doc.getSelection();
    if (selection?.anchorNode && this.element.contains(selection.anchorNode)) selection.removeAllRanges();
    if (this.element.contains(doc.activeElement)) this.element.blur();
    this.element.replaceChildren(...this.originals);
    for (const [element, name, value] of this.saved.reverse()) {
      if (value === null) element.removeAttribute(name);
      else element.setAttribute(name, value);
    }
    return this.content;
  }

  /** Odağı ögeye geri verir, son seçimi geri koyar (araç çubuğundaki bir kutudan dönerken) */
  focus(): void {
    if (this.done) return;
    this.element.focus({ preventScroll: true });
    if (this.last) writeSelection(this.element, this.map, this.last);
  }

  /** Seçimin biçimini aç/kapa; seçim yoksa bir sonraki yazılan için bekletir */
  toggle(name: "strong" | "em" | "strike" | "mark"): void {
    const selection = this.selection();
    if (!this.mode.markup || !selection) return;
    this.format(selection, { [name]: this.marksAt(selection)[name] ? null : true });
  }

  /** Yazı rengi: `""` rengi kaldırır */
  color(value: string): void {
    const selection = this.selection();
    if (!this.mode.markup || !selection) return;
    this.format(selection, { color: value || null });
  }

  /** Bağlantı kutusunun hedefi: imleç bir bağlantıdaysa onun bütünü, yoksa seçim; seçimsiz imleçte `null` */
  linkTarget(): { start: number; end: number; href: string } | null {
    const selection = this.selection();
    if (!this.mode.markup || !selection) return null;
    if (selection.start === selection.end) return linkRange(this.tokens, selection.start);
    return { start: selection.start, end: selection.end, href: rangeMarks(this.tokens, selection.start, selection.end).href ?? "" };
  }

  /** Aralığa bağlantı verir (`href` `safeHref`'ten geçmiştir); `null` bağlantıyı kaldırır */
  link(range: { start: number; end: number }, href: string | null): void {
    if (!this.mode.markup || range.start >= range.end) return;
    const selection = { start: range.start, end: range.end };
    this.apply(this.withTokens(setMarks(this.tokens, range.start, range.end, { href })), selection, selection);
    this.focus();
  }

  /** İmlece değişken koyar (seçim varsa yerine) */
  insertVariable(name: string): void {
    const selection = this.selection();
    if (!this.mode.markup || !selection) return;
    const marks = this.marksAt(caret(selection.start));
    const token: Token = Object.keys(marks).length ? { kind: "var", name, text: this.vars[name] ?? "", marks } : { kind: "var", name, text: this.vars[name] ?? "" };
    this.apply(spliceContent(this.content, selection.start, selection.end, [token]), selection, caret(selection.start + 1));
    this.focus();
  }

  /** Seçimin biçimini temizler (bağlantı kalır) */
  clear(): void {
    const selection = this.selection();
    if (!this.mode.markup || !selection) return;
    this.pending = null;
    if (selection.start === selection.end) {
      this.events.change();
      return;
    }
    this.apply(this.withTokens(clearMarks(this.tokens, selection.start, selection.end)), selection, selection);
    this.focus();
  }

  /** Vurgu kalemi (`HIGHLIGHTS`'ta 1'den başlayan sıra); `null` kaldırır. Seçimsiz imleçte sonraki yazılana bekler */
  highlight(index: number | null): void {
    const selection = this.selection();
    if (!this.mode.markup || !selection) return;
    this.format(selection, { highlight: index });
  }

  /** Seçimin değdiği paragraflara biçim verir (biçim listesi, ⌘⌥1…8); madde maddeye dönerken girintisini korur */
  paraStyle(style: ParaStyle): void {
    const spans = this.content.spans;
    const selection = this.selection();
    if (!spans || !selection) return;
    const { from, to } = paraRange(spans, selection);
    this.setSpans(restyle(spans, from, to, style), selection);
  }

  /** Liste ya da alıntı düğmesi: seçimin paragraflarının hepsi o biçimdeyse düz paragrafa döner, değilse o biçimi alır */
  toggleParas(style: "ul" | "ol" | "quote"): void {
    const spans = this.content.spans;
    const selection = this.selection();
    if (!spans || !selection) return;
    const { from, to } = paraRange(spans, selection);
    this.setSpans(toggleStyle(spans, from, to, style), selection);
  }

  /** Seçimin maddelerinin girintisi: `1` içeri, `-1` dışarı (alt maddeleriyle birlikte). Olmadıysa `false` */
  indent(delta: 1 | -1): boolean {
    const spans = this.content.spans;
    const selection = this.selection();
    if (!spans || !selection) return false;
    const { from, to } = paraRange(spans, selection);
    const next = shiftIndent(spans, from, to, delta);
    if (!next) return false;
    this.setSpans(next, selection);
    return true;
  }

  /** Ögenin içinden gelen tuş (denetleyici yalnız ögenin içindeki tuşları verir) */
  key(event: KeyboardEvent): void {
    if (this.done || event.isComposing || event.keyCode === 229) return;
    const mod = event.metaKey || event.ctrlKey;
    // Maddede Sekme girintidir: girinti olmasa da yazma bitmez
    if (event.key === "Tab" && !mod && !event.altKey && this.inList()) {
      event.preventDefault();
      this.indent(event.shiftKey ? -1 : 1);
      return;
    }
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      this.events.finish();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      this.enter(event.shiftKey);
      return;
    }
    if (event.key === "Backspace" && !event.shiftKey && this.unformat()) {
      event.preventDefault();
      return;
    }
    const style = this.shortcut(event);
    if (style) {
      event.preventDefault();
      this.paraStyle(style);
      return;
    }
    if (!mod || event.altKey) return;
    switch (event.key.toLowerCase()) {
      case "z":
        event.preventDefault();
        if (event.shiftKey) this.redo();
        else this.undo();
        return;
      case "y":
        if (event.ctrlKey && !event.metaKey) {
          event.preventDefault();
          this.redo();
        }
        return;
      case "b":
        event.preventDefault();
        this.toggle("strong");
        return;
      case "i":
        event.preventDefault();
        this.toggle("em");
        return;
      case "u":
        // Altı çizili biçim yoktur
        event.preventDefault();
        return;
      case "k":
        event.preventDefault();
        if (this.mode.markup) this.events.link();
        return;
      case "s":
        event.preventDefault();
        this.events.save();
        return;
    }
  }

  /* ─── Olaylar ─── */

  private onBeforeInput(event: InputEvent): void {
    const type = event.inputType;
    this.before = this.selection();
    if (this.acrossParagraphs(event)) return;
    if (type.startsWith("delete") || NATIVE.has(type)) {
      if (type === "insertText" && this.pending && !this.composing && event.data) {
        event.preventDefault();
        this.typePending(event.data);
      }
      return;
    }
    // Geri kalan hiçbir şey DOM'a tarayıcı eliyle ulaşmaz
    event.preventDefault();
    switch (type) {
      case "insertParagraph":
        this.enter(false);
        return;
      case "insertLineBreak":
        this.enter(true);
        return;
      case "insertFromPaste":
      case "insertFromPasteAsQuotation":
      case "insertFromDrop": {
        const target = type === "insertFromDrop" ? event.getTargetRanges()[0] : undefined;
        this.insertPlain(event.dataTransfer?.getData("text/plain") ?? event.data ?? "", target ? rangeUnits(this.map, this.element, target) : null);
        return;
      }
      case "historyUndo":
        this.undo();
        return;
      case "historyRedo":
        this.redo();
        return;
      case "formatBold":
        this.toggle("strong");
        return;
      case "formatItalic":
        this.toggle("em");
        return;
      case "formatStrikeThrough":
        this.toggle("strike");
        return;
    }
  }

  /**
   * Paragraflı alanda satır sonunu da kapsayan silme ya da üzerine yazma parçalarda yapılır: tarayıcı iki `<p>`'yi
   * birleştirirken ikincinin yalnız ilk satırını taşır, kalan satır kendi paragrafı olurdu. Yaptıysa `true`.
   */
  private acrossParagraphs(event: InputEvent): boolean {
    const type = event.inputType;
    const edits = type.startsWith("delete") || type === "insertText" || type === "insertReplacementText";
    if (this.mode.lines !== "paragraphs" || this.composing || !edits || type === "deleteCompositionText" || type === "deleteByComposition") return false;
    const target = event.getTargetRanges()[0];
    const range = target ? rangeUnits(this.map, this.element, target) : this.before;
    if (!range || range.start === range.end || !hasBreak(this.tokens, range.start, range.end)) return false;
    event.preventDefault();
    const text = type.startsWith("delete") ? "" : (event.data ?? event.dataTransfer?.getData("text/plain") ?? "");
    if (text) this.insertPlain(text, range);
    else {
      this.pending = null;
      this.apply(spliceContent(this.content, range.start, range.end, []), this.before ?? range, caret(range.start), "delete");
    }
    return true;
  }

  private onInput(event: InputEvent): void {
    if (event.isComposing || this.composing) return;
    this.sync(event.inputType.startsWith("delete") ? "delete" : event.inputType.startsWith("insert") ? "type" : "other");
  }

  private onPaste(event: ClipboardEvent): void {
    event.preventDefault();
    this.before = this.selection();
    this.insertPlain(event.clipboardData?.getData("text/plain") ?? "", null);
  }

  private onDrop(event: DragEvent): void {
    event.preventDefault();
    const text = event.dataTransfer?.getData("text/plain") ?? "";
    const at = caretAt(this.element.ownerDocument, event.clientX, event.clientY);
    const units = at && this.element.contains(at.node) ? unitsAt(this.map, this.element, at.node, at.offset) : null;
    this.before = this.selection();
    this.insertPlain(text, units === null ? null : caret(units));
  }

  private onSelectionChange(): void {
    if (this.done || this.composing) return;
    const selection = readSelection(this.element, scan(this.element, this.mode, this.vars));
    if (!selection) return;
    this.last = selection;
    if (this.pending && (selection.start !== this.pending.at || selection.end !== this.pending.at)) this.pending = null;
    this.events.change();
  }

  /* ─── Değişiklik ─── */

  /** Tarayıcının yaptığı değişiklikten sonra: parçaları geri okur, sınırı denetler, DOM'u düzeltir */
  private sync(kind: Kind): void {
    if (this.done) return;
    const read = scan(this.element, this.mode, this.vars);
    const next = contentOf(read);
    const selection = readSelection(this.element, read);
    if (this.exceeds(next)) {
      this.show(this.content, this.before ?? this.last);
      this.events.limit();
      this.events.change();
      return;
    }
    this.map = read;
    this.content = next;
    // Tarayıcı kendi biçimini bıraktıysa (başıboş `<div>`, `<b>`, stil taşıyan `<span>`) DOM içerikten yeniden kurulur
    if (render(this.element, this.shape, next)) {
      this.map = scan(this.element, this.mode, this.vars);
      if (selection) writeSelection(this.element, this.map, selection);
    }
    if (selection) this.last = selection;
    this.pending = null;
    this.record(kind, selection);
    this.events.change();
  }

  /** İçeriği değiştirir: sınırı aşacaksa yapılmaz */
  private apply(next: Content, before: UnitRange | null, after: UnitRange, kind: Kind = "other"): boolean {
    if (this.exceeds(next)) {
      this.events.limit();
      this.events.change();
      return false;
    }
    this.before = before;
    this.show(next, after);
    this.record(kind, after);
    this.events.change();
    return true;
  }

  /** İçeriği gösterir: DOM yeniden kurulur, seçim birimle geri konur */
  private show(content: Content, selection: UnitRange | null): void {
    render(this.element, this.shape, content);
    this.map = scan(this.element, this.mode, this.vars);
    this.content = contentOf(this.map);
    if (selection) {
      writeSelection(this.element, this.map, selection);
      this.last = selection;
    }
  }

  /** Geri alma adımı: art arda aynı türde yazılanlar (duraklamasız) tek adımdır */
  private record(kind: Kind, after: UnitRange | null): void {
    const now = Date.now();
    const { steps, index } = this.history;
    const top = steps[index];
    if (sameContent(top.content, this.content)) {
      steps[index] = { ...top, after };
      return;
    }
    const merge = kind !== "other" && kind === this.kind && now - this.at < PAUSE && index === steps.length - 1;
    if (merge) steps[index] = { ...top, content: this.content, after };
    else {
      const kept = steps.slice(Math.max(0, index + 2 - STEPS), index + 1);
      kept.push({ content: this.content, before: this.before, after });
      this.history = { steps: kept, index: kept.length - 1 };
    }
    this.kind = kind === "other" ? null : kind;
    this.at = now;
  }

  private undo(): void {
    const { steps, index } = this.history;
    if (index === 0) return;
    const undone = steps[index];
    const target = steps[index - 1];
    this.history = { steps, index: index - 1 };
    this.kind = null;
    this.pending = null;
    this.show(target.content, undone.before ?? target.after);
    this.events.change();
  }

  private redo(): void {
    const { steps, index } = this.history;
    if (index >= steps.length - 1) return;
    const target = steps[index + 1];
    this.history = { steps, index: index + 1 };
    this.kind = null;
    this.pending = null;
    this.show(target.content, target.after);
    this.events.change();
  }

  /**
   * Enter: tek satırda biter; paragraflıda yeni paragraf (⇧ ile satır sonu); çok satırlıda satır sonu. Paragraflarının
   * biçimi olan alanda yeni paragrafın biçimi `enterFormats`'tır; boş maddede ve boş alıntıda Enter listeden çıkar.
   */
  private enter(shift: boolean): void {
    if (this.mode.lines === "single") {
      this.events.finish();
      return;
    }
    const selection = this.selection();
    if (!selection) return;
    const spans = this.content.spans;
    if (spans && !shift && this.leave(spans, selection)) return;
    const breaks = this.mode.lines === "paragraphs" && !shift ? [BREAK, BREAK] : [BREAK];
    // Yeni satır, imlecin solundaki biçimle sürer (bağlantı sürmez)
    const marks = this.marksAt(caret(selection.start));
    const at = selection.start + breaks.length;
    let formats: ReturnType<typeof enterFormats> | undefined;
    if (spans && !shift) {
      // Seçim silindikten sonra imlecin paragrafı: başı ilk paragraftan, sonu son paragraftan
      const from = spanAt(spans, selection.start);
      const to = spanAt(spans, selection.end);
      formats = enterFormats(spans[from.index], from.offset, from.offset + spans[to.index].size - to.offset);
    }
    if (!this.apply(spliceContent(this.content, selection.start, selection.end, breaks, formats), selection, caret(at))) return;
    const carry: MarkPatch = { ...marks, href: null };
    if (Object.keys(marks).some((name) => name !== "href")) this.pending = { at, patch: carry };
  }

  /** Düz metin koyar (yapıştırma, bırakma): biçimi imlecin solundakinden alır */
  private insertPlain(text: string, target: UnitRange | null): void {
    const selection = target ?? this.selection();
    if (!selection || !text) return;
    const marks = this.mode.markup ? this.marksAt(caret(selection.start)) : {};
    const insert = plainTokens(text, this.mode.lines).map((token): Token => (token.kind === "text" && Object.keys(marks).length ? { ...token, marks } : token));
    this.pending = null;
    this.apply(spliceContent(this.content, selection.start, selection.end, insert), this.before ?? selection, caret(selection.start + textLength(insert)));
  }

  /** Bekleyen biçimle yazılan harf: tarayıcı değil, parçalar yazar; ardından gelenler yeni ögenin içinde sürer */
  private typePending(text: string): void {
    const selection = this.selection();
    if (!selection) return;
    const marks = this.marksAt(caret(selection.start));
    this.pending = null;
    const token: Token = Object.keys(marks).length ? { kind: "text", text, marks } : { kind: "text", text };
    this.apply(spliceContent(this.content, selection.start, selection.end, [token]), selection, caret(selection.start + text.length), "type");
  }

  /** Aralığa biçim verir; seçimsiz imleçte biçim bir sonraki yazılana bekletilir */
  private format(selection: UnitRange, patch: MarkPatch): void {
    if (selection.start === selection.end) {
      this.pending = { at: selection.start, patch: { ...(this.pending?.at === selection.start ? this.pending.patch : {}), ...patch } };
      this.events.change();
      this.focus();
      return;
    }
    this.apply(this.withTokens(setMarks(this.tokens, selection.start, selection.end, patch)), selection, selection);
    this.focus();
  }

  /** Paragrafların yeni biçimi; parçalar aynı kalır */
  private setSpans(spans: ParaSpan[], selection: UnitRange): void {
    this.apply({ tokens: this.tokens, spans }, selection, selection);
    this.focus();
  }

  /**
   * Boş maddede ya da boş alıntıda Enter: girintili madde bir düzey dışarı çıkar, öteki düz paragraf olur. Yaptıysa
   * `true`.
   */
  private leave(spans: readonly ParaSpan[], selection: UnitRange): boolean {
    if (selection.start !== selection.end) return false;
    const { index } = spanAt(spans, selection.start);
    const span = spans[index];
    if (span.size !== 0 || !(isListStyle(span.style) || span.style === "quote")) return false;
    const next = (span.indent > 0 ? shiftIndent(spans, index, index, -1) : null) ?? restyle(spans, index, index, "p2");
    this.apply({ tokens: this.tokens, spans: next }, selection, selection);
    return true;
  }

  /** Maddenin ya da alıntının en başında ⌫: paragraf silinmez, düz paragraf olur. Yaptıysa `true` */
  private unformat(): boolean {
    const spans = this.content.spans;
    const selection = spans ? this.selection() : null;
    if (!spans || !selection || selection.start !== selection.end) return false;
    const { index, offset } = spanAt(spans, selection.start);
    const style = spans[index].style;
    if (offset !== 0 || !(isListStyle(style) || style === "quote")) return false;
    this.apply({ tokens: this.tokens, spans: restyle(spans, index, index, "p2") }, selection, selection);
    return true;
  }

  /** Seçim bir liste maddesine değiyor mu */
  private inList(): boolean {
    const spans = this.content.spans;
    const selection = spans ? this.selection() : null;
    return Boolean(spans && selection && paraState(spans, selection).list);
  }

  /**
   * ⌘⌥1…8 (Mac dışında Ctrl+Alt+1…8): biçim listesinin biçimi. Tuş yerinden (`code`) okunur: Mac'te ⌥ rakamı başka bir
   * harfe çevirir. Mac dışında Ctrl+Alt aynı zamanda AltGr'dir: rakam yerine bir harf yazan tuş (Türkçe klavyede
   * AltGr+3 `#`) kısayol sayılmaz, harfini yazar.
   */
  private shortcut(event: KeyboardEvent): ParaStyle | null {
    if (!this.content.spans || !event.altKey || event.shiftKey) return null;
    const digit = /^Digit([1-8])$/.exec(event.code)?.[1];
    if (!digit) return null;
    const pressed = event.metaKey || (event.ctrlKey && (event.key === digit || event.key.length !== 1));
    return pressed ? (PARA_FORMATS.find((format) => format.key === digit)?.style ?? null) : null;
  }

  /* ─── Yardımcılar ─── */

  /** Aynı paragraflarla yeni parçalar (biçim, bağlantı: birimler değişmez) */
  private withTokens(tokens: Token[]): Content {
    return { tokens, spans: this.content.spans };
  }

  /** Şu anki seçim (birimle): belgenin seçimi ögenin içindeyse o, değilse (odak araç çubuğunda) son bilinen */
  private selection(): UnitRange | null {
    if (this.done) return null;
    return readSelection(this.element, scan(this.element, this.mode, this.vars)) ?? this.last;
  }

  /** Aralığın biçimi; imleçte bekleyen biçim dahil */
  private marksAt(selection: UnitRange): Marks {
    const marks = rangeMarks(this.tokens, selection.start, selection.end);
    return this.pending && selection.start === selection.end && this.pending.at === selection.start ? patchMarks(marks, this.pending.patch) : marks;
  }

  /** Seçimin tamamı tek bir bağlantının içindeyse o bağlantı */
  private selectedLink(selection: UnitRange): { start: number; end: number; href: string } | null {
    const href = rangeMarks(this.tokens, selection.start, selection.end).href;
    return href ? { start: selection.start, end: selection.end, href } : null;
  }

  /** Girdi sınırı aşar mı: uzayan ve sınırın üstüne çıkan girdi. Kısalan girdi (zaten uzun metni düzeltmek) hep geçer */
  private exceeds(next: Content): boolean {
    const length = contentLength(next, this.mode, this.vars);
    return length > this.max && length > contentLength(this.content, this.mode, this.vars);
  }

  /** `at` konumuna değen sözcük: harf, rakam ve kesme işareti dizisi; orada sözcük yoksa yalnız imleç */
  private wordAt(at: number): UnitRange {
    // Birim başına bir harf; değişken ve satır sonu sözcüğü böler
    const units: (string | null)[] = [];
    for (const token of this.tokens) {
      if (token.kind === "text") for (let index = 0; index < token.text.length; index += 1) units.push(token.text[index]);
      else units.push(null);
    }
    const inWord = (index: number): boolean => {
      const unit = units[index];
      return typeof unit === "string" && WORD.test(unit);
    };
    let start = at;
    let end = at;
    while (inWord(start - 1)) start -= 1;
    while (inWord(end)) end += 1;
    return { start, end };
  }

  /** Bir noktanın altındaki yazı yeri, birimle; nokta ögenin dışındaysa `null` */
  private pointUnits(point: { x: number; y: number } | null): UnitRange | null {
    if (!point) return null;
    const rect = this.element.getBoundingClientRect();
    if (point.x < rect.left || point.x > rect.right || point.y < rect.top || point.y > rect.bottom) return null;
    const at = caretAt(this.element.ownerDocument, point.x, point.y);
    if (!at || !this.element.contains(at.node)) return null;
    return caret(unitsAt(this.map, this.element, at.node, at.offset));
  }

  /** Özniteliği değiştirir; eski değeri bitişte geri konmak üzere saklanır */
  private set(element: Element, name: string, value: string): void {
    this.saved.push([element, name, element.getAttribute(name)]);
    element.setAttribute(name, value);
  }
}
