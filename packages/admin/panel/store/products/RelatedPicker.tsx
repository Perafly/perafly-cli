"use client";

/*
 * İlgili ürünler (./ProductEditor.tsx "Satış araçları"): seçili ürünler işaretli kutulardır (`related`); kutuyu
 * kaldırmak ürünü listeden çıkarır. Arama sunucuda yapılır (../../../actions/storeProducts.ts `findProducts`: liste
 * ucunun araması); sonuçtan seçilen ürün listeye eklenir.
 *
 * JavaScript'siz: seçili ürünler kaldırılabilir; yeni ürün eklemek için arama JavaScript ister.
 */
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { findProducts } from "../../../actions/storeProducts";
import { Icon } from "../../../editor/icons";
import { formatNumber, texts } from "../../../i18n";
import { MAX_RELATED, P } from "./productForm";

const T = texts({
    tr: {
        search: "Ürün arayın",
        searchHelp: "Ad, SKU, etiket ya da kategoriyle arayın; sitenin teması ilgili ürünleri ürün sayfasında gösterebilir.",
        none: "İlgili ürün yok.",
        noResults: "Eşleşen ürün yok.",
        results: (n: number) => `${formatNumber(n)} sonuç`,
        add: (name: string) => `Ekle: ${name}`,
        full: `En çok ${MAX_RELATED} ilgili ürün seçilebilir.`,
        failed: "Arama yapılamadı.",
        noJs: "Ürün eklemek için arama JavaScript ister.",
    },
    en: {
        search: "Search products",
        searchHelp: "Search by name, SKU, tag or category; the site's theme can show related products on the product page.",
        none: "No related products.",
        noResults: "No matching products.",
        results: (n: number) => (n === 1 ? "1 result" : `${formatNumber(n)} results`),
        add: (name: string) => `Add ${name}`,
        full: `At most ${MAX_RELATED} related products can be chosen.`,
        failed: "The search couldn't be run.",
        noJs: "Adding products needs JavaScript for the search.",
    },
});

export interface RelatedItem {
    id: string;
    name: string;
    image: string | null;
}

export function RelatedPicker({ selected: initial, exclude, disabled }: { selected: RelatedItem[]; exclude: string; disabled?: boolean }) {
    const [items, setItems] = useState<{ item: RelatedItem; on: boolean }[]>(() => initial.map((item) => ({ item, on: true })));
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<RelatedItem[] | null>(null);
    const [error, setError] = useState(false);
    const [enhanced, setEnhanced] = useState(false);
    const [, startSearch] = useTransition();
    const searchId = useId();
    const timer = useRef<number | undefined>(undefined);
    useEffect(() => setEnhanced(true), []);

    const chosen = items.filter((entry) => entry.on).length;
    const search = (value: string) => {
        setQuery(value);
        window.clearTimeout(timer.current);
        if (!value.trim()) {
            setResults(null);
            return;
        }
        timer.current = window.setTimeout(() => {
            startSearch(async () => {
                try {
                    setResults(await findProducts(value, exclude));
                    setError(false);
                } catch {
                    setError(true);
                }
            });
        }, 250);
    };
    const add = (item: RelatedItem) =>
        setItems((list) => {
            const found = list.find((entry) => entry.item.id === item.id);
            if (found) return list.map((entry) => (entry.item.id === item.id ? { ...entry, on: true } : entry));
            return [...list, { item, on: true }];
        });
    const shownResults = (results ?? []).filter((item) => !items.some((entry) => entry.on && entry.item.id === item.id));

    return (
        <div className="pfp-stack">
            {items.length ? (
                <ul className="pfp-related">
                    {items.map(({ item, on }) => (
                        <li key={item.id}>
                            <label className="pfk-option">
                                <input
                                    type="checkbox"
                                    name={P.related}
                                    value={item.id}
                                    checked={on}
                                    disabled={disabled}
                                    onChange={(event) => setItems((list) => list.map((entry) => (entry.item.id === item.id ? { ...entry, on: event.target.checked } : entry)))}
                                />
                                <span className="pfp-related-name">{item.name}</span>
                            </label>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="pfp-hint">{T.none}</p>
            )}
            {disabled ? null : enhanced ? (
                <>
                    <div className="pfc-field">
                        <label className="pfc-label" htmlFor={searchId}>
                            {T.search}
                        </label>
                        <span className="pfs-field pfs-field-sm">
                            <Icon name="search" size={14} />
                            <input
                                id={searchId}
                                className="pfs-input"
                                type="search"
                                value={query}
                                autoComplete="off"
                                aria-describedby={`${searchId}-help`}
                                onChange={(event) => search(event.target.value)}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter") event.preventDefault();
                                }}
                            />
                        </span>
                        <span className="pfc-help" id={`${searchId}-help`}>
                            {T.searchHelp}
                        </span>
                    </div>
                    <p className="pfp-hint pfp-live" aria-live="polite">
                        {error ? T.failed : chosen >= MAX_RELATED ? T.full : results ? (shownResults.length ? T.results(shownResults.length) : T.noResults) : ""}
                    </p>
                    {shownResults.length && chosen < MAX_RELATED ? (
                        <ul className="pfp-results">
                            {shownResults.map((item) => (
                                <li key={item.id}>
                                    <button type="button" className="pfs-menu-item" onClick={() => add(item)} aria-label={T.add(item.name)}>
                                        <Icon name="plus" size={14} />
                                        <span className="pfs-menu-label">{item.name}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : null}
                </>
            ) : (
                <p className="pfp-hint">{T.noJs}</p>
            )}
        </div>
    );
}
