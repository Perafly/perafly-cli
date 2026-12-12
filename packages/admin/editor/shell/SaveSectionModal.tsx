"use client";

/*
 * "Bölümü kaydet" penceresi: bölümün kartındaki kalp düğmesi açar (`ui.panel = { kind: "save-section", id }`).
 * Bölüm bir adla "Kaydedilenler"in başına yazılır (app/admin/siteActions.ts `saveSection`) ve her sayfanın "Bölüm ekle"
 * penceresinde görünür. Kaydedilen, bölümün o anki hâlinin bir kopyasıdır: bölüm sonra değişse de kopya değişmez.
 *
 * Kayıt sayfanın "Kaydet"ini beklemez, sunucuda hemen yazılır. Liste sitenin ayarlarında durur: ayarları
 * değiştiremeyen rol (`env.styles`) kaydedemez; pencere açılır ama nedenini söyler. Kayıt sürerken pencere kapanmaz.
 */
import { useId, useState, type ReactNode } from "react";
import { saveSection, type SectionsAnswer } from "../../actions/siteActions";
import { BLOCKS } from "@site/blocks";
import { SAVED_FALLBACK, SAVED_LIMITS } from "../../core/saved";
import { find } from "../../core/tree";
import type { Shell } from "../env";
import { useStore } from "../useStore";
import { Button, Modal, Notice, Row, TextBox } from "./ui";
import "./picker.css";
import { UI_LANG } from "../lang";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    offline: "Sunucuya ulaşılamadı. Bağlantınızı denetleyip yeniden deneyin.",
    noRole: "Kaydedilen bölümler sitenin ayarlarında durur; rolünüz ayarları değiştirmeye izin vermiyor.",
    gone: "Bu bölüm artık sayfada yok.",
    footer: "Sitenin alt bilgisi kaydedilemez; yalnız bölümler kaydedilir.",
    full: (max: number) => `En çok ${max} bölüm kaydedilebilir. Yer açmak için “Bölüm ekle” penceresinde Kaydedilenler’den birini silin.`,
    title: "Bölümü kaydet",
    cancel: "Vazgeç",
    save: "Kaydet",
    name: "Ad",
    nameHint: "Her sayfanın “Bölüm ekle” penceresinde, Kaydedilenler altında bu adla çıkar. Bölümün şimdiki hâli kaydedilir; sonraki değişiklikler kayda geçmez.",
  },
  en: {
    offline: "Couldn't reach the server. Check your connection and try again.",
    noRole: "Saved sections are kept in the site settings, and your role doesn't allow changing them.",
    gone: "This section is no longer on the page.",
    footer: "The site footer can't be saved; only sections can.",
    full: (max: number) => `You can save at most ${max} sections. To make room, delete one under Saved in the “Add section” window.`,
    title: "Save section",
    cancel: "Cancel",
    save: "Save",
    name: "Name",
    nameHint: "It appears under this name in Saved, in the “Add section” window of every page. The section is saved as it is now; later changes don't carry over.",
  },
});

export interface SaveSectionModalProps {
  shell: Shell;
  /** Kaydedilecek bölümün kimliği */
  id: string;
  onClose: () => void;
}

const OFFLINE = T.offline;

/** Açılınca ad seçili gelir: yazmaya başlamak öneriyi siler (girdi `autoFocus` ile odağı zaten almıştır) */
const selectName = (node: HTMLDivElement | null) => {
  node?.querySelector("input")?.select();
};

export function SaveSectionModal({ shell, id, onClose }: SaveSectionModalProps): ReactNode {
  const { store } = shell.bridge;
  const block = useStore(store, (state) => find(state.doc, id)?.block ?? null);
  const count = useStore(store, (state) => state.library.length);
  const field = useId();
  /** Ad boş bırakılırsa bununla kaydedilir: bölüm türünün adı */
  const fallback = (block ? BLOCKS.get(block.type)?.label : undefined) ?? SAVED_FALLBACK[UI_LANG];
  const [label, setLabel] = useState(fallback);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Kaydedilemiyorsa nedeni */
  const reason = !shell.env.styles
    ? T.noRole
    : !block
      ? T.gone
      : BLOCKS.get(block.type)?.part
        ? T.footer
        : count >= SAVED_LIMITS.items
          ? T.full(SAVED_LIMITS.items)
          : null;

  const submit = async () => {
    if (busy || reason !== null || !block) return;
    setBusy(true);
    setError(null);
    const answer = await saveSection({ label: label.trim() || fallback, block }).catch((): SectionsAnswer => ({ ok: false, error: OFFLINE }));
    setBusy(false);
    if (!answer.ok) {
      setError(answer.error);
      return;
    }
    store.dispatch({ type: "library", items: answer.items });
    onClose();
  };

  return (
    <Modal
      size="small"
      title={T.title}
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <Button variant="light" disabled={busy} onClick={onClose}>
            {T.cancel}
          </Button>
          <Button busy={busy} disabled={reason !== null} onClick={() => void submit()}>
            {T.save}
          </Button>
        </>
      }
    >
      <div ref={selectName} className="pft-save">
        <Row label={T.name} stack htmlFor={field} hint={T.nameHint}>
          <TextBox id={field} value={label} onChange={setLabel} label={T.name} placeholder={fallback} maxLength={SAVED_LIMITS.label} autoFocus native disabled={reason !== null} onEnter={() => void submit()} />
        </Row>
        {reason ? <Notice kind="info">{reason}</Notice> : null}
        {error ? (
          <Notice kind="error" onClose={() => setError(null)}>
            {error}
          </Notice>
        ) : null}
      </div>
    </Modal>
  );
}
