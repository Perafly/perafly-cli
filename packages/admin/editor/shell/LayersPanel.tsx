"use client";

/*
 * Katmanlar: bir bölümün blok ağacı, belgedeki sırasıyla (serbest ızgarada sonraki blok öndedir). Tuvalde üst üste
 * binen, çok küçük ya da gizlenmiş bloğu seçmenin yolu budur.
 *
 * Seçim ve üzerinde durma tuvalle ortaktır: burada üstüne gelinen blok tuvalde, tuvalde üstüne gelinen burada
 * vurgulanır. Tıklamak seçer ve tuvali bloğa kaydırır; çift tıklamak bloğun panelini açar. Göz düğmesi bloğu sitede
 * gizler (`look.hidden`); seçili satırın menüsü sırasını değiştirir, çoğaltır, siler.
 */
import { useEffect, useRef, useState } from "react";
import { BLOCKS } from "@site/blocks";
import { plain } from "../../core/markup";
import { parasText } from "../../core/paras";
import { valueAt } from "../../core/path";
import type { Block, BlockGroup } from "../../core/types";
import type { PanelSpot, Shell } from "../env";
import { Glyph } from "../icons";
import { canDuplicate, duplicateBlock } from "../shortcuts";
import { useStore } from "../useStore";
import { FloatingPanel, IconButton, Menu, Popover, cx } from "./ui";
import "./shell.css";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    editSection: "Bölümü düzenle",
    edit: "Düzenle",
    forward: "Öne getir",
    up: "Yukarı taşı",
    backward: "Arkaya gönder",
    down: "Aşağı taşı",
    duplicate: "Çoğalt",
    remove: "Sil",
    layers: "Katmanlar",
    blocks: "Bölümün blokları",
    emptySlot: " · boş",
    hidden: " (gizli)",
    show: "Göster",
    hide: "Gizle",
    actions: "Katman işlemleri",
    none: "Bu bölümde henüz blok yok.",
  },
  en: {
    editSection: "Edit section",
    edit: "Edit",
    forward: "Bring forward",
    up: "Move up",
    backward: "Send backward",
    down: "Move down",
    duplicate: "Duplicate",
    remove: "Delete",
    layers: "Layers",
    blocks: "Section blocks",
    emptySlot: " · empty",
    hidden: " (hidden)",
    show: "Show",
    hide: "Hide",
    actions: "Layer actions",
    none: "This section has no blocks yet.",
  },
});

export interface LayersPanelProps {
  shell: Shell;
  /** Bölümün (kökteki bloğun) kimliği */
  section: string;
  at: PanelSpot;
  onClose: () => void;
}

interface BlockRow {
  kind: "block";
  block: Block;
  depth: number;
  label: string;
  summary: string;
  group: BlockGroup;
  /** Bölümün kendisi (ağacın kökü) */
  root: boolean;
  /** Yuvasındaki sırası ve yuvadaki blok sayısı: menüdeki "öne getir" / "arkaya gönder" bunlarla etkinleşir */
  index: number;
  count: number;
  /** Yuva serbest ızgara: sıra, blokların önde-arkada durmasıdır */
  grid: boolean;
}

/** Birden çok yuvası olan bloğun yuva başlığı: "Sol sütun" */
interface SlotRow {
  kind: "slot";
  key: string;
  depth: number;
  label: string;
  empty: boolean;
}

type Row = BlockRow | SlotRow;

/**
 * Satırda türün adının ardından gösterilen kısa metin: türün özet alanı (`BlockMeta.summary`, bir alan yolu). Paragraf
 * biçimli alanın (`TextField.paras`) işaretleri atılır: başlıkla başlayan metin "# …" diye görünmez.
 */
const summaryOf = (block: Block, field: string | undefined): string => {
  const value = field ? valueAt(block.props, field) : undefined;
  if (typeof value !== "string") return "";
  const paras = BLOCKS.get(block.type)?.fields.some((entry) => entry.name === field && entry.type === "text" && entry.paras === true);
  const text = plain(paras ? parasText(value) : value);
  return text.length > 48 ? `${text.slice(0, 47)}…` : text;
};

/**
 * Yuvalarındaki ilk blokların asıl metni (`BlockMeta.main`): metinleri yuvalarındaki bloklarda duran bölüm (başlığı bir
 * Başlık bloğu) katmanlarda yine başlığıyla görünür.
 */
const slotSummary = (block: Block): string => {
  const def = BLOCKS.get(block.type);
  for (const slot of def?.slots ?? []) {
    for (const child of block.slots?.[slot.name] ?? []) {
      const own = summaryOf(child, BLOCKS.get(child.type)?.main);
      const found = own || slotSummary(child);
      if (found) return found;
    }
  }
  return "";
};

const rowsOf = (section: Block): Row[] => {
  const rows: Row[] = [];
  const visit = (block: Block, depth: number, index: number, count: number, grid: boolean) => {
    const def = BLOCKS.get(block.type);
    rows.push({ kind: "block", block, depth, label: def?.label ?? block.type, summary: summaryOf(block, def?.summary) || (depth === 0 ? slotSummary(block) : ""), group: def?.group ?? "element", root: depth === 0, index, count, grid });
    const slots = def?.slots ?? [];
    for (const slot of slots) {
      const children = block.slots?.[slot.name] ?? [];
      const inner = slots.length > 1 ? depth + 2 : depth + 1;
      if (slots.length > 1) rows.push({ kind: "slot", key: `${block.id}:${slot.name}`, depth: depth + 1, label: slot.label, empty: children.length === 0 });
      children.forEach((child, at) => visit(child, inner, at, children.length, slot.grid === true));
    }
  };
  visit(section, 0, 0, 1, false);
  return rows;
};

