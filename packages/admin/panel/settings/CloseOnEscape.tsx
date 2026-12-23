"use client";

/*
 * Escape tam ekran sayfayı kapatır (başvuru panelde de öyledir): kapat düğmesinin klavyedeki karşılığı. Pencerenin
 * kendisini dinler; arayüz takımının penceresi ve açılır kutusu Escape'i kendileri işleyip yayılmasını durdurur, bu yüzden
 * açık bir katmanı kapatan Escape sayfayı kapatmaz. Ayrıca katman açıkken ve odak bir yazı alanındayken (yazılanı
 * kaybettirmemek için) hiçbir şey yapmaz. Hiçbir şey çizmez.
 *
 * `layer`: adresle açılan yan panelin (../components/EditorSheet.tsx `SideSheet`) kapatıcısı. Yan panel açıkken Escape
 * onundur: sayfanın kendi kapatıcısı (tam ekran düzenleyici, ayarlar) panel çizildiği sürece hiçbir şey yapmaz, yoksa tek
 * Escape iki yere birden giderdi. Escape'i işleyen kapatıcı olayı `preventDefault` ile işaretler: aynı olayı dinleyen
 * öteki kapatıcılar (dinleyici sırası ne olursa olsun) onu işlenmiş görür ve gitmez; yalnız en üstteki katman kapanır.
 */
import { useEffect, useEffectEvent } from "react";
import { useRouter } from "next/navigation";

/** Escape'in kendi anlamı olan alanlar: yazı alanları, seçim kutusu, düzenlenebilir metin */
const typing = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
    return target instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "reset", "file", "range", "color"].includes(target.type);
};

/** Adresle açılmış yan panel (SideSheet) */
const SIDE_SHEET = '.pfk-sheet[aria-modal="true"]';

export function CloseOnEscape({ href, layer = false }: { href: string; layer?: boolean }) {
    const router = useRouter();
    const close = useEffectEvent(() => router.push(href));
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            if (typing(event.target)) return;
            // Arayüz takımının taşınan katmanı (pencere, açılır kutu) açıkken Escape onundur
            if (document.querySelector('.pfs-layer [role="dialog"]')) return;
            // Yan panel açıkken Escape yalnız onu kapatır
            if (!layer && document.querySelector(SIDE_SHEET)) return;
            event.preventDefault();
            close();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [layer]);
    return null;
}
