"use client";

/*
 * Kayıt düzenleyicisinin sol sütunu: kartların çapa listesi (../../docs/reference.md §8). Bağlantılar düz `#…`
 * bağlantılarıdır, JavaScript'siz de kartlara gider. Görünen kartın adı siyah ve altı çizilidir: kartlar tam ekran
 * sayfanın kendi içinde kayan orta alanındadır (`#admin-main`, ../shell/Sheet.tsx); hangisinin görünür olduğu o alanın
 * kaydırılmasından okunur.
 */
import { useSyncExternalStore } from "react";
import "../styles/record.css";

export interface Anchor {
    id: string;
    label: string;
}

const SCROLLER = "admin-main";

const subscribe = (onChange: () => void): (() => void) => {
    const scroller = document.getElementById(SCROLLER);
    scroller?.addEventListener("scroll", onChange, { passive: true });
    window.addEventListener("resize", onChange);
    return () => {
        scroller?.removeEventListener("scroll", onChange);
        window.removeEventListener("resize", onChange);
    };
};

/**
 * Görünen kart: başı alanın üst kısmını (ilk üçte biri, en çok 160 px) geçmiş son kart. Alan sonuna dek kaydırılmışsa
 * son kart: kısa son kartın başı o çizgiye hiç gelemeyebilir.
 */
const currentOf = (ids: readonly string[]): string => {
    const scroller = document.getElementById(SCROLLER);
    if (!scroller || !ids.length) return ids[0] ?? "";
    if (scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2) return ids[ids.length - 1];
    const line = scroller.getBoundingClientRect().top + Math.min(160, scroller.clientHeight / 3);
    let current = ids[0];
    for (const id of ids) {
        const card = document.getElementById(id);
        if (card && card.getBoundingClientRect().top <= line) current = id;
    }
    return current;
};

export function AnchorNav({ anchors, label }: { anchors: readonly Anchor[]; label: string }) {
    const ids = anchors.map((anchor) => anchor.id);
    const first = ids[0] ?? "";
    const current = useSyncExternalStore(
        subscribe,
        () => currentOf(ids),
        () => first
    );
    return (
        <nav className="pfc-anchors" aria-label={label}>
            <ol>
                {anchors.map((anchor) => (
                    <li key={anchor.id}>
                        <a className="pfc-anchor" href={`#${anchor.id}`} aria-current={anchor.id === current ? "location" : undefined}>
                            {anchor.label}
                        </a>
                    </li>
                ))}
            </ol>
        </nav>
    );
}
