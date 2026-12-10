"use client";

/*
 * Tuvaldeki etkileşim: sayfanın olayları, sürüklemeler ve sayfanın üstüne çizilen arayüz.
 *
 * Sayfanın kendi etkileşimleri (bağlantılar, formlar, açılır sorular) tuvalde çalışmaz: tıklama bir bloğu seçer, çift
 * tıklama metni yazmaya ya da bloğun panelini açmaya yarar. Bunun için olaylar `window`'da, yakalama aşamasında
 * karşılanır ve sayfanın bileşenlerine hiç ulaşmaz. İki şey tuvalin değildir: düzenleyicinin kendi arayüzü
 * (`data-pfb-ui`) ve yerinde yazılan metin (`data-pfb-editing`, ./TextEdit.tsx). Onlara düşen olaya hiç dokunulmaz;
 * yerinde yazılırken klavye de tamamen yazınındır.
 *
 * Arayüz tek bir katmandır: görünüm alanını kaplayan, tıklamayı geçiren (`pointer-events: none`), yalnız düğmeleri
 * tıklanan sabit bir öge. Her karede sayfanın gerçek dikdörtgenleri ölçülür (./frame.ts) ve değiştiyse yeniden çizilir.
 * Sürüklemeler (./gesture.ts) de her karede bir adım atar: imleç durduğu hâlde sayfa kenarda kendiliğinden kayar.
 *
 * Tuval kabukta küçültülmez: bir tuval pikseli bir kabuk pikselidir (`rectOf`, `dragMove` tuvalin kendi pikselleriyle).
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { BLOCKS } from "@site/blocks";
import type { Handle } from "../../core/box";
import { ROOT, find } from "../../core/tree";
import { playMotion } from "../../react/motionRun";
import type { Bridge, CanvasApi, Drop, Point } from "../bridge";
import { commitDrop } from "../drop";
import { cx } from "../shell/ui";
import { handleKey } from "../shortcuts";
import { useStore } from "../useStore";
import { BlockChrome } from "./BlockChrome";
import { DragChip, DropMark, GridOverlay, HoverMark } from "./DragChrome";
import { RowsHandle, SectionChrome } from "./SectionChrome";
import { SiteChrome } from "./SiteChrome";
import { boxOf, inEditing, inUi, inside } from "./dom";
import { NO_FRAME, measure, same, siteBox, type Frame, type SitePart } from "./frame";
import { cancel, release, startMove, startResize, startRows, step, type Dragging } from "./gesture";
import { blockAt, blockElement } from "./locate";
import { UI_LANG } from "../lang";

/** Sürükleme sayılması için imlecin basıldığı yerden uzaklaşması gereken mesafe (piksel) */
const THRESHOLD = 5;

/** Görünüm alanının üst ve alt kenarında, sürüklerken sayfanın kendiliğinden kaydığı şerit */
const EDGE = 72;

/** Basılmış ama henüz sürüklenmemiş: bir blok, bir boyutlandırma tutamacı ya da bölümün satır tutamacı */
type Press = { x: number; y: number; pointer: number } & ({ kind: "block"; id: string } | { kind: "handle"; id: string; handle: Handle } | { kind: "rows"; id: string });

/** Sürüklerken imleç: tutamaçta boyutlandırma imleci, öteki her şeyde kavrayan el */
const CURSOR: Record<Handle, string> = { n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize", nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize" };

/** Sayfanın kendi davranışını durdurur: olay sayfanın bileşenlerine ulaşmaz */
const swallow = (event: Event) => {
  event.preventDefault();
  event.stopPropagation();
};

/** Olay tuvalin değil: arayüzde ya da yazılan metnin içinde */
const foreign = (event: Event): boolean => inUi(event.target) || inEditing(event.target);

/** Tuvaldeki bir düğmede kalan odak bırakılır: kısayollar (Sil, oklar) yeniden sayfaya gider */
const dropUiFocus = () => {
  const active = document.activeElement as HTMLElement | null;
  if (active && inUi(active)) active.blur();
};

/**
 * Klavye tuvale gelir: kabukta bir alana yazılıyorsa odak oradan alınır (Sil tuşu artık bloğu siler, alandaki harfi
 * değil), tuvaldeki düğmede kalan odak bırakılır, çerçeve odağı alır (Escape sürüklemeyi bırakır)
 */
const takeFocus = () => {
  try {
    (window.parent.document.activeElement as HTMLElement | null)?.blur?.();
  } catch {
    /* ebeveyne erişilemiyorsa odak olduğu yerde kalır */
  }
  dropUiFocus();
  window.focus();
};

