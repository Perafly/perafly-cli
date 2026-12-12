/*
 * Yerinde yazmanın depoyla bağı. Hangi metnin yazıldığını depo söyler (`ui.editing`: blok kimliği ve alan yolu); bu
 * sınıf ona göre oturumu açar ve kapatır (./TextSession.ts), yazılanı tek bir `props` eylemiyle belgeye işler.
 *
 * Zamanlama: depo değişince dinleyiciler eş zamanlı çağrılır, React ise sonra çizer. Bu yüzden
 *   - yazılan bloğun nesnesi değiştiyse (ayarları değişti) oturum depo dinleyicisinin içinde bırakılır: ögenin özgün
 *     düğümleri React çizmeden yerine konur, React kendi düğümlerini bulur;
 *   - yeniden başlamak React çizimini bitirdikten sonradır: ./TextEdit.tsx'in yerleşim etkisi `reconcile`'ı çağırır
 *     (bloklar aynı köke çizilir, etki onların DOM'u yerleştikten sonra çalışır). Bırakılan oturumun parçaları,
 *     geçmişi ve imleci yeni ögede sürer.
 *
 * Oturum şunlardan biriyle biter ve (blok hâlâ varsa) yazılan işlenir: Esc, tek satırda Enter, Sekme, ⌘/Ctrl+S (sonra
 * kaydet komutu), "Bitti", ögenin ve düzenleyici arayüzünün (`data-pfb-ui`) dışına basmak, tuval penceresinin odağı
 * yitirmesi (kabuğa tıklandı: "Kaydet" yazılanı da içersin diye), `ui.editing`'in boşalması ya da başka bir metne
 * geçmesi, bileşenin kalkması.
 */
import type { SiteData } from "@site/data";
import { BLOCKS } from "@site/blocks";
import { siteVars, VARIABLES } from "@site/text";
import type { Marks } from "../../core/markup";
import type { ParaStyle } from "../../core/paras";
import { fieldAt, patchAt, valueAt } from "../../core/path";
import type { TextTarget } from "../../core/state";
import { find } from "../../core/tree";
import type { Block, PageDoc, Props, TextField } from "../../core/types";
import type { Bridge } from "../bridge";
import { blockElement } from "./locate";
import { TextSession, type Resume } from "./TextSession";
import { contentValue, type Content, type ParaState } from "./textValue";
import { texts } from "../../i18n";

const T = texts({
  tr: { variable: (name: string) => `Değişken: ${name}` },
  en: { variable: (name: string) => `Variable: ${name}` },
});

/** Araç çubuğunun çizdiği: yazılan alan, bloğun ayarları ve seçimin hâli */
export interface ToolbarState {
  id: string;
  field: string;
  /** Bloğun türü: hızlı alanlar türün tanımından gelir */
  type: string;
  props: Props;
  /** Yazılan öge: araç çubuğu onun üstünde durur */
  element: HTMLElement;
  markup: boolean;
  marks: Marks;
  collapsed: boolean;
  link: { start: number; end: number; href: string } | null;
  /** Seçimin değdiği paragrafların biçimi; paragraflarının biçimi olmayan alanda `null` (biçim, liste düğmeleri yok) */
  para: ParaState | null;
  max: number;
  /** Bir girdi sınırı aştı ve geri alındı: araç çubuğu sınırı kısa bir süre gösterir */
  limit: boolean;
}

/** Sınır uyarısının görünme süresi */
const LIMIT_MS = 2400;
/** Yeni eklenen bloğun ögesi henüz çizilmediyse kaç kare beklenir */
const RETRIES = 10;

const sameTarget = (a: TextTarget | null, b: TextTarget | null): boolean => a === b || (a !== null && b !== null && a.id === b.id && a.field === b.field);

const label = (name: string): string => T.variable(VARIABLES.find((entry) => entry.name === name)?.label ?? name);

