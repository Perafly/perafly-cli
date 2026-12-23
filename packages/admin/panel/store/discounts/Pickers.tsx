"use client";

/*
 * İndirimin kapsamı için ürün ve kategori seçicileri.
 *
 * `ProductPicker`: seçilen ürünler onay kutusudur (`name="productIds"`, işaretli): JavaScript'siz de gönderilir ve
 * işareti kaldırılan ürün kapsamdan çıkar. Ürün eklemek aramayla olur: arama kutusunun adı yoktur (forma gitmez), aramayı
 * sunucudaki işlem yapar (../../../actions/storeDiscounts.ts `searchDiscountProducts`, ürün listesi ucu: sunucuda arama,
 * sayfalı). Enter formu göndermez, aramayı başlatır. Ekleme JavaScript ister; JavaScript'siz bunu söyleyen satır görünür.
 *
 * `CategoryPicker`: kategoriler bütün liste olarak gelir (kategori ucu sayfalı değildir, ağaç en çok üç düzeydir); her biri
 * bir onay kutusudur, JavaScript'siz çalışır. JavaScript'le üstteki kutu listeyi ada göre daraltır (gizlenen satırın seçimi
 * yine gönderilir).
 *
 * İkisinde de seçim React durumundadır ve onay kutularının varsayılanı ondan çizilir: formun işlemden sonraki sıfırlanması
 * seçimi geri almaz.
 */