const rowId = (id: string): string => `pfh-layer-${id}`;

/** Satırın sol boşluğu: iç içe her düzey biraz daha içeride */
const indent = (depth: number): number => 10 + depth * 14;

export function LayersPanel({ shell, section, at, onClose }: LayersPanelProps) {
  const { store } = shell.bridge;
  const doc = useStore(store, (state) => state.doc);
  const selected = useStore(store, (state) => state.selected);
  const hovered = useStore(store, (state) => state.hovered);
  const [menu, setMenu] = useState(false);
  const more = useRef<HTMLButtonElement>(null);

  const root = doc.blocks.find((block) => block.id === section) ?? null;
  const rows = root ? rowsOf(root) : [];
  const current = rows.find((row): row is BlockRow => row.kind === "block" && row.block.id === selected) ?? null;

  // Tuvalde seçilen bloğun satırı listede görünür yere gelir
  useEffect(() => {
    if (selected) document.getElementById(rowId(selected))?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const pick = (id: string) => {
    setMenu(false);
    store.dispatch({ type: "select", id });
    shell.bridge.canvas?.reveal(id);
  };

  const edit = (row: BlockRow) => {
    store.dispatch({ type: "panel", panel: row.root ? { kind: "section", id: row.block.id } : { kind: "block", id: row.block.id } });
  };

  const toggle = (block: Block) => {
    store.dispatch({ type: "look", id: block.id, patch: { hidden: block.look?.hidden ? undefined : true }, at: Date.now() });
  };

  const choose = (action: string) => {
    setMenu(false);
    if (!current) return;
    const { id } = current.block;
    if (action === "edit") edit(current);
    else if (action === "forward") store.dispatch({ type: "shift", id, by: 1 });
    else if (action === "backward") store.dispatch({ type: "shift", id, by: -1 });
    else if (action === "duplicate") duplicateBlock(store, id);
    else if (action === "remove") store.dispatch({ type: "remove", id });
  };

  const menuItems = (row: BlockRow) => {
    if (row.root) return [{ id: "edit", label: T.editSection, icon: "pencil" as const }];
    const first = row.index === 0;
    const last = row.index === row.count - 1;
    return [
      { id: "edit", label: T.edit, icon: "pencil" as const },
      "divider" as const,
      // Serbest ızgarada sonraki blok öndedir; alt alta dizilen yuvada sıra yukarıdan aşağıyadır
      row.grid ? { id: "forward", label: T.forward, icon: "bringFront" as const, disabled: last } : { id: "backward", label: T.up, icon: "arrowUp" as const, disabled: first },
      row.grid ? { id: "backward", label: T.backward, icon: "sendBack" as const, disabled: first } : { id: "forward", label: T.down, icon: "arrowDown" as const, disabled: last },
      "divider" as const,
      { id: "duplicate", label: T.duplicate, icon: "duplicate" as const, keys: ["⌘", "D"], disabled: !canDuplicate(store, row.block.id) },
      { id: "remove", label: T.remove, icon: "trash" as const, tone: "danger" as const },
    ];
  };

  return (
    <FloatingPanel label={T.layers} title={T.layers} initial={at} width={240} height={500} onClose={onClose} flush>
      <ul className="pfh-layers" aria-label={T.blocks} onPointerLeave={() => store.dispatch({ type: "hover", id: null })}>
        {rows.map((row) => {
          if (row.kind === "slot")
            return (
              <li key={row.key} className="pfh-layer-slot" style={{ paddingLeft: indent(row.depth) }}>
                {row.label}
                {row.empty ? T.emptySlot : null}
              </li>
            );
          const { block } = row;
          const isSelected = block.id === selected;
          const hidden = block.look?.hidden === true;
          return (
            <li
              key={block.id}
              id={rowId(block.id)}
              className={cx("pfh-layer", isSelected && "is-selected", !isSelected && block.id === hovered && "is-hovered", hidden && "is-hidden")}
              onPointerEnter={() => store.dispatch({ type: "hover", id: block.id })}
            >
              <button type="button" className="pfh-layer-main" style={{ paddingLeft: indent(row.depth) }} aria-current={isSelected ? "true" : undefined} onClick={() => pick(block.id)} onDoubleClick={() => edit(row)}>
                <Glyph type={block.type} group={row.group} size={16} />
                <span className="pfh-layer-name">
                  {row.label}
                  {row.summary ? <span className="pfh-layer-text"> · {row.summary}</span> : null}
                  {hidden ? <span className="pfs-vh">{T.hidden}</span> : null}
                </span>
              </button>
              <span className="pfh-layer-tools">
                <IconButton className="pfh-layer-eye" icon={hidden ? "eye-off" : "eye"} label={hidden ? T.show : T.hide} size="sm" tip="top" onClick={() => toggle(block)} />
                {isSelected ? <IconButton ref={more} icon="more" label={T.actions} size="sm" tip="top" active={menu} aria-haspopup="menu" onClick={() => setMenu((open) => !open)} /> : null}
              </span>
            </li>
          );
        })}
        {root && rows.length === 1 && (BLOCKS.get(root.type)?.slots?.length ?? 0) > 0 ? (
          <li className="pfh-layer-none" style={{ paddingLeft: indent(1) }}>
            {T.none}
          </li>
        ) : null}
      </ul>
      {current ? (
        <Popover open={menu} onClose={() => setMenu(false)} anchor={more} label={T.actions} side="bottom" align="end">
          <Menu label={T.actions} items={menuItems(current)} onSelect={choose} />
        </Popover>
      ) : null}
    </FloatingPanel>
  );
}
