"use client";

/*
 * Panelin arama penceresi: kenar çubuğundaki büyüteçle ya da "/" tuşuyla (bir alana yazarken değil) açılır. Sonuçlar
 * gidilecek yerlerdir: panelin ekranları, rolün görebildiği bölümler ve koleksiyonlar, Ayarlar ve sayfaları, sitenin
 * sayfaları (düzenleyicide açılır). Eşleşme büyük-küçük harfe ve Türkçe harflere bakmaz ("sayfa" "SAYFA"yı, "ayar"
 * "Ayarlar"ı bulur: ./model.ts `fold`).
 *
 * Klavye: yazarken odak girdide kalır; ↑ ↓ sonuçta gezinir (`aria-activedescendant`), Enter açar, Escape kapatır (takımın
 * penceresi). Pencere takımındır (`Modal`); 500 px genişliği ve üstten sabit yeri ./shell.css verir: sonuçlar
 * değiştikçe kutu yerinden oynamaz.
 */
import { useRouter } from "next/navigation";
import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { queryOf } from "../../editor/pages/SitePreview";
import { Icon } from "../../editor/icons";
import { Kbd, Modal } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import { matchTargets, type PageRef, type Target } from "./model";

const T = texts({
    tr: {
        page: (path: string) => `Sayfa · ${path}`,
        title: "Ara",
        input: "Panelde ara",
        placeholder: "Ekran, bölüm, ayar ya da sayfa arayın",
        results: "Sonuçlar",
        none: "Bu aramayla eşleşen bir şey yok.",
        hint: "tuşu aramayı her yerden açar (bir alana yazarken değil).",
        count: (count: number) => `${count} sonuç`,
    },
    en: {
        page: (path: string) => `Page · ${path}`,
        title: "Search",
        input: "Search the panel",
        placeholder: "Search screens, sections, settings or pages",
        results: "Results",
        none: "Nothing matches this search.",
        hint: "opens search from anywhere (not while typing in a field).",
        count: (count: number) => (count === 1 ? "1 result" : `${count} results`),
    },
});

export function SearchDialog({ targets, pages, onClose }: { targets: readonly Target[]; pages: readonly PageRef[]; onClose: () => void }) {
    const router = useRouter();
    const base = useId();
    const [query, setQuery] = useState("");
    const [active, setActive] = useState(0);
    const all = useMemo<Target[]>(
        () => [
            ...targets,
            ...pages.map((page): Target => {
                const key = queryOf(page);
                return { key: `page:${key}`, label: page.name, where: T.page(page.path), href: `/admin/pages/edit?${key}`, icon: "page" };
            }),
        ],
        [targets, pages]
    );
    const results = matchTargets(all, query);
    const asked = query.trim() !== "";
    const selected = results.length ? Math.min(active, results.length - 1) : -1;
    const optionId = (index: number) => `${base}-o${index}`;
    const listId = `${base}-list`;

    const open = (target: Target) => {
        onClose();
        router.push(target.href);
    };

    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Enter") {
            event.preventDefault();
            if (selected !== -1) open(results[selected]);
            return;
        }
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        if (results.length === 0) return;
        const next = event.key === "ArrowDown" ? (selected + 1) % results.length : (selected - 1 + results.length) % results.length;
        setActive(next);
        document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" });
    };

    return (
        <Modal title={T.title} hideTitle size="small" onClose={onClose}>
            <div className="pfa-search">
                <div className="pfs-field pfa-search-field">
                    <Icon name="search" size={20} />
                    <input
                        className="pfs-input"
                        type="text"
                        role="combobox"
                        aria-label={T.input}
                        aria-autocomplete="list"
                        aria-expanded={results.length > 0}
                        aria-controls={results.length ? listId : undefined}
                        aria-activedescendant={selected !== -1 ? optionId(selected) : undefined}
                        placeholder={T.placeholder}
                        autoComplete="off"
                        spellCheck={false}
                        // Pencere arama için açıldı: odak doğrudan girdiye
                        autoFocus
                        value={query}
                        onChange={(event) => {
                            setQuery(event.target.value);
                            setActive(0);
                        }}
                        onKeyDown={onKeyDown}
                    />
                </div>
                {asked && results.length > 0 ? (
                    <ul id={listId} role="listbox" aria-label={T.results} className="pfa-results">
                        {results.map((target, index) => (
                            <li
                                key={target.key}
                                id={optionId(index)}
                                role="option"
                                aria-selected={index === selected}
                                className={index === selected ? "pfa-result is-active" : "pfa-result"}
                                // Fareyle seçmek odağı girdiden almaz
                                onPointerDown={(event) => event.preventDefault()}
                                onPointerMove={() => {
                                    if (index !== selected) setActive(index);
                                }}
                                onClick={() => open(target)}
                            >
                                <Icon name={target.icon} size={18} />
                                <span className="pfa-result-label">{target.label}</span>
                                <span className="pfa-result-where">{target.where}</span>
                            </li>
                        ))}
                    </ul>
                ) : null}
                {asked && results.length === 0 ? <p className="pfa-results-none">{T.none}</p> : null}
                <p className="pfa-search-hint">
                    <Kbd>/</Kbd>
                    <span>{T.hint}</span>
                </p>
                <p className="pfa-sr" role="status">
                    {asked ? T.count(results.length) : ""}
                </p>
            </div>
        </Modal>
    );
}
