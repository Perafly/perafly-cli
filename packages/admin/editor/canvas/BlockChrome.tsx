"use client";

/*
 * Seçili bloğun tuvaldeki araçları: ince mavi çerçeve, serbest ızgarada sekiz boyutlandırma tutamacı ve bloğun sol üst
 * köşesinin üstünde yüzen araç çubuğu.
 *
 * Araç çubuğu: "Yaz" (blokta yerinde yazılabilen bir metin varsa) ve "Düzenle"; ızgarada dikey hizalama ve sabitleme,
 * alt alta dizen yuvada yukarı ve aşağı; "Çoğalt" ve "Kaldır". Bloğun üstünde yer yoksa altına geçer, görünüm
 * alanından taşmaz. Yerinde yazılırken yalnız çerçeve kalır (araçları yazının araç çubuğu çizer, ./TextEdit.tsx);
 * sürüklerken araç çubuğu gizlenir.
 */
import type { PointerEvent as ReactPointerEvent } from "react";
import { BLOCKS } from "@site/blocks";
import { HANDLES, type Handle } from "../../core/box";
import type { BlockLook } from "../../core/look";
import { canPlace, isGridPlace } from "../../core/normalize";
import { find, zone } from "../../core/tree";
import type { PageDoc } from "../../core/types";
import type { Box, EditorStore } from "../bridge";
import { hasRoom } from "../drop";
import type { IconName } from "../icons";
import { IconButton } from "../shell/ui";
import { duplicateBlock } from "../shortcuts";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    top: "üstte",
    middle: "ortada",
    bottom: "altta",
    toolbar: (name: string) => `Blok: ${name}`,
    write: "Yaz",
    edit: "Düzenle",
    valign: (where: string) => `Dikey hizala: ${where}`,
    pin: "Sabitle",
    up: "Yukarı",
    down: "Aşağı",
    duplicate: "Çoğalt",
    remove: "Kaldır",
    deleteKey: "Sil",
  },
  en: {
    top: "top",
    middle: "middle",
    bottom: "bottom",
    toolbar: (name: string) => `Block: ${name}`,
    write: "Edit text",
    edit: "Edit",
    valign: (where: string) => `Vertical align: ${where}`,
    pin: "Pin",
    up: "Move up",
    down: "Move down",
    duplicate: "Duplicate",
    remove: "Remove",
    deleteKey: "Delete",
  },
});

/**
 * Bloğun kopyası hemen ardına sığıyor mu (../shortcuts.ts `canDuplicate` ile aynı kural). Belgeden hesaplanır: çizim
 * deponun o anki hâlini okumaz.
 */
export const canCopy = (doc: PageDoc, id: string): boolean => {
  const found = find(doc, id);
  return found !== null && hasRoom(doc, found.block) && canPlace(doc, BLOCKS, found.block, { ...found.place, index: found.place.index + 1 });
};

/** Araç çubuğunun ölçüleri: düğme (takımın orta simge düğmesi), iç boşluk, ayraç (canvas.css `.pfb-bar` ile aynı) */
const BAR = { button: 36, pad: 3, sep: 9 } as const;
/** Bloğa ve görünüm alanının kenarına uzaklık */
const GAP = 8;

/** Tutamaçların bloğun kutusundaki yeri: genişlik ve boyun kesri */
const SPOT: Record<Handle, readonly [number, number]> = { nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5] };

/** Dikey hizalamanın sırası: üst → orta → alt → üst */
const VALIGN: readonly { value: BlockLook["valign"]; icon: IconName; label: string }[] = [
  { value: undefined, icon: "valign-top", label: T.top },
  { value: "center", icon: "valign-middle", label: T.middle },
  { value: "bottom", icon: "valign-bottom", label: T.bottom },
];

export interface BlockChromeProps {
  store: EditorStore;
  doc: PageDoc;
  id: string;
  box: Box;
  /** Bloğa ait ilk yazılabilir metnin alanı; yoksa "Yaz" düğmesi yok */
  field: string | null;
  /** Yalnız çerçeve: yerinde yazılıyor */
  bare: boolean;
  /** Bir sürükleme sürüyor: araç çubuğu yok */
  dragging: boolean;
  /** Görünüm alanının boyu */
  width: number;
  height: number;
  /** Bloğun paneli açık: araç çubuğu çizilmez, çerçeve ve tutamaçlar kalır */
  quiet: boolean;
  /** Bir tutamaca basıldı */
  onHandle: (handle: Handle, event: ReactPointerEvent) => void;
}

