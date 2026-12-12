"use client";

/*
 * Kayıt listesinin etkileşimli parçası: arama, filtre ve sıralama çubuğu, satırlar ve boş durum
 * (../../docs/reference.md §6). Sayfa (../../next/panel/collection.tsx) kayıtları sunucuda okur ve buraya düz veri
 * olarak verir: hücrelerin metni, bağlantılar, süzgeç ve sıra adresleri.
 *
 * Arama yalnız ekrandaki satırları süzer, sunucuya gitmez: API dizinsiz alanda arayamaz. Süzgeç ve sıra ise adresin
 * parçasıdır (`?durum=Yeni`, `?sort=-createdAt`): açılır kutudaki her seçenek bir bağlantıdır, sayfa sunucuda yeniden
 * okunur. Satırın tamamı tıklanır; klavye odağı ilk hücredeki bağlantıdadır.
 */
import { Link } from "../../editor/shell/Link";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import type { RecordStatus } from "@perafly/site";
import { Icon } from "../../editor/icons";
import { Button, LinkButton, Popover } from "../../editor/shell/ui";
import { lower, texts } from "../../i18n";
import { ImageThumb } from "../components/ImageInput";
import { STATUS_LABEL, Status } from "../components/Status";
import "../styles/list.css";

const T = texts({
    tr: {
        search: "Bu listede ara",
        filter: "Filtre",
        filterOn: (count: number) => `Filtre, ${count} süzgeç açık`,
        sort: "Sırala",
        sortedBy: (label: string) => `Sırala: ${label}`,
        noMatch: "Aramaya uyan kayıt yok.",
        status: "Durum",
        matching: (count: number) => `${count} kayıt eşleşiyor`,
        none: "Aramaya uyan kayıt yok",
    },
    en: {
        search: "Search this list",
        filter: "Filter",
        filterOn: (count: number) => `Filter, ${count} applied`,
        sort: "Sort",
        sortedBy: (label: string) => `Sort: ${label}`,
        noMatch: "No records match your search.",
        status: "Status",
        matching: (count: number) => (count === 1 ? "1 record matches" : `${count} records match`),
        none: "No records match your search",
    },
});

/** Açılır kutudaki bir seçenek: süzgeç ya da sıra */
export interface ListLink {
    label: string;
    href: string;
    active: boolean;
}

/** Filtre kutusundaki bir alan ("Tür") ve seçenekleri */
export interface FilterGroup {
    name: string;
    label: string;
    options: ListLink[];
}

export interface ListRow {
    id: string;
    href: string;
    /** Sütunların metni, sütun sırasıyla; ilki satırın bağlantısıdır */
    cells: string[];
    /** Küçük görselin adresi; kayıtta görsel yoksa `null` */
    image: string | null;
    status?: RecordStatus;
    date: { iso: string; label: string };
}

interface Props {
    /** Sütun başlıkları */
    columns: string[];
    /** Satırlar küçük görselle başlar */
    image: boolean;
    /** Koleksiyonun taslağı var: durum sütunu */
    status: boolean;
    /** Tarih sütununun başlığı ("Oluşturuldu", "Değişti") */
    dateLabel: string;
    rows: ListRow[];
    filters: FilterGroup[];
    /** Açık süzgeç sayısı (sekmeler hariç) */
    filterCount: number;
    sorts: ListLink[];
    /** Liste boşken: başlık, metin ve isteğe bağlı "yeni kayıt" düğmesi */
    empty: { title: string; text?: string; action?: { href: string; label: string } };
}

/** Aranan sözcükler, arayüzün dilinin küçük harf kuralıyla (Türkçede "I" → "ı") */
const words = (text: string): string[] => lower(text).split(/\s+/).filter(Boolean);

/** Satırın aranan metni: hücreler, durum ve tarih */
const haystack = (row: ListRow): string => lower([...row.cells, row.status ? STATUS_LABEL[row.status] : "", row.date.label].join(" "));

/** Açılır kutudaki bağlantılar arasında ok tuşlarıyla gezinme (Tab da çalışır) */
const moveFocus = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Home" && event.key !== "End") return;
    const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>("a.pfs-menu-item"));
    if (!links.length) return;
    event.preventDefault();
    const current = links.findIndex((link) => link === document.activeElement);
    const next =
        event.key === "Home" ? 0 : event.key === "End" ? links.length - 1 : event.key === "ArrowDown" ? (current + 1) % links.length : (current - 1 + links.length) % links.length;
    links[next].focus();
};

function Choice({ option, onPick }: { option: ListLink; onPick: () => void }) {
    return (
        <li>
            <Link href={option.href} className="pfs-menu-item" aria-current={option.active ? "true" : undefined} onClick={onPick}>
                <span className="pfc-pop-check">{option.active ? <Icon name="check" size={16} /> : null}</span>
                <span className="pfs-menu-label">{option.label}</span>
            </Link>
        </li>
    );
}

