"use client";

/*
 * Görsel yükleme: görsel alanı (./ImageControl.tsx) ve bölümün arka planı (../shell/SectionBackground.tsx) aynı yolu
 * kullanır. Yol components/admin/ImageInput.tsx'inkidir: büyük fotoğraf tarayıcıda küçültülür (`shrink`), dosya
 * panelin `uploadImage` eylemiyle projenin depolamasına gider, dönen adres (`/_files/…`) yeni değer olur. Türü ve
 * boyutu bağlayıcı olarak sunucu denetler; buradaki denetim kişiye erken haber vermek içindir.
 */
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { uploadImage } from "../../actions/actions";
import { shrink } from "../../panel/components/ImageInput";
import { ACCEPTED_IMAGES, MAX_UPLOAD_BYTES } from "../../panel/lib/upload";

export type UploadPhase = "idle" | "shrinking" | "uploading";

const megabytes = (bytes: number): string => (bytes / (1024 * 1024)).toLocaleString("tr-TR", { maximumFractionDigits: 1 });

/**
 * Dosya seçicisi ve yükleme. `subject`: şu an gösterilen görselin adresi; hata o görsele bağlanır, başka bir görsele
 * geçilince eski hata kalmaz. `onUploaded` yükleme bitince en son verilen hâliyle çağrılır (yükleme sürerken
 * alternatif metin yazılmış olabilir). Dönen `input` gizli dosya girdisidir: çağıran yere koyar, `open` onu açar.
 */
export function useImageUpload(subject: string, onUploaded: (src: string) => void) {
  const [phase, setPhase] = useState<UploadPhase>("idle");
  const [error, setError] = useState<{ text: string; subject: string } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const latest = useRef({ subject, onUploaded });
  useEffect(() => {
    latest.current = { subject, onUploaded };
  });

  const fail = (text: string) => setError({ text, subject: latest.current.subject });

  const onPick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Aynı dosya yeniden seçilebilsin
    event.target.value = "";
    if (!file) return;
    if (file.type && !ACCEPTED_IMAGES.includes(file.type)) {
      fail("Bu dosya yüklenemez. JPEG, PNG, WebP, AVIF ya da GIF seçin.");
      return;
    }
    setError(null);
    setPhase("shrinking");
    try {
      const body = await shrink(file);
      if (body.size > MAX_UPLOAD_BYTES) {
        fail(`Görsel en çok ${megabytes(MAX_UPLOAD_BYTES)} MB olabilir; bu dosya ${megabytes(body.size)} MB.`);
        return;
      }
      setPhase("uploading");
      const form = new FormData();
      form.set("file", body, file.name);
      const answer = await uploadImage(form);
      if (answer.src) latest.current.onUploaded(answer.src);
      else fail(answer.error ?? "Görsel yüklenemedi. Yeniden deneyin.");
    } catch {
      fail("Görsel yüklenemedi. Bağlantınızı denetleyip yeniden deneyin.");
    } finally {
      setPhase("idle");
    }
  };

  return {
    phase,
    busy: phase !== "idle",
    /** Gösterilen görselin son yükleme hatası */
    error: error && error.subject === subject ? error.text : null,
    clearError: () => setError(null),
    open: () => picker.current?.click(),
    input: <input ref={picker} type="file" accept={ACCEPTED_IMAGES.join(",")} onChange={onPick} hidden tabIndex={-1} aria-hidden="true" />,
  };
}

/** Yüklemenin evresi, ekran okuyucu ve düğme için */
export const phaseText = (phase: UploadPhase): string => (phase === "shrinking" ? "Görsel hazırlanıyor" : phase === "uploading" ? "Görsel yükleniyor" : "");
