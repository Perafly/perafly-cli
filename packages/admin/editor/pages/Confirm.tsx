"use client";

/*
 * Sayfalar ekranının onay penceresi: geri alınamayan bir işlemden (silme, varsayılana dönme) önce sorar. İşlem sürerken
 * düğme meşguldür; hata pencerede görünür ve pencere açık kalır. Başarıda pencereyi çağıran kapatır.
 */
import { useState, useTransition, type ReactNode } from "react";
import { Button, Modal, Notice } from "../shell/ui";
import { texts } from "../../i18n";

const T = texts({
  tr: { cancel: "Vazgeç" },
  en: { cancel: "Cancel" },
});

export function ConfirmModal({
  title,
  action,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  /** Onay düğmesinin adı: "Sil", "Varsayılana dön" */
  action: string;
  /** İşlemi yapar; hata metnini ya da başarıda `null` döner */
  onConfirm: () => Promise<string | null>;
  onClose: () => void;
  children: ReactNode;
}) {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const confirm = () =>
    start(async () => {
      setError(null);
      const failure = await onConfirm();
      if (failure !== null) setError(failure);
    });
  return (
    <Modal
      size="small"
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="light" onClick={onClose}>
            {T.cancel}
          </Button>
          <Button variant="danger" solid busy={busy} onClick={confirm}>
            {action}
          </Button>
        </>
      }
    >
      <p>{children}</p>
      {error ? (
        <div className="pfp-confirm-error">
          <Notice kind="error">{error}</Notice>
        </div>
      ) : null}
    </Modal>
  );
}
