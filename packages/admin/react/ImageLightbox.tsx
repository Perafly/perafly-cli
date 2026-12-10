"use client";

/*
 * Görselin büyütme penceresi (sitenin görsel bloğu, `lightbox` açık): sitede görsele tıklanınca görsel tam ekranda
 * açılır. Düzenleyicinin tuvali bunu hiç çizmez.
 *
 * Tetikleyici görselin kendi adresine giden bir bağlantıdır: betik çalışmazsa tıklama görseli tarayıcıda açar;
 * Ctrl/⌘ ya da orta tuşla tıklama da öyle. Betikle tıklama bir `<dialog>`'u kalıp pencere olarak açar: sayfanın
 * geri kalanı etkisizleşir, odak kapatma düğmesine geçer. Escape, kapatma düğmesi ya da görselin dışına tıklamak
 * kapatır; odak tetikleyiciye döner. Pencerenin içeriğini (`view`) sunucu çizer ve pencere açılana dek belgeye
 * girmez: büyük görsel tıklanmadan indirilmez. Açıkken sayfa kaymaz: tekerlek ve dokunma kaydırması pencerede durur,
 * sitenin yumuşak kaydırması (Lenis) `data-lenis-prevent` ile dışarıda kalır. Görünüşü ./image.css'tedir: sitenin
 * sınıflarına (Tailwind) dayanmaz.
 */
import { useRef, useState, type MouseEvent, type ReactNode } from "react";

const stop = (event: Event) => event.preventDefault();

export function ImageLightbox({ href, alt, className, view, children }: { href: string; alt: string; className?: string; view: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLAnchorElement>(null);

  const onTrigger = (event: MouseEvent<HTMLAnchorElement>) => {
    // Yeni sekmede ya da pencerede açmak tarayıcının işidir
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setOpen(true);
  };

  /** Pencere belgeye girince kalıp olarak açılır; çıkınca dinleyiciler kalkar */
  const attach = (node: HTMLDialogElement | null) => {
    if (!node) return;
    node.addEventListener("wheel", stop, { passive: false });
    node.addEventListener("touchmove", stop, { passive: false });
    if (!node.open) {
      node.showModal();
      node.querySelector<HTMLButtonElement>(".pf-img-close")?.focus();
    }
    return () => {
      node.removeEventListener("wheel", stop);
      node.removeEventListener("touchmove", stop);
    };
  };

  const onClose = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  return (
    <>
      <a ref={trigger} href={href} className={className} aria-haspopup="dialog" aria-label={alt ? `Görseli büyüt: ${alt}` : "Görseli büyüt"} onClick={onTrigger}>
        {children}
      </a>
      {open ? (
        <dialog
          ref={attach}
          className="pf-img-dialog"
          aria-label={alt || "Büyütülmüş görsel"}
          data-lenis-prevent=""
          onClose={onClose}
          onClick={(event) => {
            // Görselin dışı (boşluk ve arka örtü) pencerenin kendisidir
            if (event.target === event.currentTarget) event.currentTarget.close();
          }}
        >
          <div className="pf-img-dialog-stage">{view}</div>
          <button
            type="button"
            className="pf-img-close"
            aria-label="Kapat"
            onClick={(event) => event.currentTarget.closest("dialog")?.close()}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 6 18 18M18 6 6 18" />
            </svg>
          </button>
        </dialog>
      ) : null}
    </>
  );
}
