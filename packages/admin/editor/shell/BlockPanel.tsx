"use client";

/*
 * Blok paneli: seçili bloğun içeriği, tasarımı ve animasyonları. Yüzen bir paneldir; kabuk açar (./PanelHost.tsx).
 *
 * Sekmeler: "İçerik" (görünüm olmayan alanlar; yoksa sekme de yok), "Tasarım" (türün görünüm alanları, altında her
 * bloğun görünüm ayarları: ./LookDesign.tsx) ve "Animasyon" (./MotionTab.tsx). Kökteki bir blok (bölüm) bu paneli
 * açmaz; açarsa yalnız alanları gösterilir: bölümün görünümü ve rengi bölüm panelindedir.
 *
 * Blok depodan okunur (`state.doc`); blok belgede yoksa panel hiçbir şey çizmez. Her değişiklik bir eylemdir:
 * ayar (`props`), görünüm (`look`) ya da animasyon listesinin tamamı (`motion`). Art arda aynı ayara yazılanlar depoda
 * tek geri alma adımıdır.
 */
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { BLOCKS } from "@site/blocks";
import type { BlockLook } from "../../core/look";
import { MOTION_LIMIT, motionLabel, type MotionTrigger } from "../../core/motion";
import { isGridPlace } from "../../core/normalize";
import type { BlockTab } from "../../core/state";
import { paletteLabels } from "../../core/theme";
import { ROOT, find } from "../../core/tree";
import type { Props } from "../../core/types";
import type { PanelSpot, Shell } from "../env";
import { DesignGroups } from "../fields/DesignRow";
import { FieldList } from "../fields/FieldList";
import { useStore } from "../useStore";
import { ImageDesign } from "./ImageDesign";
import { LookDesign } from "./LookDesign";
import { MotionAdd, MotionEdit, MotionList, type MotionView } from "./MotionTab";
import { Empty, FloatingPanel, Notice, Tabs } from "./ui";
import "./panels.css";
import { UI_LANG } from "../lang";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    content: "İçerik",
    design: "Tasarım",
    motion: "Animasyon",
    noSettings: "Ayar yok",
    noSettingsText: "Bu bölümün görünümü bölüm panelinden değişir.",
    addTrigger: "Tetikleyici ekle",
    settings: (name: string) => `${name} ayarları`,
  },
  en: {
    content: "Content",
    design: "Design",
    motion: "Animation",
    noSettings: "No settings",
    noSettingsText: "This section's look is changed in the section panel.",
    addTrigger: "Add trigger",
    settings: (name: string) => `${name} settings`,
  },
});

/** Paletin renklerinin adları, arayüzün dilinde */
const PALETTE_NAMES = paletteLabels(UI_LANG);

export interface BlockPanelProps {
  shell: Shell;
  /** Bloğun kimliği */
  id: string;
  /** Açılışta gösterilecek sekme; verilmezse ilk sekme */
  tab?: BlockTab;
  /** Panelin ilk konumu */
  at: PanelSpot;
  onClose: () => void;
}

const TAB_LABELS: Readonly<Record<BlockTab, string>> = { content: T.content, design: T.design, motion: T.motion };

const LIST: MotionView = { kind: "list" };
const NO_MOTION: readonly MotionTrigger[] = [];

/** Alt görünüm hâlâ gösterilebilir mi: ayarlanan tetikleyici silinmiş (geri alma) ya da eklenecek yer kalmamış olabilir */
const settleView = (view: MotionView, motion: readonly MotionTrigger[]): MotionView => {
  if (view.kind === "edit") return motion.some((trigger) => trigger.on === view.on) ? view : LIST;
  if (view.kind === "add") return motion.length < MOTION_LIMIT ? view : LIST;
  return view;
};