const PARTS: readonly SitePart[] = ["header", "footer", "page"];

/** Noktanın üstünde olduğu üst ya da alt bilgi */
const siteAt = (x: number, y: number): SitePart | null =>
  PARTS.find((part) => {
    const box = siteBox(part);
    return box !== null && inside(box, x, y);
  }) ?? null;

export function Interaction({ bridge }: { bridge: Bridge }) {
  const { store } = bridge;
  const doc = useStore(store, (state) => state.doc);
  const ui = useStore(store, (state) => state.ui);
  const [frame, setFrame] = useState<Frame>(NO_FRAME);
  const press = useRef<Press | null>(null);
  const dragging = useRef<Dragging | null>(null);
  const site = useRef<SitePart | null>(null);
  const chip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    /** İmlecin tuvaldeki son yeri; tuvalin dışındaysa `null` */
    let pointer: Point | null = null;

    const begin = (drag: Dragging, cursor: string) => {
      dragging.current = drag;
      press.current = null;
      site.current = null;
      html.setAttribute("data-pfb-drag", "");
      html.style.setProperty("--pfb-cursor", cursor);
      store.dispatch({ type: "hover", id: null });
    };

    const end = (): Dragging | null => {
      const drag = dragging.current;
      if (!drag) return null;
      dragging.current = null;
      release(drag);
      html.removeAttribute("data-pfb-drag");
      html.style.removeProperty("--pfb-cursor");
      return drag;
    };

    /** Basılan şey eşiği geçti: sürükleme başlar. Bloğun hücresi imlecin basıldığı yerden ölçülür */
    const start = (pressed: Press, now: Point) => {
      const origin = { x: pressed.x, y: pressed.y };
      let drag: Dragging | null = null;
      if (pressed.kind === "block") {
        const found = find(store.getState().doc, pressed.id);
        if (found) drag = startMove(store, found.block, BLOCKS.get(found.block.type)?.label ?? found.block.type, origin);
      } else if (pressed.kind === "handle") drag = startResize(store, pressed.id, pressed.handle, origin);
      else drag = startRows(store, pressed.id, origin);
      press.current = null;
      if (!drag) return;
      drag.point = now;
      // İmleç tuvalin dışına çıksa da olaylar gelmeye devam etsin
      try {
        document.body.setPointerCapture(pressed.pointer);
      } catch {
        /* işaretçi artık yoksa sürükleme tuvalin içinde yine çalışır */
      }
      begin(drag, pressed.kind === "handle" ? CURSOR[pressed.handle] : pressed.kind === "rows" ? "ns-resize" : "grabbing");
    };

    /** İmlecin altındaki blok vurgulanır; üst ya da alt bilginin üstündeyse onun örtüsü açılır */
    const hoverAt = (target: EventTarget | null, x: number, y: number) => {
      const part = siteAt(x, y);
      site.current = part;
      store.dispatch({ type: "hover", id: part ? null : blockAt(target) });
    };

    /* Her karede: sürükleme bir adım atar, kenarda sayfa kayar, arayüz sayfanın gerçek yerine gelir */
    let raf = 0;
    let shown = NO_FRAME;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const drag = dragging.current;
      const point = drag?.point ?? null;
      if (point) {
        const { x, y } = point;
        const by = y < EDGE ? -(EDGE - y) / 5 - 1 : y > window.innerHeight - EDGE ? (y - (window.innerHeight - EDGE)) / 5 + 1 : 0;
        if (by) window.scrollBy({ top: by, behavior: "instant" });
        if (chip.current) chip.current.style.translate = `${x}px ${y}px`;
      }
      if (drag) step(store, drag);
      const next = measure(store.getState(), drag, site.current);
      // Hiçbir şey yerinden oynamadıysa yeniden çizilmez
      if (same(shown, next)) return;
      shown = next;
      setFrame(next);
    };
    raf = requestAnimationFrame(tick);

    /* Kabuğun "Blok ekle" menüsünden gelen sürükleme, "bloğa git", panellerin yeri, animasyon önizlemesi */
    const api: CanvasApi = {
      dragStart: (dragged) => {
        const previous = end();
        if (previous) cancel(store, previous);
        begin({ kind: "palette", dragged, point: null, target: null }, "grabbing");
      },
      dragMove: (point) => {
        const drag = dragging.current;
        if (drag?.kind === "palette") drag.point = point;
      },
      dragEnd: (): Drop | null => {
        const drag = dragging.current;
        if (drag?.kind !== "palette") return null;
        step(store, drag);
        end();
        const target = drag.target;
        if (!target) return null;
        return target.at ? { place: target.place, wrap: target.wrap, at: target.at } : { place: target.place, wrap: target.wrap };
      },
      reveal: (id) => blockElement(id)?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }),
      rectOf: (id) => boxOf(blockElement(id)),
      preview: (id, trigger) => {
        const element = blockElement(id);
        if (element) playMotion(element, trigger);
      },
    };
    bridge.connect(api);

    const onPointerDown = (event: PointerEvent) => {
      if (foreign(event)) return;
      swallow(event);
      if (event.button !== 0 || dragging.current) return;
      takeFocus();
      // Bölümün paneli, yerleşimler ve üst bilginin paneli sayfaya tıklanınca kapanır (bloğun paneli seçim değişince:
      // core/state.ts). Üst bilginin kendi düğmesi düzenleyicinin ögesidir (`foreign`): paneli kapatıp yeniden açmaz
      const open = store.getState().ui.panel;
      if (open?.kind === "section" || open?.kind === "layouts" || open?.kind === "header") store.dispatch({ type: "panel", panel: null });
      const id = blockAt(event.target);
      store.dispatch({ type: "select", id });
      // Bölümler sürüklenmez: oklarla yer değiştirir
      const found = id ? find(store.getState().doc, id) : null;
      press.current = found && found.place.parent !== ROOT ? { kind: "block", id: found.block.id, x: event.clientX, y: event.clientY, pointer: event.pointerId } : null;
    };

    const onPointerMove = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY };
      const drag = dragging.current;
      if (drag) {
        // Kabuktan gelen sürüklemenin imlecini kabuk verir
        if (drag.kind !== "palette") drag.point = pointer;
        return;
      }
      const pressed = press.current;
      if (pressed) {
        if (Math.hypot(pointer.x - pressed.x, pointer.y - pressed.y) >= THRESHOLD) start(pressed, pointer);
        return;
      }
      if (!foreign(event)) hoverAt(event.target, pointer.x, pointer.y);
    };

    const onPointerUp = (event: PointerEvent) => {
      press.current = null;
      const drag = dragging.current;
      if (!drag || drag.kind === "palette") return;
      drag.point = { x: event.clientX, y: event.clientY };
      step(store, drag);
      end();
      if (drag.kind === "move" && !drag.inGrid && drag.target) {
        const { place, wrap, at } = drag.target;
        commitDrop(store, drag.dragged, at ? { place, wrap, at } : { place, wrap });
      }
    };

    const onPointerCancel = () => {
      press.current = null;
      const drag = dragging.current;
      if (!drag || drag.kind === "palette") return;
      cancel(store, drag);
      end();
    };

    const onLeave = () => {
      pointer = null;
      site.current = null;
      if (!dragging.current) store.dispatch({ type: "hover", id: null });
    };

    /** Sayfa kayınca imlecin altındaki blok değişir: imleç kıpırdamasa da vurgu onu izler */
    const onScroll = () => {
      if (!pointer || dragging.current || press.current) return;
      const hit = document.elementFromPoint(pointer.x, pointer.y);
      if (hit && !inUi(hit) && !inEditing(hit)) hoverAt(hit, pointer.x, pointer.y);
    };

    /**
     * Çift tıklama: işaretli bir metinde yerinde yazma başlar (metin, kendisine en yakın bloğundur); başka yerde bloğun
     * paneli açılır, bölümde bölümün içerik sekmesi.
     */
    const onDoubleClick = (event: MouseEvent) => {
      if (foreign(event)) return;
      swallow(event);
      const element = event.target as Element | null;
      if (!element || typeof element.closest !== "function" || !element.closest('[data-slot="root:main"]')) return;
      const marked = element.closest<HTMLElement>("[data-f]");
      const owner = marked?.closest<HTMLElement>("[data-b]");
      if (marked?.dataset.f && owner?.dataset.b) {
        store.dispatch({ type: "edit", target: { id: owner.dataset.b, field: marked.dataset.f } });
        return;
      }
      const found = find(store.getState().doc, blockAt(element) ?? "");
      if (!found) return;
      const id = found.block.id;
      store.dispatch({ type: "panel", panel: found.place.parent === ROOT ? { kind: "section", id, tab: "content" } : { kind: "block", id } });
    };

    /** Sayfanın kendi tıklama, form ve sürükleme davranışları tuvalde yoktur */
    const onInert = (event: Event) => {
      if (!foreign(event)) swallow(event);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      // Yerinde yazılırken klavye yazınındır; arayüzün düğmeleri kendi tuşlarını karşılar
      if (store.getState().ui.editing || foreign(event)) return;
      const drag = dragging.current;
      if (drag && drag.kind !== "palette") {
        swallow(event);
        if (event.key === "Escape") {
          cancel(store, drag);
          end();
        }
        return;
      }
      if (handleKey(event, store, () => bridge.command("save"))) swallow(event);
      // Sekme tuşu odağı sayfanın bağlantılarına taşımasın
      else if (event.key === "Tab") swallow(event);
    };

    const capture = { capture: true } as const;
    const inert = ["click", "auxclick", "mousedown", "mouseup", "submit", "dragstart", "touchstart"] as const;
    window.addEventListener("pointerdown", onPointerDown, capture);
    window.addEventListener("pointermove", onPointerMove, capture);
    window.addEventListener("pointerup", onPointerUp, capture);
    window.addEventListener("pointercancel", onPointerCancel, capture);
    window.addEventListener("dblclick", onDoubleClick, capture);
    window.addEventListener("keydown", onKeyDown, capture);
    for (const name of inert) window.addEventListener(name, onInert, capture);
    window.addEventListener("scroll", onScroll, { passive: true });
    html.addEventListener("pointerleave", onLeave);
    // Çerçeve yeniden yüklenirken kabuk eski tuvale seslenmesin
    const onHide = () => bridge.connect(null);
    window.addEventListener("pagehide", onHide);

    return () => {
      cancelAnimationFrame(raf);
      end();
      window.removeEventListener("pointerdown", onPointerDown, capture);
      window.removeEventListener("pointermove", onPointerMove, capture);
      window.removeEventListener("pointerup", onPointerUp, capture);
      window.removeEventListener("pointercancel", onPointerCancel, capture);
      window.removeEventListener("dblclick", onDoubleClick, capture);
      window.removeEventListener("keydown", onKeyDown, capture);
      for (const name of inert) window.removeEventListener(name, onInert, capture);
      window.removeEventListener("scroll", onScroll);
      html.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pagehide", onHide);
      bridge.connect(null);
    };
  }, [bridge, store]);

  /** Tutamaca basıldı: eşiği geçince boyutlandırma başlar (yukarıdaki `pointermove`) */
  const onHandle = (handle: Handle, event: ReactPointerEvent) => {
    const id = frame.focus?.id;
    if (event.button !== 0 || !id || dragging.current) return;
    event.preventDefault();
    takeFocus();
    press.current = { kind: "handle", id, handle, x: event.clientX, y: event.clientY, pointer: event.pointerId };
  };

  const onRows = (event: ReactPointerEvent) => {
    const id = frame.rows?.id;
    if (event.button !== 0 || !id || dragging.current) return;
    event.preventDefault();
    takeFocus();
    press.current = { kind: "rows", id, x: event.clientX, y: event.clientY, pointer: event.pointerId };
  };

  const { width, height } = frame;
  return (
    <div lang={UI_LANG} className={cx("pfs pfb-layer", frame.drag && "is-dragging")} data-pfb-ui="">
      {frame.lines ? <GridOverlay lines={frame.lines} /> : null}
      {frame.section ? <SectionChrome store={store} doc={doc} ui={ui} id={frame.section.id} box={frame.section.box} tools={frame.section.tools} width={width} /> : null}
      {frame.rows ? <RowsHandle store={store} doc={doc} id={frame.rows.id} grid={frame.rows.grid} onDrag={onRows} /> : null}
      {frame.hover ? <HoverMark box={frame.hover.box} label={frame.hover.label} /> : null}
      {frame.focus ? (
        <BlockChrome
          store={store}
          doc={doc}
          id={frame.focus.id}
          box={frame.focus.box}
          field={frame.focus.field}
          bare={ui.editing !== null}
          dragging={frame.drag !== null}
          quiet={frame.focus.quiet}
          width={width}
          height={height}
          onHandle={onHandle}
        />
      ) : null}
      {frame.drop ? <DropMark drop={frame.drop} /> : null}
      {frame.chip ? <DragChip ref={chip} label={frame.chip} /> : null}
      {frame.site ? (
        <SiteChrome
          bridge={bridge}
          part={frame.site.part}
          box={frame.site.box}
          onLeave={() => {
            site.current = null;
          }}
        />
      ) : null}
    </div>
  );
}
