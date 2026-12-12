"use client";

/*
 * Panelin çerçevesinin tarayıcıdaki yarısı: solda kenar çubuğu (./Sidebar.tsx), sağda kendi içinde kayan ana alan,
 * arama penceresi (./SearchDialog.tsx) ve "/" kısayolu. Veriyi sunucu toplar (../../next/panel/layout.tsx); burada
 * yalnız adres (hangi satır etkin) ve açılıp kapanan şeyler tutulur.
 *
 * Dar ekranda (900 px ve altı) kenar çubuğu soldan açılan bir çekmecedir: üstteki 56 px'lik çubuğun menü düğmesiyle
 * açılır; Escape, dışarı tıklamak, kapatma düğmesi ve bir yere gitmek kapatır. Açılınca odak çekmeceye girer, kapanınca
 * menü düğmesine döner; açıkken arkadaki sayfa etkisizdir (`inert`).
 *
 * Ana alanın kenar boşluğunu çerçeve verir (33 px; dar ekranda 20). Kenar boşluğu istemeyen sayfa (Web sitesi) içeriğini
 * `pfa-bleed` sınıflı bir ögeyle sarar (./shell.css).
 */
import { Link } from "../../editor/shell/Link";
import { usePathname } from "next/navigation";
import { useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { ResolvedItem, ResolvedSection } from "../../core/admin";
import type { AdminImage } from "../../contract";
import { IconButton } from "../../editor/shell/ui";
import { UI_LANG, texts } from "../../i18n";
import type { AccountUser } from "./Account";
import { currentOf, navRows, searchTargets, type Access, type PageRef, type Waiting } from "./model";
import { SearchDialog } from "./SearchDialog";
import { Sidebar } from "./Sidebar";
import { SiteMark } from "./SiteMark";
import "./shell.css";

const T = texts({
    tr: { menu: "Menüyü aç", sidebar: "Kenar çubuğu" },
    en: { menu: "Open menu", sidebar: "Sidebar" },
});

export interface FrameProps {
    site: { name: string; mark?: AdminImage };
    sections: ResolvedSection[];
    settings: ResolvedItem[];
    waiting: Waiting[];
    access: Access;
    pages: PageRef[];
    user: AccountUser;
    children: ReactNode;
}

const NARROW = "(max-width: 900px)";

const subscribeNarrow = (notify: () => void) => {
    const query = window.matchMedia(NARROW);
    query.addEventListener("change", notify);
    return () => query.removeEventListener("change", notify);
};

/** Pencere çekmece genişliğinde mi; sunucuda ve ilk çizimde hayır */
const useNarrow = (): boolean =>
    useSyncExternalStore(
        subscribeNarrow,
        () => window.matchMedia(NARROW).matches,
        () => false
    );

/** Odak bir yazı alanında mı: orada "/" yazının kendisidir */
const typing = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable) return true;
    if (target instanceof HTMLInputElement) return !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image"].includes(target.type);
    return target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
};

export function Frame({ site, sections, settings, waiting, access, pages, user, children }: FrameProps) {
    const path = usePathname();
    const sideId = useId();
    const side = useRef<HTMLElement>(null);
    const menu = useRef<HTMLButtonElement>(null);
    const narrow = useNarrow();
    const [open, setOpen] = useState(false);
    const [searching, setSearching] = useState(false);

    // Başka bir adrese geçilince çekmece kapanır (aramadan, geri düğmesinden): önceki adres çizimde karşılaştırılır
    const [seen, setSeen] = useState(path);
    if (seen !== path) {
        setSeen(path);
        setOpen(false);
    }

    const drawer = open && narrow;
    const close = () => setOpen(false);

    // Çekmece açılınca odak ona girer; kapanınca (odak içindeyse ya da kaybolduysa) menü düğmesine döner
    useEffect(() => {
        if (!drawer) return;
        const panel = side.current;
        const button = menu.current;
        panel?.focus({ preventScroll: true });
        return () => {
            const active = document.activeElement;
            if (!active || active === document.body || panel?.contains(active)) button?.focus({ preventScroll: true });
        };
    }, [drawer]);

    // "/" aramayı açar: bir alana yazarken, değiştirici tuşla ya da başka bir pencere açıkken değil
    const onSlash = useEffectEvent((event: KeyboardEvent) => {
        if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented || searching) return;
        if (typing(event.target) || document.querySelector('[aria-modal="true"]')) return;
        event.preventDefault();
        setSearching(true);
    });
    useEffect(() => {
        const listener = (event: KeyboardEvent) => onSlash(event);
        document.addEventListener("keydown", listener);
        return () => document.removeEventListener("keydown", listener);
    }, []);

    const rows = navRows(sections, waiting, access, UI_LANG);
    const current = currentOf(path, sections, access);

    return (
        <div className={drawer ? "pfa-frame is-drawer" : "pfa-frame"}>
            <header className="pfa-bar" inert={drawer}>
                <Link href="/admin" className="pfa-bar-home">
                    <SiteMark name={site.name} mark={site.mark} size={24} />
                    <span>{site.name}</span>
                </Link>
                <IconButton ref={menu} icon="menu" label={T.menu} tip={false} aria-expanded={drawer} aria-controls={sideId} onClick={() => setOpen(true)} />
            </header>
            {drawer ? <div className="pfa-scrim" aria-hidden="true" onClick={close} /> : null}
            <aside
                ref={side}
                id={sideId}
                className={open ? "pfa-side is-open" : "pfa-side"}
                aria-label={T.sidebar}
                tabIndex={-1}
                onKeyDown={(event) => {
                    if (event.key === "Escape" && drawer) {
                        event.stopPropagation();
                        close();
                    }
                }}
            >
                <Sidebar site={site} rows={rows} current={current} waiting={waiting} user={user} onSearch={() => setSearching(true)} onNavigate={close} onClose={close} />
            </aside>
            <main id="admin-main" tabIndex={-1} className="pfa-main" inert={drawer}>
                {children}
            </main>
            {searching ? <SearchDialog targets={searchTargets(sections, settings, access, UI_LANG)} pages={pages} onClose={() => setSearching(false)} /> : null}
        </div>
    );
}
