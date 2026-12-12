"use client";

/*
 * Panelin kenar çubuğunun içi (yerleşimi ve dar ekrandaki çekmece ./Frame.tsx'tedir).
 *
 * Yukarıdan aşağı: sitenin kare işareti, arama ve bildirimler; iki grup gezinme (üstte Ana sayfa, Web sitesi ve sitenin
 * bölümleri; 22 px boşluktan sonra gelen kutuları ve Ölçüm); altta hesap, yardım ve Ayarlar. Etkin satır koyu ve altı
 * çizilidir; etkin bölüm açılır ve ögelerini gösterir, etkin öge altı çizili olur, bölümün adı koyu kalır. Hangi satırın
 * etkin olduğu adresten çıkar (./model.ts `currentOf`). Bekleyen kayıtlar satırın yanında küçük bir sayıdır; açılmış
 * bölümde sayılar ögelerin yanındadır.
 */
import { Link } from "../../editor/shell/Link";
import type { AdminImage } from "../../contract";
import { IconButton, IconLink } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import { Account, type AccountUser } from "./Account";
import { Help } from "./Help";
import type { Badge, Current, NavLeaf, NavRow, Waiting } from "./model";
import { Notifications } from "./Notifications";
import { SiteMark } from "./SiteMark";

const T = texts({
    tr: { home: (site: string) => `${site}: ana sayfa`, search: "Ara", close: "Menüyü kapat", nav: "Panel", settings: "Ayarlar" },
    en: { home: (site: string) => `${site}: home`, search: "Search", close: "Close menu", nav: "Panel", settings: "Settings" },
});

export interface SidebarProps {
    site: { name: string; mark?: AdminImage };
    rows: readonly NavRow[];
    current: Current;
    waiting: readonly Waiting[];
    user: AccountUser;
    onSearch: () => void;
    /** Bir bağlantıya tıklandı: dar ekranda çekmece kapanır */
    onNavigate: () => void;
    /** Dar ekranda çekmeceyi kapatan düğme; geniş ekranda gizlidir */
    onClose: () => void;
}

function Count({ badge }: { badge: Badge }) {
    return (
        <span className="pfa-count">
            <span aria-hidden="true">{badge.text}</span>
            <span className="pfa-sr">, {badge.label}</span>
        </span>
    );
}

function Leaf({ leaf, current, onNavigate }: { leaf: NavLeaf; current: boolean; onNavigate: () => void }) {
    return (
        <li>
            <Link href={leaf.href} className={current ? "pfa-sub is-current" : "pfa-sub"} aria-current={current ? "page" : undefined} onClick={onNavigate}>
                <span className="pfa-nav-text">{leaf.label}</span>
                {leaf.badge ? <Count badge={leaf.badge} /> : null}
            </Link>
        </li>
    );
}

function Row({ row, current, onNavigate }: { row: NavRow; current: Current; onNavigate: () => void }) {
    const active = current.row === row.key;
    const open = active && row.items.length > 0;
    // Bölümün kendi sayfasında (alt öge seçili değilken) satırın kendisi geçerli sayfadır
    const page = active && current.item === null;
    return (
        <li>
            <Link
                href={row.href}
                className={page ? "pfa-link is-current is-page" : active ? "pfa-link is-current" : "pfa-link"}
                aria-current={page ? "page" : active ? "true" : undefined}
                onClick={onNavigate}
            >
                <span className="pfa-nav-text">{row.label}</span>
                {row.badge && !open ? <Count badge={row.badge} /> : null}
            </Link>
            {open ? (
                <ul className="pfa-subs">
                    {row.items.map((leaf) => (
                        <Leaf key={leaf.key} leaf={leaf} current={current.item === leaf.key} onNavigate={onNavigate} />
                    ))}
                </ul>
            ) : null}
        </li>
    );
}

export function Sidebar({ site, rows, current, waiting, user, onSearch, onNavigate, onClose }: SidebarProps) {
    const groups = [rows.filter((row) => row.group === "site"), rows.filter((row) => row.group === "audience")].filter((group) => group.length > 0);
    return (
        <>
            <div className="pfa-side-top">
                <Link href="/admin" className="pfa-mark" aria-label={T.home(site.name)} onClick={onNavigate}>
                    <SiteMark name={site.name} mark={site.mark} size={22} />
                </Link>
                <div className="pfa-side-tools">
                    <IconButton icon="search" label={T.search} keys={["/"]} aria-haspopup="dialog" onClick={onSearch} />
                    <Notifications waiting={waiting} onNavigate={onNavigate} />
                    <IconButton icon="close" label={T.close} tip={false} className="pfa-side-close" onClick={onClose} />
                </div>
            </div>
            <nav className="pfa-nav" aria-label={T.nav}>
                {groups.map((group) => (
                    <ul key={group[0].group} className="pfa-group">
                        {group.map((row) => (
                            <Row key={row.key} row={row} current={current} onNavigate={onNavigate} />
                        ))}
                    </ul>
                ))}
            </nav>
            <div className="pfa-side-foot">
                <Account user={user} onNavigate={onNavigate} />
                <div className="pfa-foot-tools">
                    <Help />
                    <IconLink href="/admin/settings" icon="gear" label={T.settings} tip="top" onClick={onNavigate} />
                </div>
            </div>
        </>
    );
}
