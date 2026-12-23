"use client";

/*
 * Yan panelin (./EditorSheet.tsx `SideSheet`) kendisi: `aria-modal` pencere. JavaScript'le üç şey ekler:
 *
 * - Açılınca odak panele girer: içinde `autoFocus` alan odaklandıysa o kalır, yoksa panelin kendisi odaklanır (ekran
 *   okuyucu adını okur).
 * - Tab odağı panelin içinde tutar (../lib/focusTrap.ts): sondan Tab ilk öğeye, baştan Shift+Tab son öğeye döner.
 *   Arayüz takımının `document.body`'ye taşınan katmanı (`.pfs-layer`: onay penceresi, açılır kutu) kendi odağını yönetir:
 *   odak oradayken panel ne Tab'a ne odağa karışır.
 * - Kapanınca (panel adresle kapanır, bileşen sökülür) odak paneli açan öğeye döner; o öğe yeni sayfada yoksa paneli
 *   açan adrese giden bağlantıya.
 *
 * JavaScript'siz bugünkü gibidir: aynı `aside`, aynı içerik; tuzak ve odak dönüşü yoktur.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { trapTarget } from "../lib/focusTrap";

const FOCUSABLE = [
    "a[href]",
    "button:not([disabled])",
    'input:not([disabled]):not([type="hidden"])',
    "select:not([disabled])",
    "textarea:not([disabled])",
    "summary",
    '[contenteditable="true"]',
    '[tabindex]:not([tabindex="-1"])',
].join(",");

/** Panelin şu an odaklanabilir öğeleri, belge sırasıyla (gizli olanlar sayılmaz) */
const focusables = (root: HTMLElement): HTMLElement[] =>
    Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((element) => element.tabIndex >= 0 && element.getClientRects().length > 0 && !element.closest("[inert]"));

export function SheetDialog({ className, label, children }: { className: string; label: string; children: ReactNode }) {
    const ref = useRef<HTMLElement>(null);
    // Paneli açan öğe: çizim anında okunur, içindeki `autoFocus` alan odağı almadan önce (sunucuda ve ilk yüklemede yoktur)
    const [opened] = useState<Element | null>(() => (typeof document === "undefined" ? null : document.activeElement));
    useEffect(() => {
        const root = ref.current;
        if (!root) return;
        const opener = opened instanceof HTMLElement && opened !== document.body && !root.contains(opened) ? opened : null;
        const openedFrom = `${window.location.pathname}${window.location.search}`;
        if (!root.contains(document.activeElement)) root.focus({ preventScroll: true });

        const onKey = (event: KeyboardEvent) => {
            if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
            const active = document.activeElement;
            // Odak taşınan bir katmandaysa (onay penceresi, açılır kutu) Tab sırası o katmanındır; panel karışmaz
            if (active instanceof Element && !root.contains(active) && active.closest(".pfs-layer")) return;
            const items = focusables(root);
            const current = active instanceof HTMLElement ? items.indexOf(active) : -1;
            const target = trapTarget(current, items.length, event.shiftKey);
            if (target === null) return;
            event.preventDefault();
            (target === -1 ? root : items[target]).focus();
        };
        // Odak başka yoldan (ekran okuyucu, fare) panelin dışına çıkarsa içeri döner; taşınan katmanlar hariç
        const onFocusIn = (event: FocusEvent) => {
            const target = event.target;
            if (!(target instanceof Element) || root.contains(target) || target.closest(".pfs-layer")) return;
            if (!root.isConnected) return;
            root.focus({ preventScroll: true });
        };
        document.addEventListener("keydown", onKey);
        document.addEventListener("focusin", onFocusIn);
        return () => {
            document.removeEventListener("keydown", onKey);
            document.removeEventListener("focusin", onFocusIn);
            // Sayfa yeni adresle çizildikten sonra: açan öğe yerindeyse ona, yoksa paneli açan adrese giden bağlantıya
            window.setTimeout(() => {
                if (document.activeElement && document.activeElement !== document.body && !root.contains(document.activeElement)) return;
                const back =
                    opener?.isConnected === true
                        ? opener
                        : Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]")).find((link) => link.getAttribute("href") === openedFrom && link.getClientRects().length > 0);
                back?.focus({ preventScroll: true });
            }, 0);
        };
    }, [opened]);
    return (
        <aside ref={ref} className={className} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
            {children}
        </aside>
    );
}
