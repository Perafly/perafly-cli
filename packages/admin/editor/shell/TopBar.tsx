"use client";

/*
 * Düzenleyicinin üst çubuğu. Solda Kaydet, (taslaklı koleksiyonda) Yayınla, Çık, geri al ve yinele; ortada sayfanın adı
 * ve durumu; sağda cihaz görünümü, Site Stilleri ve önizleme.
 *
 * Kaydetmeyi, çıkmayı ve önizlemeyi kabuk yürütür (../Editor.tsx): çubuk yalnız düğmeleri çizer ve depodan okur.
 * "Çık"a kaydedilmemiş değişiklik varken basılınca önce sorulur (./ExitPopover.tsx).
 */
import { useRef, useState } from "react";
import { canRedo, canUndo, isDirty, type Device } from "../../core/state";
import type { PageStatus } from "../../pages/types";
import type { OpenPage, Shell } from "../env";
import { useStore } from "../useStore";
import { ExitPopover } from "./ExitPopover";
import { Button, IconButton, Segmented } from "./ui";
import "./shell.css";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    published: "Yayında",
    draft: "Taslak",
    changed: "Yayında, değişiklik var",
    builtin: "Koddaki hâli",
    desktop: "Masaüstü görünümü",
    mobile: "Telefon görünümü",
    footer: "Site alt bilgisi",
    untitled: "Adsız sayfa",
    allPages: "Bütün sayfalarda",
    page: (status: string) => `Sayfa · ${status}`,
    unsaved: " · Kaydedilmemiş değişiklik",
    save: "Kaydet",
    publish: "Yayınla",
    exit: "Çık",
    undo: "Geri al",
    redo: "Yinele",
    backToPage: "Sayfaya dön",
    view: "Görünüm",
    styles: "Site stilleri",
    previewSaved: "Önizle (son kaydedilen hâli)",
    preview: "Önizle",
  },
  en: {
    published: "Published",
    draft: "Draft",
    changed: "Published, has changes",
    builtin: "From code",
    desktop: "Desktop view",
    mobile: "Phone view",
    footer: "Site footer",
    untitled: "Untitled page",
    allPages: "On every page",
    page: (status: string) => `Page · ${status}`,
    unsaved: " · Unsaved changes",
    save: "Save",
    publish: "Publish",
    exit: "Exit",
    undo: "Undo",
    redo: "Redo",
    backToPage: "Back to page",
    view: "View",
    styles: "Site styles",
    previewSaved: "Preview (last saved version)",
    preview: "Preview",
  },
});

/** Sayfanın durumu, üst çubuğun ikinci satırında */
const STATUS: Record<PageStatus, string> = {
  published: T.published,
  draft: T.draft,
  changed: T.changed,
  builtin: T.builtin,
};

const DEVICES = [
  { value: "desktop", label: T.desktop, icon: "desktop" },
  { value: "mobile", label: T.mobile, icon: "mobile" },
] as const satisfies readonly { value: Device; label: string; icon: "desktop" | "mobile" }[];

export interface TopBarProps {
  shell: Shell;
  open: OpenPage;
  /** Süren kayıt ve onu başlatan düğme */
  busy: "save" | "publish" | null;
  /** Kaydeder (`publish`: yayına da alır); bitince her şey kaydedildiyse `true` */
  onSave: (publish: boolean) => Promise<boolean>;
  /** Sayfalar ekranına döner; kaydedilmemiş değişikliğe bakmaz */
  onExit: () => void;
  /** Sayfayı sitede, yeni sekmede açar */
  onPreview: () => void;
}

export function TopBar({ shell, open, busy, onSave, onExit, onPreview }: TopBarProps) {
  const { store } = shell.bridge;
  const { env } = shell;
  const dirty = useStore(store, isDirty);
  const undoable = useStore(store, canUndo);
  const redoable = useStore(store, canRedo);
  const title = useStore(store, (state) => state.page.title);
  const footer = useStore(store, (state) => state.part === "footer");
  const device = useStore(store, (state) => state.ui.device);
  const styles = useStore(store, (state) => state.ui.panel?.kind === "styles");
  const exitButton = useRef<HTMLButtonElement>(null);
  const [asking, setAsking] = useState(false);

  // Alt bilgi düzenlenirken başlık onu söyler: değişiklik bütün sayfalara uygulanır
  const name = footer ? T.footer : (open.builtin ?? (title.trim() || T.untitled));
  const status = `${footer ? T.allPages : T.page(STATUS[open.status])}${dirty ? T.unsaved : ""}`;
  const publishable = env.drafts && env.rights.publish;

  const exit = () => {
    if (isDirty(store.getState())) setAsking(true);
    else onExit();
  };

  const saveAndExit = async () => {
    if (await onSave(false)) onExit();
    else setAsking(false);
  };

  return (
    <header className="pfh-top">
      <div className="pfh-top-start">
        <Button busy={busy === "save"} disabled={!dirty || busy === "publish"} onClick={() => void onSave(false)}>
          {T.save}
        </Button>
        {publishable ? (
          <Button variant="outline" busy={busy === "publish"} disabled={(!dirty && open.status === "published") || busy === "save"} onClick={() => void onSave(true)}>
            {T.publish}
          </Button>
        ) : null}
        <Button variant="ghost" ref={exitButton} aria-haspopup="dialog" aria-expanded={asking} onClick={exit}>
          {T.exit}
        </Button>
        <div className="pfh-history">
          <IconButton icon="undo" label={T.undo} keys={["⌘", "Z"]} disabled={!undoable} onClick={() => store.dispatch({ type: "undo" })} />
          <IconButton icon="redo" label={T.redo} keys={["⇧", "⌘", "Z"]} disabled={!redoable} onClick={() => store.dispatch({ type: "redo" })} />
        </div>
      </div>

      <div className="pfh-doc">
        <div className="pfh-doc-name" title={name}>
          {name}
        </div>
        <div className="pfh-doc-status">{status}</div>
      </div>

      <div className="pfh-top-end">
        {footer ? (
          <Button variant="outline" onClick={() => store.dispatch({ type: "part", part: "page" })}>
            {T.backToPage}
          </Button>
        ) : null}
        <Segmented iconOnly label={T.view} value={device} options={DEVICES} onChange={(next) => store.dispatch({ type: "device", device: next })} />
        {env.styles ? <IconButton icon="brush" label={T.styles} active={styles} onClick={() => store.dispatch({ type: "panel", panel: styles ? null : { kind: "styles" } })} /> : null}
        {/* Önizleme sunucudaki hâli gösterir: kaydedilmemiş değişiklik orada yoktur */}
        <IconButton icon="play" label={dirty ? T.previewSaved : T.preview} onClick={onPreview} />
      </div>

      <ExitPopover
        open={asking}
        anchor={exitButton}
        saving={busy !== null}
        onSave={() => void saveAndExit()}
        onExit={() => {
          setAsking(false);
          onExit();
        }}
        onClose={() => setAsking(false)}
      />
    </header>
  );
}
