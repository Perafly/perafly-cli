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
import { SAVED_LIMITS } from "../../core/saved";
import { find } from "../../core/tree";
import type { Shell } from "../env";
import { useStore } from "../useStore";
import { Button, Modal, Notice, Row, TextBox } from "./ui";
import "./picker.css";

export interface SaveSectionModalProps {
  shell: Shell;
  /** Kaydedilecek bölümün kimliği */
  id: string;
  onClose: () => void;
}

const OFFLINE = "Sunucuya ulaşılamadı. Bağlantınızı denetleyip yeniden deneyin.";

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
  const fallback = (block ? BLOCKS.get(block.type)?.label : undefined) ?? "Kaydedilen bölüm";
  const [label, setLabel] = useState(fallback);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Kaydedilemiyorsa nedeni */
  const reason = !shell.env.styles
    ? "Kaydedilen bölümler sitenin ayarlarında durur; rolünüz ayarları değiştirmeye izin vermiyor."
    : !block
      ? "Bu bölüm artık sayfada yok."
      : BLOCKS.get(block.type)?.part
        ? "Sitenin alt bilgisi kaydedilemez; yalnız bölümler kaydedilir."
        : count >= SAVED_LIMITS.items
          ? `En çok ${SAVED_LIMITS.items} bölüm kaydedilebilir. Yer açmak için “Bölüm ekle” penceresinde Kaydedilenler’den birini silin.`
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
      title="Bölümü kaydet"
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <Button variant="light" disabled={busy} onClick={onClose}>
            Vazgeç
          </Button>
          <Button busy={busy} disabled={reason !== null} onClick={() => void submit()}>
            Kaydet
          </Button>
        </>
      }
    >
      <div ref={selectName} className="pft-save">
        <Row label="Ad" stack htmlFor={field} hint="Her sayfanın “Bölüm ekle” penceresinde, Kaydedilenler altında bu adla çıkar. Bölümün şimdiki hâli kaydedilir; sonraki değişiklikler kayda geçmez.">
          <TextBox id={field} value={label} onChange={setLabel} label="Ad" placeholder={fallback} maxLength={SAVED_LIMITS.label} autoFocus native disabled={reason !== null} onEnter={() => void submit()} />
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
