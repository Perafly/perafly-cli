"use client";

/*
 * Escape tam ekran sayfayı kapatır (başvuru panelde de öyledir): kapat düğmesinin klavyedeki karşılığı. Pencerenin
 * kendisini dinler; arayüz takımının penceresi ve açılır kutusu Escape'i kendileri işleyip yayılmasını durdurur, bu yüzden
 * açık bir katmanı kapatan Escape sayfayı kapatmaz. Ayrıca katman açıkken ve odak bir yazı alanındayken (yazılanı
 * kaybettirmemek için) hiçbir şey yapmaz. Hiçbir şey çizmez.
 */
import { useEffect, useEffectEvent } from "react";
import { useRouter } from "next/navigation";

/** Escape'in kendi anlamı olan alanlar: yazı alanları, seçim kutusu, düzenlenebilir metin */
const typing = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
    return target instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "reset", "file", "range", "color"].includes(target.type);
};

export function CloseOnEscape({ href }: { href: string }) {
    const router = useRouter();
    const close = useEffectEvent(() => router.push(href));
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            if (typing(event.target)) return;
            // Arayüz takımının taşınan katmanı (pencere, açılır kutu) açıkken Escape onundur
            if (document.querySelector('.pfs-layer [role="dialog"]')) return;
            close();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);
    return null;
}