import { useId, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { searchDiscountProducts, type DiscountProductHit } from "../../../actions/storeDiscounts";
import { Button, Notice } from "../../../editor/shell/ui";
import { formatNumber, texts } from "../../../i18n";
import { useFormAnswer } from "../../components/ActionForm";
import { useSignalChange } from "../../components/changes";
import "./discounts.css";

const T = texts({
    tr: {
        chosenProducts: "Seçilen ürünler",
        chosenCategories: "Seçilen kategoriler",
        noneChosen: "Henüz ürün seçilmedi.",
        chosen: (count: number) => `${formatNumber(count)} seçili`,
        search: "Ürün ara",
        searchHint: "Ad, SKU, barkod ya da etiket. Boş bırakıp arayınca bütün ürünler listelenir.",
        go: "Ara",
        add: "Ekle",
        added: "Eklendi",
        more: "Daha fazla göster",
        results: (shown: number, total: number) => (total ? `${formatNumber(total)} üründen ${formatNumber(shown)} tanesi gösteriliyor` : "Bu aramaya uyan ürün yok."),
        searching: "Aranıyor…",
        noScript: "Ürün eklemek için tarayıcınızda JavaScript açık olmalı. Seçili ürünlerin işaretini kaldırarak onları çıkarabilirsiniz.",
        full: (max: number) => `En çok ${formatNumber(max)} ürün seçilebilir.`,
        filter: "Kategori ara",
        noCategories: "Mağazada henüz kategori yok.",
        noMatch: "Bu ada uyan kategori yok.",
        unreadable: "Bu rol kategorileri okuyamıyor; yalnız seçili olanlar görünür.",
        unknown: "Bulunamayan kayıt",
        products: (count: number) => `${formatNumber(count)} ürün`,
    },
    en: {
        chosenProducts: "Selected products",
        chosenCategories: "Selected categories",
        noneChosen: "No products selected yet.",
        chosen: (count: number) => `${formatNumber(count)} selected`,
        search: "Search products",
        searchHint: "Name, SKU, barcode or tag. Search with the box empty to list every product.",
        go: "Search",
        add: "Add",
        added: "Added",
        more: "Show more",
        results: (shown: number, total: number) => (total ? `Showing ${formatNumber(shown)} of ${formatNumber(total)} products` : "No products match this search."),
        searching: "Searching…",
        noScript: "Adding products needs JavaScript in your browser. You can remove selected products by clearing their boxes.",
        full: (max: number) => `You can select up to ${formatNumber(max)} products.`,
        filter: "Search categories",
        noCategories: "The store has no categories yet.",
        noMatch: "No categories match this name.",
        unreadable: "This role can't read categories; only the selected ones are shown.",
        unknown: "Item not found",
        products: (count: number) => (count === 1 ? "1 product" : `${formatNumber(count)} products`),
    },
});

/* ─── Ürünler ─── */

export interface PickedProduct {
    id: string;
    name: string;
    note?: string;
}

const PAGE = 20;

export function ProductPicker({ name, initial, max, currency, disabled }: { name: string; initial: readonly PickedProduct[]; max: number; currency: string; disabled?: boolean }) {
    const answer = useFormAnswer();
    const id = useId();
    const [picked, setPicked] = useState<PickedProduct[]>(() => [...initial]);
    const [query, setQuery] = useState("");
    const [hits, setHits] = useState<{ items: DiscountProductHit[]; total: number; q: string } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [pending, start] = useTransition();
    const root = useRef<HTMLDivElement>(null);
    const invalid = answer.field === name;
    const chosen = new Set(picked.map((item) => item.id));
    // Eklenen ürün yeni bir işaretli kutudur ve olay doğurmaz: formun değişiklik izlemesine söylenir
    useSignalChange(root, picked.map((item) => item.id).join(","));
    const full = picked.length >= max;

    const run = (q: string, offset: number) => {
        start(async () => {
            const result = await searchDiscountProducts(q, offset, currency);
            if ("error" in result) {
                setError(result.error);
                return;
            }
            setError(null);
            setHits((previous) => ({ q, total: result.total, items: offset && previous && previous.q === q ? [...previous.items, ...result.items] : result.items }));
        });
    };

    const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        run(query.trim(), 0);
    };

    const add = (item: DiscountProductHit) => {
        if (chosen.has(item.id) || full) return;
        setPicked((list) => [...list, { id: item.id, name: item.name, note: item.note }]);
    };

    return (
        <div ref={root} className={invalid ? "pfsd-picker is-invalid" : "pfsd-picker"}>
            <div className="pfsd-picker-head">
                <span className="pfc-label" id={`${id}-chosen`}>
                    {T.chosenProducts}
                </span>
                <span className="pfc-help" aria-live="polite">
                    {T.chosen(picked.length)}
                </span>
            </div>
            {picked.length ? (
                <ul className="pfsd-picked" aria-labelledby={`${id}-chosen`}>
                    {picked.map((item) => (
                        <li key={item.id}>
                            <label className="pfsd-check">
                                <input
                                    type="checkbox"
                                    name={name}
                                    value={item.id}
                                    defaultChecked
                                    disabled={disabled}
                                    aria-invalid={invalid || undefined}
                                    onChange={(event) => {
                                        if (!event.target.checked) setPicked((list) => list.filter((entry) => entry.id !== item.id));
                                    }}
                                />
                                <span className="pfsd-choice-text">
                                    <span className="pfsd-choice-label">{item.name}</span>
                                    {item.note ? <span className="pfc-help">{item.note}</span> : null}
                                </span>
                            </label>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="pfc-help">{T.noneChosen}</p>
            )}

            {disabled ? null : (
                <>
                    <noscript>
                        <p className="pfc-help">{T.noScript}</p>
                    </noscript>
                    <div className="pfsd-search">
                        <label className="pfc-field">
                            <span className="pfc-label">{T.search}</span>
                            <span className="pfsd-search-row">
                                <span className="pfs-field pfs-field-sm">
                                    <input
                                        type="search"
                                        className="pfs-input"
                                        value={query}
                                        maxLength={100}
                                        autoComplete="off"
                                        aria-describedby={`${id}-hint`}
                                        aria-controls={`${id}-results`}
                                        onChange={(event) => setQuery(event.target.value)}
                                        onKeyDown={onKey}
                                    />
                                </span>
                                <Button variant="outline" busy={pending} onClick={() => run(query.trim(), 0)}>
                                    {T.go}
                                </Button>
                            </span>
                            <span className="pfc-help" id={`${id}-hint`}>
                                {T.searchHint}
                            </span>
                        </label>
                        <p className="pfc-help" aria-live="polite">
                            {pending ? T.searching : hits ? T.results(hits.items.length, hits.total) : ""}
                        </p>
                        {error ? <Notice kind="error">{error}</Notice> : null}
                        {full ? <p className="pfc-help">{T.full(max)}</p> : null}
                        {hits?.items.length ? (
                            <ul className="pfsd-results" id={`${id}-results`} aria-label={T.search}>
                                {hits.items.map((item) => {
                                    const isIn = chosen.has(item.id);
                                    return (
                                        <li key={item.id} className="pfsd-result">
                                            <span className="pfsd-choice-text">
                                                <span className="pfsd-choice-label">{item.name}</span>
                                                {item.note ? <span className="pfc-help">{item.note}</span> : null}
                                            </span>
                                            <Button variant={isIn ? "ghost" : "outline"} size="sm" disabled={isIn || full} onClick={() => add(item)} aria-label={`${isIn ? T.added : T.add}: ${item.name}`}>
                                                {isIn ? T.added : T.add}
                                            </Button>
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : null}
                        {hits && hits.items.length < hits.total ? (
                            <Button variant="ghost" size="sm" busy={pending} onClick={() => run(hits.q, hits.items.length)}>
                                {T.more}
                            </Button>
                        ) : null}
                    </div>
                </>
            )}
        </div>
    );
}

/* ─── Kategoriler ─── */

export interface CategoryOption {
    id: string;
    name: string;
    /** 0 kök, 1 alt, 2 alt alt */
    depth: number;
    productCount: number;
}

const fold = (value: string): string => value.toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i");

export function CategoryPicker({ name, categories, initial, disabled }: { name: string; categories: readonly CategoryOption[] | null; initial: readonly string[]; disabled?: boolean }) {
    const answer = useFormAnswer();
    const id = useId();
    const [picked, setPicked] = useState<Set<string>>(() => new Set(initial));
    const [filter, setFilter] = useState("");
    const invalid = answer.field === name;
    const known = new Set((categories ?? []).map((category) => category.id));
    // Kapsamda olup listede olmayan (silinmiş ya da okunamayan) kategori de seçili kalır
    const rows: CategoryOption[] = [...(categories ?? []), ...initial.filter((value) => !known.has(value)).map((value) => ({ id: value, name: T.unknown, depth: 0, productCount: -1 }))];
    const wanted = fold(filter.trim());
    const shown = (row: CategoryOption) => !wanted || fold(row.name).includes(wanted);
    const visible = rows.filter(shown).length;

    const toggle = (value: string, on: boolean) =>
        setPicked((current) => {
            const next = new Set(current);
            if (on) next.add(value);
            else next.delete(value);
            return next;
        });

    return (
        <div className={invalid ? "pfsd-picker is-invalid" : "pfsd-picker"}>
            <div className="pfsd-picker-head">
                <span className="pfc-label" id={`${id}-label`}>
                    {T.chosenCategories}
                </span>
                <span className="pfc-help" aria-live="polite">
                    {T.chosen(picked.size)}
                </span>
            </div>
            {categories === null ? <p className="pfc-help">{T.unreadable}</p> : null}
            {categories !== null && !categories.length ? <p className="pfc-help">{T.noCategories}</p> : null}
            {rows.length > 8 && !disabled ? (
                <label className="pfc-field">
                    <span className="pfc-label">{T.filter}</span>
                    <span className="pfs-field pfs-field-sm">
                        <input
                            type="search"
                            className="pfs-input"
                            value={filter}
                            autoComplete="off"
                            onChange={(event) => setFilter(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === "Enter") event.preventDefault();
                            }}
                        />
                    </span>
                </label>
            ) : null}
            {rows.length ? (
                <ul className="pfsd-picked pfsd-tree" aria-labelledby={`${id}-label`}>
                    {rows.map((row) => (
                        <li key={row.id} hidden={!shown(row)} className={row.depth ? `pfsd-depth-${Math.min(row.depth, 2)}` : undefined}>
                            <label className="pfsd-check">
                                <input
                                    type="checkbox"
                                    name={name}
                                    value={row.id}
                                    defaultChecked={picked.has(row.id)}
                                    disabled={disabled}
                                    aria-invalid={invalid || undefined}
                                    onChange={(event) => toggle(row.id, event.target.checked)}
                                />
                                <span className="pfsd-choice-text">
                                    <span className="pfsd-choice-label">{row.name}</span>
                                    {row.productCount >= 0 ? <span className="pfc-help">{T.products(row.productCount)}</span> : null}
                                </span>
                            </label>
                        </li>
                    ))}
                </ul>
            ) : null}
            {rows.length && !visible ? <p className="pfc-help">{T.noMatch}</p> : null}
        </div>
    );
}