const escapeValue = (value: string): string => (typeof CSS !== "undefined" && CSS.escape ? CSS.escape(value) : value.replace(/["\\]/g, "\\$&"));

/** Alanın ögesi: bloğun kendi ögesi o alanı taşıyorsa o, değilse en yakın bloğu bu blok olan işaretli alt öge */
export const fieldElement = (id: string, field: string): HTMLElement | null => {
  const block = blockElement(id);
  if (!block) return null;
  if (block.getAttribute("data-f") === field) return block;
  for (const element of block.querySelectorAll<HTMLElement>(`[data-f="${escapeValue(field)}"]`)) if (element.closest("[data-b]") === block) return element;
  return null;
};

const inUi = (target: EventTarget | null): boolean => {
  const node = target as Node | null;
  const element = node && node.nodeType === 1 ? (node as Element) : (node?.parentElement ?? null);
  return Boolean(element?.closest("[data-pfb-ui]"));
};

interface Paused {
  target: TextTarget;
  state: Resume;
  /** Oturumun başladığı andaki saklanan değer: değer dışarıda değiştiyse bırakılan parçalar atılır */
  stored: string;
  /** Başlangıç parçalarının değeri: yazılan ancak bundan farklıysa işlenir */
  initial: string;
}

export class TextController {
  private bridge: Bridge;
  private data: SiteData;
  private session: TextSession | null = null;
  private target: TextTarget | null = null;
  /** Oturumun başladığı andaki blok nesnesi */
  private block: Block | null = null;
  private stored = "";
  private initial = "";
  private paused: Paused | null = null;
  private pointer: { x: number; y: number } | null = null;
  private retries = 0;
  private limited = false;
  private limitTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly linkListeners = new Set<() => void>();
  private readonly publish: (state: ToolbarState | null) => void;

  constructor(bridge: Bridge, data: SiteData, publish: (state: ToolbarState | null) => void) {
    this.bridge = bridge;
    this.data = data;
    this.publish = publish;
  }

  /** Depoya ve pencerenin olaylarına bağlanır; dönen fonksiyon bağı çözer ve açık oturumu işleyerek bitirir */
  attach(bridge: Bridge, data: SiteData): () => void {
    this.bridge = bridge;
    this.data = data;
    const unsubscribe = bridge.store.subscribe(this.onStore);
    const abort = new AbortController();
    const capture = { capture: true, signal: abort.signal };
    window.addEventListener("pointerdown", this.onPointerDown, capture);
    window.addEventListener("pointermove", this.onPointerMove, { capture: true, passive: true, signal: abort.signal });
    for (const name of ["click", "auxclick", "submit", "dragstart"]) window.addEventListener(name, this.onInert, capture);
    window.addEventListener("keydown", this.onKeyDown, capture);
    window.addEventListener("blur", this.onBlur, { signal: abort.signal });
    return () => {
      unsubscribe();
      abort.abort();
      clearTimeout(this.limitTimer);
      // Tuval kalkıyor: yazılan işlenir. `ui.editing` yerinde kalır, tuval yeniden açılınca yazma sürer
      this.end(true, false);
      this.paused = null;
    };
  }

  /**
   * React çizimini bitirdikten sonra (yerleşim etkisi): yazma istenmişse oturumu açar ya da bırakılan oturumu yeni
   * ögede sürdürür. `doc` çizilen belgedir; depo ondan yeniyse sıradaki çizim yine çağıracaktır.
   */
  reconcile(editing: TextTarget | null, doc: PageDoc): void {
    const state = this.bridge.store.getState();
    if (state.doc !== doc || !sameTarget(state.ui.editing, editing)) return;
    if (!editing) {
      if (this.session) this.end(true, false);
      this.paused = null;
      return;
    }
    const session = this.session;
    if (session) {
      if (!sameTarget(this.target, editing)) this.end(true, false);
      else if (find(state.doc, editing.id)?.block === this.block && session.element.isConnected) return;
      // Blok değişti ya da ögesi yerinden çıktı: yeni ögede sürer
      else this.pause();
    }
    this.start(editing);
  }

  /* ─── Araç çubuğunun işleri ─── */

  toggle(name: "strong" | "em" | "strike" | "mark"): void {
    this.session?.toggle(name);
  }

  color(value: string): void {
    this.session?.color(value);
  }

  linkTarget(): { start: number; end: number; href: string } | null {
    return this.session?.linkTarget() ?? null;
  }

  link(range: { start: number; end: number }, href: string | null): void {
    this.session?.link(range, href);
  }

  variable(name: string): void {
    this.session?.insertVariable(name);
  }

  clear(): void {
    this.session?.clear();
  }

  highlight(index: number | null): void {
    this.session?.highlight(index);
  }

  paraStyle(style: ParaStyle): void {
    this.session?.paraStyle(style);
  }

  toggleParas(style: "ul" | "ol" | "quote"): void {
    this.session?.toggleParas(style);
  }

  indent(delta: 1 | -1): void {
    this.session?.indent(delta);
    this.session?.focus();
  }

  focus(): void {
    this.session?.focus();
  }

  /** "Bitti" */
  done(): void {
    this.end(true, true);
  }

  /** ⌘/Ctrl+K: araç çubuğu bağlantı kutusunu açar */
  onLink(listener: () => void): () => void {
    this.linkListeners.add(listener);
    return () => void this.linkListeners.delete(listener);
  }

  /**
   * Hızlı alan (düzey, boyut, hizalama): yazılan metin ve yeni değer tek bir `props` eylemidir. Özgün düğümler
   * eylemden önce yerine konur; yazma yeniden çizilen ögede, imleç aynı yerde sürer.
   */
  quick(name: string, value: string): void {
    const session = this.session;
    const target = this.target;
    if (!session || !target) return;
    const { store } = this.bridge;
    const found = find(store.getState().doc, target.id);
    if (!found || found.block.props[name] === value) return;
    const state = session.snapshot();
    session.finish();
    this.session = null;
    const text = contentValue(state.content, session.mode, session.vars);
    const textPatch = this.textPatch(found.block, target.field, text);
    this.paused = { target, state, stored: textPatch ? text : this.stored, initial: textPatch ? text : this.initial };
    store.dispatch({ type: "props", id: target.id, patch: { ...textPatch, [name]: value }, at: Date.now() });
  }

  /* ─── Oturum ─── */

  private start(editing: TextTarget): void {
    const { store } = this.bridge;
    const state = store.getState();
    const found = find(state.doc, editing.id);
    const meta = found ? BLOCKS.get(found.block.type) : undefined;
    const field = meta ? fieldAt(meta, editing.field) : null;
    if (!found || !field || field.type !== "text") {
      this.paused = null;
      this.stop(editing);
      return;
    }
    const element = fieldElement(editing.id, editing.field);
    if (!element) {
      // Yeni eklenen blok henüz çizilmemiş olabilir: birkaç kare daha bakılır
      if (this.retries < RETRIES) {
        this.retries += 1;
        requestAnimationFrame(() => this.reconcile(this.bridge.store.getState().ui.editing, this.bridge.store.getState().doc));
        return;
      }
      this.retries = 0;
      this.paused = null;
      this.stop(editing);
      return;
    }
    this.retries = 0;
    const raw = valueAt(found.block.props, editing.field);
    const value = typeof raw === "string" ? raw : "";
    const paused = this.paused && sameTarget(this.paused.target, editing) ? this.paused : null;
    this.paused = null;
    // Alan o arada dışarıda (panelde) yazıldıysa depodaki değer kazanır: bırakılan parçalar atılır
    const resume = paused && paused.stored === value ? paused : null;
    const session = new TextSession({
      element,
      field: field as TextField,
      value,
      vars: siteVars(this.data),
      label,
      resume: resume?.state ?? null,
      point: resume ? null : this.pointer,
      events: {
        change: () => this.emit(),
        finish: () => this.end(true, true),
        save: () => {
          this.end(true, true);
          this.bridge.command("save");
        },
        link: () => {
          for (const listener of [...this.linkListeners]) listener();
        },
        limit: () => this.flashLimit(),
      },
    });
    this.session = session;
    this.target = editing;
    this.block = found.block;
    this.stored = value;
    this.initial = resume ? resume.initial : contentValue(session.snapshot().content, session.mode, session.vars);
    this.emit();
  }

  /** Oturumu bırakır (blok yeniden çizilecek): özgün düğümler yerine konur, hâl saklanır */
  private pause(): void {
    const session = this.session;
    const target = this.target;
    if (!session || !target) return;
    this.paused = { target, state: session.snapshot(), stored: this.stored, initial: this.initial };
    session.finish();
    this.session = null;
  }

  /** Oturumu bitirir. `commit`: blok hâlâ varsa yazılan işlenir. `clear`: depo hâlâ bu metni gösteriyorsa yazma biter */
  private end(commit: boolean, clear: boolean): void {
    const session = this.session;
    const target = this.target;
    this.session = null;
    this.paused = null;
    if (!session || !target) return;
    const content = session.finish();
    this.publish(null);
    if (commit) this.commit(target, content, session);
    if (clear) this.stop(target);
  }

  /** Yazmayı depoda bitirir (depo hâlâ bu metni gösteriyorsa) */
  private stop(target: TextTarget): void {
    this.publish(null);
    const { store } = this.bridge;
    if (sameTarget(store.getState().ui.editing, target)) store.dispatch({ type: "edit", target: null });
  }

  private commit(target: TextTarget, content: Content, session: TextSession): void {
    const { store } = this.bridge;
    const found = find(store.getState().doc, target.id);
    if (!found) return;
    const patch = this.textPatch(found.block, target.field, contentValue(content, session.mode, session.vars));
    if (patch) store.dispatch({ type: "props", id: target.id, patch, at: Date.now() });
  }

  /** Yazılan değerin yaması; kişi bir şey değiştirmediyse ya da değer depodakiyle aynıysa `null` */
  private textPatch(block: Block, field: string, text: string): Props | null {
    if (text === this.initial || text === valueAt(block.props, field)) return null;
    return patchAt(block.props, field, text);
  }

  /** Araç çubuğuna şu anki hâli verir */
  private emit(): void {
    const session = this.session;
    const target = this.target;
    if (!session || !target) {
      this.publish(null);
      return;
    }
    const found = find(this.bridge.store.getState().doc, target.id);
    if (!found) return;
    this.publish({
      id: target.id,
      field: target.field,
      type: found.block.type,
      props: found.block.props,
      element: session.element,
      markup: session.mode.markup,
      max: session.max,
      limit: this.limited,
      ...session.view(),
    });
  }

  private flashLimit(): void {
    this.limited = true;
    clearTimeout(this.limitTimer);
    this.limitTimer = setTimeout(() => {
      this.limited = false;
      this.emit();
    }, LIMIT_MS);
  }

  /* ─── Olaylar ─── */

  /** Depo değişti (eş zamanlı, React çizmeden önce) */
  private onStore = (): void => {
    const session = this.session;
    const target = this.target;
    if (!session || !target) return;
    const state = this.bridge.store.getState();
    const found = find(state.doc, target.id);
    // Yazma depoda bitti ya da başka bir metne geçti (başka bir blok seçildi, geri alındı): yazılan işlenir
    if (!sameTarget(state.ui.editing, target) || !found) {
      this.end(true, false);
      return;
    }
    // React bloğu yeniden çizecek: yolundan şimdi çekilinir, çizimden sonra yeni ögede sürülür
    if (found.block !== this.block) this.pause();
  };

  private onPointerDown = (event: PointerEvent): void => {
    this.pointer = { x: event.clientX, y: event.clientY };
    const session = this.session;
    const target = event.target as Node | null;
    if (!session || (target && session.element.contains(target)) || inUi(target)) return;
    // Ögenin dışına basıldı: yazma biter, olay yoluna devam eder (tuval altındaki bloğu seçer)
    this.end(true, true);
  };

  private onPointerMove = (event: PointerEvent): void => {
    this.pointer = { x: event.clientX, y: event.clientY };
  };

  /** Yazılan ögenin içindeki tıklama sayfayı çalıştırmaz (işaretli bir etiket bağlantının içinde olabilir) */
  private onInert = (event: Event): void => {
    const session = this.session;
    const target = event.target as Node | null;
    if (!session || !target || typeof target.contains !== "function") return;
    if (session.element.contains(target) || (event.type === "submit" && target.contains(session.element))) event.preventDefault();
  };

  /** Yazarken tuşlar yazınındır; yalnız ögenin içindeki tuşlar */
  private onKeyDown = (event: KeyboardEvent): void => {
    const session = this.session;
    const target = event.target as Node | null;
    if (session && target && session.element.contains(target)) session.key(event);
  };

  /** Tuval penceresi odağı yitirdi (kabuğa tıklandı): yazılan işlenir, kabuğun "Kaydet"i onu da içerir */
  private onBlur = (event: FocusEvent): void => {
    if (event.target !== window) return;
    if (this.session) this.end(true, true);
  };
}
