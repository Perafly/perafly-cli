"use client";

/*
 * The phone menu. It is a <details>, so it opens and closes without JavaScript. With JavaScript it also closes when
 * the visitor follows one of its links or searches (the layout stays mounted from page to page, so an open <details>
 * would stay open over the new page), on Escape and on a tap outside it.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";

export function MobileMenu({ label, children }: { label: string; children: ReactNode }) {
    const ref = useRef<HTMLDetailsElement>(null);
    const pathname = usePathname();

    // Back and forward change the page without a click in the menu
    useEffect(() => {
        if (ref.current) ref.current.open = false;
    }, [pathname]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            const menu = ref.current;
            if (event.key !== "Escape" || !menu?.open) return;
            menu.open = false;
            menu.querySelector("summary")?.focus();
        };
        const onPointer = (event: PointerEvent) => {
            const menu = ref.current;
            if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
        };
        document.addEventListener("keydown", onKey);
        document.addEventListener("pointerdown", onPointer);
        return () => {
            document.removeEventListener("keydown", onKey);
            document.removeEventListener("pointerdown", onPointer);
        };
    }, []);

    const close = () => {
        if (ref.current) ref.current.open = false;
    };

    return (
        <details
            className="menu"
            ref={ref}
            onClick={(event) => {
                if (event.target instanceof Element && event.target.closest("a")) close();
            }}
            onSubmit={close}
        >
            <summary className="menu-button">
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                    <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
                <span className="visually-hidden">{label}</span>
            </summary>
            {children}
        </details>
    );
}
