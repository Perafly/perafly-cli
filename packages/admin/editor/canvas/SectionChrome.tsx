"use client";

/*
 * Etkin bölümün tuvaldeki araçları: mavi çerçeve, üst ve alt kenarın ortasında "Bölüm ekle", sol üstte katmanlar ve
 * "Blok ekle" (yalnız içine blok konabilen bölümde), sağ üstte bölümün işlem kartı. Serbest bölümün satır sayısı
 * tutamacı ayrıdır (`RowsHandle`): satır sürüklenirken bölümün öteki araçları gizlenir, tutamaç kalır.
 *
 * İçindeki bir blok seçiliyken bölüm sadedir (`compact`): yalnız çerçeve ve katmanlar düğmesi; seçili bloğun araç
 * çubuğu öne çıkar. Bölümün ya da içindeki bir bloğun paneli açıkken (`none`) yalnız çerçeve kalır.
 *
 * Düğmeler yalnız eylem gönderir; paneli kabuk çizer (`ui.panel`). Uzun bir bölümde üstteki araçlar ekranda kalır:
 * bölümün üst kenarı yukarı kaydıkça görünüm alanının tepesinde dururlar, bölümün alt kenarına gelince onunla giderler.
 */
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { BLOCKS } from "@site/blocks";
import type { EditorUi } from "../../core/state";
import { find } from "../../core/tree";
import type { PageDoc } from "../../core/types";
import type { Box, EditorStore } from "../bridge";
import { Button, IconButton, Tooltip } from "../shell/ui";
import { duplicateBlock, toggleLayers } from "../shortcuts";
import { canCopy } from "./BlockChrome";
import type { SectionTools } from "./frame";
import { ROWS, minRows } from "./gesture";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    content: "Bölümün içeriği",
    layers: "Katmanlar",
    addBlock: "Blok ekle",
    addSection: "Bölüm ekle",
    card: (name: string) => `Bölüm: ${name}`,
    edit: "Bölümü düzenle",
    layouts: "Yerleşimler",
    duplicate: "Bölümü çoğalt",
    save: "Bölümü kaydet",
    noSave: "Sitenin alt bilgisi kaydedilemez",
    up: "Yukarı taşı",
    down: "Aşağı taşı",
    remove: "Kaldır",
    rows: (count: number) => `Satırlar: ${count} · sürükleyin`,
    rowCount: "Satır sayısı",
  },
  en: {
    content: "Section content",
    layers: "Layers",
    addBlock: "Add block",
    addSection: "Add section",
    card: (name: string) => `Section: ${name}`,
    edit: "Edit section",
    layouts: "Layouts",
    duplicate: "Duplicate section",
    save: "Save section",
    noSave: "The site footer can't be saved",
    up: "Move up",
    down: "Move down",
    remove: "Remove",
    rows: (count: number) => `Rows: ${count} · drag to change`,
    rowCount: "Number of rows",
  },
});

/** Araçların bölüm kenarından ve görünüm alanının tepesinden uzaklığı */
const INSET = 16;
/** Sol üstteki düğmelerin boyu (arayüz takımının büyük düğmesi) */
const TOOLS = 44;
/** Sağ üstteki kartın ölçüleri: iç boşluk, satır boyu, satır arası (canvas.css `.pfb-card` ile aynı) */
const CARD = { pad: 6, row: 36, gap: 4 } as const;

/** Üst araçların tepesi: bölümün içinde, ekranın tepesinden aşağıda, bölümün alt kenarını aşmadan */
const topOf = (box: Box, height: number): number => Math.min(Math.max(box.top + INSET, INSET), box.top + box.height - INSET - height);

const place = (left: number, top: number): CSSProperties => ({ left, top });

const openPanel = (store: EditorStore, panel: NonNullable<EditorUi["panel"]>) => store.dispatch({ type: "panel", panel });

export interface SectionChromeProps {
  store: EditorStore;
  doc: PageDoc;
  ui: EditorUi;
  id: string;
  box: Box;
  /** Hangi araçlar görünür (./frame.ts `SectionTools`) */
  tools: SectionTools;
  /** Görünüm alanının genişliği */
  width: number;
}

export function SectionChrome({ store, doc, ui, id, box, tools, width }: SectionChromeProps) {
  const block = find(doc, id)?.block;
  if (!block) return null;
  if (tools === "none") return <div className="pfb-section" style={box} />;
  const compact = tools === "compact";
  const slots = (BLOCKS.get(block.type)?.slots?.length ?? 0) > 0;
  const layersOpen = ui.panel?.kind === "layers" && ui.panel.section === id;

  return (
    <>
      <div className="pfb-section" style={box} />

      {slots ? (
        <div className="pfb-tools pfb-live" style={place(box.left + INSET, topOf(box, TOOLS))} role="group" aria-label={T.content}>
          <IconButton icon="layers" label={T.layers} keys={["L"]} variant="card" size="lg" active={layersOpen} onClick={() => toggleLayers(store, id)} />
          {compact ? null : (
            <Button variant="card" size="lg" upper icon="plus" onClick={() => openPanel(store, { kind: "add-block", section: id })}>
              {T.addBlock}
            </Button>
          )}
        </div>
      ) : null}

      {compact ? null : <SectionActions store={store} doc={doc} id={id} box={box} width={width} />}
    </>
  );
}