export function BlockChrome({ store, doc, id, box, field, bare, dragging, quiet, width, height, onHandle }: BlockChromeProps) {
  const found = find(doc, id);
  if (!found) return null;
  const { block, place } = found;
  const grid = isGridPlace(doc, BLOCKS, place);
  const outline = <div className="pfb-outline is-selected" style={box} />;
  if (bare) return outline;

  const handles = grid
    ? HANDLES.map((handle) => (
        <span
          key={handle}
          className="pfb-handle pfb-live"
          data-h={handle}
          style={{ left: box.left + SPOT[handle][0] * box.width, top: box.top + SPOT[handle][1] * box.height }}
          aria-hidden="true"
          onPointerDown={(event) => onHandle(handle, event)}
        />
      ))
    : null;

  const shown = box.top < height && box.top + box.height > 0;
  if (dragging || quiet || !shown) {
    return (
      <>
        {outline}
        {handles}
      </>
    );
  }

  const count = zone(doc, place.parent, place.slot).length;
  const valign = VALIGN.findIndex((entry) => entry.value === block.look?.valign);
  const current = VALIGN[Math.max(0, valign)];
  const next = VALIGN[(Math.max(0, valign) + 1) % VALIGN.length];
  const pinned = block.look?.pin === true;
  const look = (patch: Partial<BlockLook>) => store.dispatch({ type: "look", id, patch, at: Date.now() });

  // Yer: bloğun üstü; olmazsa altı; o da olmazsa ekranın tepesi. Her durumda görünüm alanının içinde
  const buttons = (field ? 1 : 0) + 5;
  const barWidth = BAR.pad * 2 + buttons * BAR.button + 2 * BAR.sep;
  const barHeight = BAR.pad * 2 + BAR.button;
  const above = box.top - GAP - barHeight;
  const below = box.top + box.height + GAP;
  const top = above >= GAP ? above : below + barHeight <= height - GAP ? below : GAP;
  const left = Math.max(GAP, Math.min(box.left, width - GAP - barWidth));

  return (
    <>
      {outline}
      {handles}
      <div className="pfb-bar pfb-live" style={{ left, top: Math.max(GAP, Math.min(top, height - GAP - barHeight)) }} role="toolbar" aria-label={T.toolbar(BLOCKS.get(block.type)?.label ?? block.type)}>
        {field ? <IconButton icon="write" label={T.write} tip="top" onClick={() => store.dispatch({ type: "edit", target: { id, field } })} /> : null}
        <IconButton icon="pencil" label={T.edit} tip="top" onClick={() => store.dispatch({ type: "panel", panel: { kind: "block", id } })} />
        <span className="pfb-bar-sep" aria-hidden="true" />
        {grid ? (
          <>
            <IconButton icon={current.icon} label={T.valign(current.label)} tip="top" onClick={() => look({ valign: next.value })} />
            <IconButton icon="pin" label={T.pin} tip="top" active={pinned} onClick={() => look({ pin: pinned ? undefined : true })} />
          </>
        ) : (
          <>
            <IconButton icon="arrow-up" label={T.up} keys={["Alt", "↑"]} tip="top" disabled={place.index === 0} onClick={() => store.dispatch({ type: "shift", id, by: -1 })} />
            <IconButton icon="arrow-down" label={T.down} keys={["Alt", "↓"]} tip="top" disabled={place.index >= count - 1} onClick={() => store.dispatch({ type: "shift", id, by: 1 })} />
          </>
        )}
        <span className="pfb-bar-sep" aria-hidden="true" />
        <IconButton icon="duplicate" label={T.duplicate} keys={["⌘", "D"]} tip="top" disabled={!canCopy(doc, id)} onClick={() => duplicateBlock(store, id)} />
        <IconButton icon="trash" label={T.remove} keys={[T.deleteKey]} tip="top" tone="danger" onClick={() => store.dispatch({ type: "remove", id })} />
      </div>
    </>
  );
}