export function ListView({ columns, image, status, dateLabel, rows, filters, filterCount, sorts, empty }: Props) {
    const base = useId();
    const [query, setQuery] = useState("");
    const [open, setOpen] = useState<"filter" | "sort" | null>(null);
    const filterButton = useRef<HTMLButtonElement>(null);
    const sortButton = useRef<HTMLButtonElement>(null);
    const close = () => setOpen(null);

    const wanted = words(query);
    const visible = wanted.length ? rows.filter((row) => wanted.every((word) => haystack(row).includes(word))) : rows;
    const sorted = sorts.find((option) => option.active);

    return (
        <div className="pfc-view">
            <div className="pfc-toolbar">
                <label className="pfc-search">
                    <Icon name="search" size={18} />
                    <span className="pfs-vh">{T.search}</span>
                    <input type="search" className="pfc-search-input" placeholder={T.search} autoComplete="off" spellCheck={false} value={query} onChange={(event) => setQuery(event.target.value)} />
                </label>
                <div className="pfc-tools">
                    {filters.length ? (
                        <>
                            <Button
                                ref={filterButton}
                                variant="ghost"
                                size="lg"
                                icon="sliders"
                                aria-haspopup="dialog"
                                aria-expanded={open === "filter"}
                                aria-label={filterCount ? T.filterOn(filterCount) : T.filter}
                                onClick={() => setOpen(open === "filter" ? null : "filter")}
                            >
                                {T.filter}
                                {filterCount ? (
                                    <>
                                        {" "}
                                        <span className="pfc-count">{filterCount}</span>
                                    </>
                                ) : null}
                            </Button>
                            <span className="pfc-tools-sep" aria-hidden="true" />
                        </>
                    ) : null}
                    <Button
                        ref={sortButton}
                        variant="ghost"
                        size="lg"
                        icon="sort"
                        aria-haspopup="dialog"
                        aria-expanded={open === "sort"}
                        aria-label={sorted && sorted !== sorts[0] ? T.sortedBy(sorted.label) : T.sort}
                        onClick={() => setOpen(open === "sort" ? null : "sort")}
                    >
                        {T.sort}
                    </Button>
                </div>
            </div>

            <Popover open={open === "filter"} onClose={close} anchor={filterButton} align="end" label={T.filter} width={260}>
                <div className="pfc-pop" onKeyDown={moveFocus}>
                    {filters.map((group) => (
                        <div key={group.name} role="group" aria-labelledby={`${base}-${group.name}`}>
                            <p className="pfc-pop-title" id={`${base}-${group.name}`}>
                                {group.label}
                            </p>
                            <ul>
                                {group.options.map((option) => (
                                    <Choice key={option.label} option={option} onPick={close} />
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            </Popover>

            <Popover open={open === "sort"} onClose={close} anchor={sortButton} align="end" label={T.sort} width={220}>
                <div className="pfc-pop" onKeyDown={moveFocus}>
                    <ul>
                        {sorts.map((option) => (
                            <Choice key={option.label} option={option} onPick={close} />
                        ))}
                    </ul>
                </div>
            </Popover>

            {rows.length === 0 ? (
                <div className="pfc-empty">
                    <p className="pfc-empty-title">{empty.title}</p>
                    {empty.text ? <p className="pfc-empty-text">{empty.text}</p> : null}
                    {empty.action ? (
                        <div className="pfc-empty-action">
                            <LinkButton href={empty.action.href} variant="light" upper>
                                {empty.action.label}
                            </LinkButton>
                        </div>
                    ) : null}
                </div>
            ) : visible.length === 0 ? (
                <p className="pfc-no-match">{T.noMatch}</p>
            ) : (
                <div className="pfc-table-wrap">
                    <table className="pfc-table">
                        <thead>
                            <tr>
                                {columns.map((column, index) => (
                                    <th key={index} scope="col" className={index > 0 ? "pfc-col-extra" : undefined}>
                                        {column}
                                    </th>
                                ))}
                                {status ? <th scope="col">{T.status}</th> : null}
                                <th scope="col" className="pfc-col-date">
                                    {dateLabel}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {visible.map((row) => (
                                <tr key={row.id}>
                                    <td>
                                        <div className="pfc-cell-main">
                                            {image ? <ImageThumb src={row.image} /> : null}
                                            <Link className="pfc-row-link" href={row.href}>
                                                {row.cells[0]}
                                            </Link>
                                        </div>
                                    </td>
                                    {row.cells.slice(1).map((cell, index) => (
                                        <td key={index} className="pfc-col-extra">
                                            {cell}
                                        </td>
                                    ))}
                                    {status ? (
                                        <td>
                                            <Status status={row.status} />
                                        </td>
                                    ) : null}
                                    <td className="pfc-cell-date pfc-col-date">
                                        <time dateTime={row.date.iso}>{row.date.label}</time>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <p className="pfs-vh" aria-live="polite">
                {wanted.length && rows.length ? (visible.length ? T.matching(visible.length) : T.none) : ""}
            </p>
        </div>
    );
}