/** Bölümün tam araçları: üst ve alt kenarda "Bölüm ekle", sağ üstte işlem kartı */
function SectionActions({ store, doc, id, box, width }: Omit<SectionChromeProps, "ui" | "tools">) {
  const found = find(doc, id);
  if (!found) return null;
  const { block, place: at } = found;
  const def = BLOCKS.get(block.type);
  const index = at.index;
  const last = doc.blocks.length - 1;
  const layouts = (def?.layouts?.length ?? 0) > 0;
  const rows = layouts ? 4 : 3;
  const cardHeight = CARD.pad * 2 + rows * CARD.row + (rows - 1) * CARD.gap;
  const right = width - (box.left + box.width) + INSET;
  const middle = box.left + box.width / 2;

  return (
    <>
      <div className="pfb-pill pfb-live" style={place(middle, box.top)}>
        <Button variant="blue" size="sm" upper onClick={() => openPanel(store, { kind: "add-section", index })}>
          {T.addSection}
        </Button>
      </div>
      <div className="pfb-pill pfb-live" style={place(middle, box.top + box.height)}>
        <Button variant="blue" size="sm" upper onClick={() => openPanel(store, { kind: "add-section", index: index + 1 })}>
          {T.addSection}
        </Button>
      </div>

      <div className="pfb-card pfb-live" style={{ right, top: topOf(box, cardHeight) }} role="group" aria-label={T.card(def?.label ?? block.type)}>
        <Button
          variant="outline"
          upper
          icon="pencil"
          block
          onClick={() => {
            store.dispatch({ type: "select", id });
            openPanel(store, { kind: "section", id });
          }}
        >
          {T.edit}
        </Button>
        {layouts ? (
          <Button variant="outline" upper icon="columns" block onClick={() => openPanel(store, { kind: "layouts", id })}>
            {T.layouts}
          </Button>
        ) : null}
        <div className="pfb-card-icons">
          <IconButton icon="duplicate" label={T.duplicate} tip="left" disabled={!canCopy(doc, id)} onClick={() => duplicateBlock(store, id)} />
          {/* "Kaydedilenler"e: pencereyi kabuk açar (shell/SaveSectionModal.tsx). Ortak parçanın bölümü kaydedilemez */}
          <IconButton
            icon="heart"
            label={T.save}
            tip="bottom"
            off={def?.part ? T.noSave : undefined}
            onClick={() => openPanel(store, { kind: "save-section", id })}
          />
          <IconButton icon="arrow-up" label={T.up} tip="bottom" disabled={index === 0} onClick={() => store.dispatch({ type: "shift", id, by: -1 })} />
          <IconButton icon="arrow-down" label={T.down} tip="bottom" disabled={index >= last} onClick={() => store.dispatch({ type: "shift", id, by: 1 })} />
        </div>
        <Button variant="danger" upper icon="trash" block onClick={() => store.dispatch({ type: "remove", id })}>
          {T.remove}
        </Button>
      </div>
    </>
  );
}

/**
 * Serbest bölümün en az satır sayısı: ızgaranın sağ alt köşesinde mavi kare. Aşağı-yukarı sürüklenir; klavyede oklar
 * birer satır değiştirir. Hiçbir zaman blokların kapladığı son satırın altına inmez.
 */
export function RowsHandle({ store, doc, id, grid, onDrag }: { store: EditorStore; doc: PageDoc; id: string; grid: Box; onDrag: (event: ReactPointerEvent) => void }) {
  const section = find(doc, id)?.block;
  if (!section) return null;
  const current = typeof section.props.rows === "number" ? section.props.rows : ROWS.min;
  const min = minRows(section);
  const onKey = (event: ReactKeyboardEvent) => {
    const by = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!by) return;
    event.preventDefault();
    const rows = Math.max(min, Math.min(ROWS.max, Math.max(current, min) + by));
    if (rows !== current) store.dispatch({ type: "props", id, patch: { rows }, at: Date.now() });
  };
  return (
    <div className="pfb-rows pfb-live" style={place(grid.left + grid.width, grid.top + grid.height)}>
      <Tooltip label={T.rows(Math.max(current, min))} side="left">
        <Button variant="blue" size="sm" icon="rows" aria-label={T.rowCount} onPointerDown={onDrag} onKeyDown={onKey} />
      </Tooltip>
    </div>
  );
}