export function BlockPanel({ shell, id, tab, at, onClose }: BlockPanelProps): ReactNode {
  const { bridge, env } = shell;
  const { store } = bridge;
  const doc = useStore(store, (state) => state.doc);
  const theme = useStore(store, (state) => state.theme);
  const canvas = useSyncExternalStore(
    bridge.watch,
    () => bridge.canvas,
    () => null,
  );
  // Kişinin seçtiği sekme; kabuk paneli başka bir sekmeyle ya da başka bir blok için açarsa geçersizdir
  const [picked, setPicked] = useState<{ id: string; from: BlockTab | undefined; tab: BlockTab } | null>(null);
  const [motionView, setMotionView] = useState<{ id: string; view: MotionView }>({ id, view: LIST });

  const found = find(doc, id);
  const def = found ? BLOCKS.get(found.block.type) : undefined;
  if (!found || !def) return null;

  const { block } = found;
  const root = found.place.parent === ROOT;
  // Bloğun kendi tasarım bileşeninin çizdiği alanlar (`custom`) sekmelerin alan listelerinde yoktur
  const content = def.fields.filter((field) => !field.design && !field.custom);
  const design = def.fields.filter((field) => field.design && !field.custom);
  const tabs: BlockTab[] = [];
  if (content.length) tabs.push("content");
  if (!root || design.length || def.designPanel || !content.length) tabs.push("design");
  if (!root) tabs.push("motion");

  const wanted = picked && picked.id === id && picked.from === tab ? picked.tab : tab;
  const current = wanted && tabs.includes(wanted) ? wanted : tabs[0];
  const motion = block.motion ?? NO_MOTION;
  const view = settleView(motionView.id === id ? motionView.view : LIST, motion);
  const setView = (next: MotionView) => setMotionView({ id, view: next });

  const defaults = def.defaults as Props;
  const idPrefix = `pfn-${id}`;
  const onProp = (name: string, value: unknown) => store.dispatch({ type: "props", id, patch: { [name]: value }, at: Date.now() });
  const onProps = (patch: Props) => store.dispatch({ type: "props", id, patch, at: Date.now() });
  const onLook = (patch: Partial<BlockLook>) => store.dispatch({ type: "look", id, patch, at: Date.now() });
  const onMotion = (next: MotionTrigger[]) => store.dispatch({ type: "motion", id, motion: next, at: Date.now() });
  const preview = canvas ? (trigger: MotionTrigger) => canvas.preview(id, trigger) : null;
  const palette = theme.palette.map((color, index) => ({ token: `@${index + 1}`, color, label: PALETTE_NAMES[index] }));
  // İçerik sekmesi yoksa blok notu ilk sekmenin üstündedir: içeriğin nereden geldiği yine söylenir
  const note = def.note && current === tabs[0] ? def.note : undefined;

  let body: ReactNode;
  if (current === "content") {
    body = <FieldList fields={content} values={block.props} defaults={defaults} onChange={onProp} idPrefix={idPrefix} links={env.links} note={def.note} palette={palette} />;
  } else if (current === "design") {
    body = (
      <>
        {note ? (
          <div className="pfn-note-top">
            <Notice kind="info">{note}</Notice>
          </div>
        ) : null}
        {def.designPanel === "image" ? <ImageDesign def={def} props={{ ...defaults, ...block.props }} onProps={onProps} palette={palette} idPrefix={idPrefix} shell={shell} /> : null}
        <DesignGroups fields={design} values={block.props} defaults={defaults} onChange={onProp} idPrefix={idPrefix} links={env.links} palette={palette} />
        {root ? (
          design.length || def.designPanel ? null : (
            <div className="pfn-empty">
              <Empty icon="sliders" title={T.noSettings} text={T.noSettingsText} />
            </div>
          )
        ) : (
          <LookDesign look={block.look ?? {}} grid={isGridPlace(doc, BLOCKS, found.place)} palette={palette} onLook={onLook} idPrefix={idPrefix} />
        )}
      </>
    );
  } else if (view.kind === "add") {
    body = <MotionAdd motion={motion} onMotion={onMotion} onView={setView} />;
  } else if (view.kind === "edit") {
    const trigger = motion.find((item) => item.on === view.on);
    body = trigger ? <MotionEdit key={trigger.on} trigger={trigger} motion={motion} onMotion={onMotion} onView={setView} preview={preview} /> : null;
  } else {
    body = <MotionList motion={motion} onView={setView} preview={preview} />;
  }

  const back = current === "motion" && view.kind !== "list" ? { label: view.kind === "add" ? T.addTrigger : motionLabel(view.on, UI_LANG), onClick: () => setView(LIST) } : null;

  return (
    <FloatingPanel
      label={T.settings(def.label)}
      initial={at}
      height={500}
      onClose={onClose}
      closable={false}
      back={back}
      header={<Tabs label={T.settings(def.label)} value={current} onChange={(next) => setPicked({ id, from: tab, tab: next })} tabs={tabs.map((name) => ({ id: name, label: TAB_LABELS[name] }))} />}
    >
      <div className="pfn-body" key={`${id}:${current}`}>
        {body}
      </div>
    </FloatingPanel>
  );
}
