"use client";

/*
 * Bölüm paneli ("Bölümü düzenle"): tasarım, içerik, arka plan ve renk teması. Yüzen bir paneldir; kabuk açar.
 *
 * Sekmeler: "Tasarım" (türün görünüm alanları, gruplarıyla: serbest bölümde ızgara, bölüm, stil, bağlantı), "İçerik"
 * (öteki alanlar), "Arka plan" (./SectionBackground.tsx) ve "Renkler" (./SectionColors.tsx). Alanı olmayan sekme
 * gösterilmez. Arka plan ve renk bölümün görünümüdür (`look`): her bölüm türünde vardır.
 *
 * Bölüm depodan okunur; belgede yoksa panel hiçbir şey çizmez. Her değişiklik bir eylemdir (`props`, `look`).
 */
import { useState, type ReactNode } from "react";
import { BLOCKS } from "@site/blocks";
import type { BlockLook } from "../../core/look";
import type { SectionTab } from "../../core/state";
import { paletteLabels } from "../../core/theme";
import { find } from "../../core/tree";
import type { Props } from "../../core/types";
import type { PanelSpot, Shell } from "../env";
import { DesignGroups } from "../fields/DesignRow";
import { FieldList } from "../fields/FieldList";
import { useStore } from "../useStore";
import { SectionBackground } from "./SectionBackground";
import { SectionColors } from "./SectionColors";
import { FloatingPanel, Notice, Tabs } from "./ui";
import "./panels.css";
import { UI_LANG } from "../lang";
import { texts } from "../../i18n";

const T = texts({
  tr: { design: "Tasarım", content: "İçerik", background: "Arka plan", colors: "Renkler", title: "Bölümü düzenle", settings: "Bölüm ayarları" },
  en: { design: "Design", content: "Content", background: "Background", colors: "Colors", title: "Edit section", settings: "Section settings" },
});

/** Paletin renklerinin adları, arayüzün dilinde */
const PALETTE_NAMES = paletteLabels(UI_LANG);

export interface SectionPanelProps {
  shell: Shell;
  /** Bölümün (kökteki bloğun) kimliği */
  id: string;
  /** Açılışta gösterilecek sekme; verilmezse ilk sekme */
  tab?: SectionTab;
  /** Panelin ilk konumu */
  at: PanelSpot;
  onClose: () => void;
}

const TAB_LABELS: Readonly<Record<SectionTab, string>> = { design: T.design, content: T.content, background: T.background, colors: T.colors };

export function SectionPanel({ shell, id, tab, at, onClose }: SectionPanelProps): ReactNode {
  const { bridge, env } = shell;
  const { store } = bridge;
  const doc = useStore(store, (state) => state.doc);
  const theme = useStore(store, (state) => state.theme);
  // Kişinin seçtiği sekme; kabuk paneli başka bir sekmeyle ya da başka bir bölüm için açarsa geçersizdir
  const [picked, setPicked] = useState<{ id: string; from: SectionTab | undefined; tab: SectionTab } | null>(null);

  const found = find(doc, id);
  const def = found ? BLOCKS.get(found.block.type) : undefined;
  if (!found || !def) return null;

  const { block } = found;
  const design = def.fields.filter((field) => field.design);
  const content = def.fields.filter((field) => !field.design);
  const tabs: SectionTab[] = [];
  if (design.length) tabs.push("design");
  if (content.length) tabs.push("content");
  tabs.push("background", "colors");

  const wanted = picked && picked.id === id && picked.from === tab ? picked.tab : tab;
  const current = wanted && tabs.includes(wanted) ? wanted : tabs[0];
  const look = block.look ?? {};
  const defaults = def.defaults as Props;
  const idPrefix = `pfn-${id}`;
  const palette = theme.palette.map((color, index) => ({ token: `@${index + 1}`, color, label: PALETTE_NAMES[index] }));
  const onProp = (name: string, value: unknown) => store.dispatch({ type: "props", id, patch: { [name]: value }, at: Date.now() });
  const onLook = (patch: Partial<BlockLook>) => store.dispatch({ type: "look", id, patch, at: Date.now() });
  // İçerik sekmesi yoksa bölümün notu ilk sekmenin üstündedir: içeriğin nereden geldiği yine söylenir
  const note = def.note && !content.length && current === tabs[0] ? def.note : undefined;

  let body: ReactNode;
  switch (current) {
    case "design":
      body = <DesignGroups fields={design} values={block.props} defaults={defaults} onChange={onProp} idPrefix={idPrefix} links={env.links} palette={palette} />;
      break;
    case "content":
      body = <FieldList fields={content} values={block.props} defaults={defaults} onChange={onProp} idPrefix={idPrefix} links={env.links} note={def.note} palette={palette} />;
      break;
    case "background":
      body = <SectionBackground look={look} onLook={onLook} palette={palette} />;
      break;
    case "colors":
      body = <SectionColors value={look.theme} palette={theme.palette} onTheme={(next) => onLook({ theme: next })} />;
      break;
  }

  return (
    <FloatingPanel
      label={T.title}
      initial={at}
      height={500}
      onClose={onClose}
      closable={false}
      header={<Tabs label={T.settings} value={current} onChange={(next) => setPicked({ id, from: tab, tab: next })} tabs={tabs.map((name) => ({ id: name, label: TAB_LABELS[name] }))} />}
    >
      <div className="pfn-body" key={`${id}:${current}`}>
        {note ? (
          <div className="pfn-note-top">
            <Notice kind="info">{note}</Notice>
          </div>
        ) : null}
        {body}
      </div>
    </FloatingPanel>
  );
}
