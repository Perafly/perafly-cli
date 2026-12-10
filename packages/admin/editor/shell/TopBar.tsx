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

/** Sayfanın durumu, üst çubuğun ikinci satırında */
const STATUS: Record<PageStatus, string> = {
  published: "Yayında",
  draft: "Taslak",
  changed: "Yayında, değişiklik var",
  builtin: "Koddaki hâli",
};

const DEVICES = [
  { value: "desktop", label: "Masaüstü görünümü", icon: "desktop" },
  { value: "mobile", label: "Telefon görünümü", icon: "mobile" },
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
  const name = footer ? "Site alt bilgisi" : (open.builtin ?? (title.trim() || "Adsız sayfa"));
  const status = footer ? `Bütün sayfalarda${dirty ? " · Kaydedilmemiş değişiklik" : ""}` : `Sayfa · ${STATUS[open.status]}${dirty ? " · Kaydedilmemiş değişiklik" : ""}`;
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
          Kaydet
        </Button>
        {publishable ? (
          <Button variant="outline" busy={busy === "publish"} disabled={(!dirty && open.status === "published") || busy === "save"} onClick={() => void onSave(true)}>
            Yayınla
          </Button>
        ) : null}
        <Button variant="ghost" ref={exitButton} aria-haspopup="dialog" aria-expanded={asking} onClick={exit}>
          Çık
        </Button>
        <div className="pfh-history">
          <IconButton icon="undo" label="Geri al" keys={["⌘", "Z"]} disabled={!undoable} onClick={() => store.dispatch({ type: "undo" })} />
          <IconButton icon="redo" label="Yinele" keys={["⇧", "⌘", "Z"]} disabled={!redoable} onClick={() => store.dispatch({ type: "redo" })} />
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
            Sayfaya dön
          </Button>
        ) : null}
        <Segmented iconOnly label="Görünüm" value={device} options={DEVICES} onChange={(next) => store.dispatch({ type: "device", device: next })} />
        {env.styles ? <IconButton icon="brush" label="Site stilleri" active={styles} onClick={() => store.dispatch({ type: "panel", panel: styles ? null : { kind: "styles" } })} /> : null}
        {/* Önizleme sunucudaki hâli gösterir: kaydedilmemiş değişiklik orada yoktur */}
        <IconButton icon="play" label={dirty ? "Önizle (son kaydedilen hâli)" : "Önizle"} onClick={onPreview} />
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
