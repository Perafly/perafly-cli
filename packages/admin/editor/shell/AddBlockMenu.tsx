"use client";

/*
 * "Blok ekle" menüsü: bir bölümün "+ Blok ekle" düğmesinden açılır. Bölüm olmayan bütün blok türleri, menüdeki
 * gruplarıyla (Temel, Gösterim, Düzen, Veri) ve aramayla.
 *
 * Bir blok iki yolla eklenir:
 *   - tıklanır: bölümün içine, seçili bloğun yanına ya da bölümün ilk uygun yerine (../drop.ts `sectionDrop`);
 *   - sürüklenir: menü gizlenir, bloğun adı imleci izler, tuval bırakılacak yeri çizer (`CanvasApi.dragMove`),
 *     bırakılınca blok oraya konur. Esc sürüklemeyi bırakmadan bitirir.
 *
 * Sürüklemeyi bu menü yürütür, çünkü imleç çerçevenin üstüne geçince olaylar tuvalin belgesine gider: işaretçi önce
 * basılan karoya, sürükleme başlayınca (karo menüyle birlikte kaybolacağı için) hep yerinde duran ada bağlanır.
 */
import { useEffect, useEffectEvent, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { BLOCK_LIST, BLOCKS } from "@site/blocks";
import { newId } from "../../core/ids";
import { createBlock } from "../../core/normalize";
import { LIMITS, type BlockCategory, type BlockGroup } from "../../core/types";
import type { AnyDef } from "../../react/types";
import type { Dragged, Drop } from "../bridge";
import { commitDrop, hasRoom, sectionDrop } from "../drop";
import type { PanelSpot, Shell } from "../env";
import { Glyph } from "../icons";
import { Chip, Empty, FloatingPanel, Notice, TextBox } from "./ui";
import "./shell.css";
import { lower, texts } from "../../i18n";

const T = texts({
  tr: {
    essential: "Temel",
    display: "Gösterim",
    layout: "Düzen",
    data: "Veri",
    full: (max: number) => `Bir sayfa en çok ${max} blok taşır. Yeni blok eklemek için önce birkaçını silin.`,
    noRoom: (label: string) => `"${label}" bu bölüme eklenemiyor: yer kalmadı ya da iç içe blok sınırına gelindi.`,
    title: "Blok ekle",
    search: "Blok ara",
    searchPlaceholder: "Ara",
    noMatch: "Eşleşen blok yok",
    noMatchText: (query: string) => `"${query}" adında ya da açıklamasında geçen bir blok yok.`,
  },
  en: {
    essential: "Basic",
    display: "Display",
    layout: "Layout",
    data: "Data",
    full: (max: number) => `A page can hold at most ${max} blocks. Delete a few before adding a new one.`,
    noRoom: (label: string) => `"${label}" can't be added to this section: there's no room left, or the nesting limit has been reached.`,
    title: "Add block",
    search: "Search blocks",
    searchPlaceholder: "Search",
    noMatch: "No matching blocks",
    noMatchText: (query: string) => `No block has "${query}" in its name or description.`,
  },
});

export interface AddBlockMenuProps {
  shell: Shell;
  /** Bloğun ekleneceği bölümün (kökteki bloğun) kimliği */
  section: string;
  at: PanelSpot;
  onClose: () => void;
}

const CATEGORIES: readonly { id: BlockCategory; label: string }[] = [
  { id: "essential", label: T.essential },
  { id: "display", label: T.display },
  { id: "layout", label: T.layout },
  { id: "data", label: T.data },
];

/** Grubu verilmemiş türün menüdeki grubu. Kökte durmayan "hazır bölüm" türü yoktur; olursa gösterimdedir */
const FROM_GROUP: Record<BlockGroup, BlockCategory> = { element: "essential", layout: "layout", data: "data", section: "display" };

const categoryOf = (def: AnyDef): BlockCategory => def.category ?? FROM_GROUP[def.group];

/** Sürükleme sayılması için imlecin basıldığı yerden uzaklaşması gereken mesafe */
const THRESHOLD = 5;

const FULL = T.full(LIMITS.blocks);

export function AddBlockMenu({ shell, section, at, onClose }: AddBlockMenuProps) {
  const { store } = shell.bridge;
  const [query, setQuery] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  /** Sürüklenen bloğun adı; sürüklenirken menü gizlidir */
  const [dragging, setDragging] = useState<string | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  /** Süren sürüklemeyi bırakmadan bitirir (menü kapanırken) */
  const abort = useRef<(() => void) | null>(null);

  useEffect(() => () => abort.current?.(), []);

  // Menünün başlığı ve kapatma düğmesi yoktur: dışına tıklamak kapatır. Tuval ayrı bir belgedir, oradaki tıklama
  // buraya ulaşmaz; odağın oraya geçmesi (pencerenin `blur`u) aynı anlama gelir
  const close = useEffectEvent(() => {
    // Sürükleme sürerken menü zaten gizlidir ve bırakılınca kendisi kapanır
    if (dragging === null) onClose();
  });
  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest(".pfs-float, .pfh-drag")) return;
      close();
    };
    const onBlur = () => close();
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const needle = lower(query.trim());
  const groups = CATEGORIES.map((category) => ({
    ...category,
    blocks: BLOCK_LIST.filter((def) => !def.root && categoryOf(def) === category.id && (!needle || lower(def.label).includes(needle) || lower(def.description ?? "").includes(needle))),
  })).filter((group) => group.blocks.length > 0);

  /** Yeni blok; sayfanın blok sınırı doluysa `null` (ve bir uyarı) */
  const make = (type: string): Dragged | null => {
    const block = createBlock(BLOCKS, type, newId);
    if (!block) return null;
    if (!hasRoom(store.getState().doc, block)) {
      setProblem(FULL);
      return null;
    }
    return { block, moving: null, label: BLOCKS.get(type)?.label ?? type };
  };

  /** Bloğu koyar, menüyü kapatır ve tuvali yeni bloğa kaydırır */
  const put = (dragged: Dragged, drop: Drop) => {
    commitDrop(store, dragged, drop);
    // Yeni bir bölüme sarılarak konan blok menüyü kendiliğinden kapatmaz
    if (store.getState().ui.panel?.kind === "add-block") store.dispatch({ type: "panel", panel: null });
    // Tuval yeni bloğu bir sonraki çiziminde gösterir; kaydırma ondan sonra
    window.setTimeout(() => shell.bridge.canvas?.reveal(dragged.block.id), 80);
  };

  const add = (type: string) => {
    const made = make(type);
    if (!made) return;
    const { doc, selected } = store.getState();
    const drop = sectionDrop(doc, made.block, section, selected);
    if (!drop) {
      setProblem(T.noRoom(made.label));
      return;
    }
    put(made, drop);
  };

  const press = (type: string, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || !event.isPrimary || abort.current) return;
    const tile = event.currentTarget;
    const pointer = event.pointerId;
    const origin = { x: event.clientX, y: event.clientY };
    let dragged: Dragged | null = null;
    // İmleç çerçevenin üstüne geçince de olaylar bu belgeye gelsin. Bağlı öge olaylarını `window`'a da iletir
    try {
      tile.setPointerCapture(pointer);
    } catch {
      // İşaretçi bağlanamazsa sürükleme yalnız kabuğun üstünde izlenir
    }

    /** Adı imlecin yanına taşır ve tuvale imlecin yerini (tuvalin pikselleriyle) bildirir */
    const track = (moved: PointerEvent) => {
      const element = layer.current;
      if (element) element.style.transform = `translate(${moved.clientX}px, ${moved.clientY}px)`;
      const frame = shell.frame();
      const inside = frame !== null && moved.clientX >= frame.left && moved.clientX < frame.left + frame.width && moved.clientY >= frame.top && moved.clientY < frame.top + frame.height;
      shell.bridge.canvas?.dragMove(inside ? { x: moved.clientX - frame.left, y: moved.clientY - frame.top } : null);
    };

    const stop = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("lostpointercapture", onLost);
      window.removeEventListener("keydown", onKey, true);
      const element = layer.current;
      for (const holder of [tile, element]) if (holder?.isConnected && holder.hasPointerCapture(pointer)) holder.releasePointerCapture(pointer);
      abort.current = null;
      if (dragged) setDragging(null);
    };

    const cancel = () => {
      if (dragged) shell.bridge.canvas?.dragEnd();
      stop();
    };

    const onMove = (moved: PointerEvent) => {
      if (moved.pointerId !== pointer) return;
      if (!dragged) {
        if (Math.hypot(moved.clientX - origin.x, moved.clientY - origin.y) <= THRESHOLD) return;
        const made = make(type);
        if (!made) {
          stop();
          return;
        }
        dragged = made;
        // Karo menüyle birlikte kaybolacak: işaretçi hep yerinde duran ada geçer
        try {
          layer.current?.setPointerCapture(pointer);
        } catch {
          // Geçemezse karo kaybolunca bağ kopar; `lostpointercapture` sürüklemeyi bitirir
        }
        shell.bridge.canvas?.dragStart(made);
        setDragging(made.label);
        setProblem(null);
      }
      track(moved);
    };

    const onUp = (released: PointerEvent) => {
      if (released.pointerId !== pointer) return;
      const moved = dragged;
      if (!moved) {
        stop();
        return;
      }
      track(released);
      const drop = shell.bridge.canvas?.dragEnd() ?? null;
      stop();
      if (drop) put(moved, drop);
    };

    const onCancel = (cancelled: PointerEvent) => {
      if (cancelled.pointerId === pointer) cancel();
    };

    // Bağ, sürükleme sürerken adın kabından koparsa (öge kalktı) sürükleme biter; karodan ada geçiş sayılmaz
    const onLost = (lost: PointerEvent) => {
      if (lost.pointerId === pointer && dragged && lost.target === layer.current) cancel();
    };

    const onKey = (pressed: KeyboardEvent) => {
      if (pressed.key !== "Escape" || !dragged) return;
      // Esc yalnız sürüklemeyi bitirir; menüyü kapatan kısayola ulaşmaz
      pressed.preventDefault();
      pressed.stopPropagation();
      cancel();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("lostpointercapture", onLost);
    window.addEventListener("keydown", onKey, true);
    abort.current = cancel;
  };

  return (
    <>
      {dragging === null ? (
        <FloatingPanel label={T.title} initial={at} width={320} height={500} onClose={onClose} flush bare>
          <div className="pfh-add">
            <TextBox value={query} onChange={setQuery} label={T.search} placeholder={T.searchPlaceholder} icon="search" type="search" native autoFocus />
            {problem ? (
              <div className="pfh-add-problem">
                <Notice kind="error" onClose={() => setProblem(null)}>
                  {problem}
                </Notice>
              </div>
            ) : null}
            {groups.length ? (
              groups.map((group) => (
                <section key={group.id} className="pfh-add-group" aria-labelledby={`pfh-add-${group.id}`}>
                  <h3 id={`pfh-add-${group.id}`} className="pfh-add-title">
                    {group.label}
                  </h3>
                  <ul className="pfh-tiles">
                    {group.blocks.map((def) => (
                      <li key={def.type}>
                        <button type="button" className="pfh-tile" onPointerDown={(event) => press(def.type, event)} onClick={() => add(def.type)}>
                          <Glyph type={def.type} group={def.group} size={16} />
                          <span className="pfh-tile-label">{def.label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            ) : (
              <div className="pfh-add-empty">
                <Empty icon="search" title={T.noMatch} text={T.noMatchText(query.trim())} />
              </div>
            )}
          </div>
        </FloatingPanel>
      ) : null}
      <div ref={layer} className="pfh-drag" aria-hidden="true">
        {dragging !== null ? (
          <span className="pfh-drag-chip">
            <Chip>{dragging}</Chip>
          </span>
        ) : null}
      </div>
    </>
  );
}
