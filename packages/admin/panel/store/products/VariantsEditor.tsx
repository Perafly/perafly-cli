"use client";

/*
 * Ürün düzenleyicisinin seçenekleri ve varyant tablosu (./ProductEditor.tsx). Seçenekler (en çok üç: ad ve virgülle
 * ayrılmış değerler) değiştikçe tablo yeniden kurulur (./variants.ts `matrixRows`): aynı birleşimin satırı yazılanlarıyla
 * kalır, yeni birleşim boş satırdır, artık olmayan düşer. Satırın girdileri `var.<sıra>.<parça>`dır; sunucu aynı hesabı
 * yapar (../../../actions/storeProducts.ts `saveProduct`).
 *
 * JavaScript'siz: bütün seçenek satırları (üçü de) görünür; seçenekleri yazıp kaydetmek tabloyu sunucuda kurar (yeni
 * birleşimler ürünün fiyatıyla başlar), sonra satırlar düzenlenir. Stok yalnız yeni satırda (kimliksiz: yeni üründe
 * her satır, var olan üründe yeni birleşim) burada yazılır ve başlangıç stoğudur; var olan varyantın stoku stok
 * panelinde değişir (`?stock=<varyant>`). Seçeneksiz ürün seçenekli olunca ilk satır o tek varyantın kimliğini alır
 * (./variants.ts `matrixRows`; sunucu da aynısını yapar): stoku onda kalır.
 *
 * Seçenek varken kapsayıcı `data-variants="on"` taşır: seçeneksiz ürünün fiyat ve kod alanları CSS ile gizlenir
 * (./products.css).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../editor/icons";
import { Link } from "../../../editor/shell/Link";
import { cx } from "../../../editor/shell/ui";
import { UI_LOCALE, formatNumber, texts } from "../../../i18n";
import { useFormAnswer } from "../../components/ActionForm";
import { useSignalChange } from "../../components/changes";
import { IMAGES_EVENT } from "./imagesEvent";
import { PRODUCT_LIMITS } from "./productForm";
import {
    MAX_OPTIONS,
    MAX_VARIANTS,
    VARIANT_COUNT,
    combinationCount,
    combinations,
    matrixRows,
    optionInput,
    optionValuesFrom,
    rowsFrom,
    variantInput,
    type ProductOption,
    type VariantPart,
    type VariantRow,
} from "./variants";

const T = texts({
    tr: {
        options: "Seçenekler",
        optionsHelp: "Renk, beden gibi en çok üç seçenek. Değerleri virgülle ayırın; her birleşim bir varyanttır.",
        optionName: (n: number) => `${n}. seçeneğin adı`,
        optionValues: (n: number) => `${n}. seçeneğin değerleri`,
        namePlaceholder: "Renk",
        valuesPlaceholder: "Kırmızı, Mavi, Yeşil",
        addOption: "Seçenek ekle",
        removeOption: (name: string) => `Seçeneği kaldır: ${name}`,
        variants: "Varyantlar",
        count: (n: number) => `${formatNumber(n)} varyant`,
        tooMany: `En çok ${MAX_VARIANTS} varyant olabilir; seçeneklerin değerlerini azaltın.`,
        variant: "Varyant",
        price: "Fiyat",
        sale: "İndirimli fiyat",
        sku: "SKU",
        gtin: "Barkod",
        mpn: "Üretici kodu",
        weight: "Ağırlık (g)",
        image: "Görsel",
        stock: "Stok",
        noImage: "Görsel yok",
        imageN: (n: number) => `${n}. görsel`,
        unlimited: "Sınırsız",
        editStock: "Düzenle",
        editStockOf: (label: string) => `Stoku düzenle: ${label}`,
        cell: (label: string, column: string) => `${label}: ${column}`,
        stockHint: "Yeni varyantın stoku burada yazılır; boş bırakılan stok sınırsızdır.",
    },
    en: {
        options: "Options",
        optionsHelp: "Up to three options such as colour or size. Separate the values with commas; each combination is a variant.",
        optionName: (n: number) => `Option ${n} name`,
        optionValues: (n: number) => `Option ${n} values`,
        namePlaceholder: "Colour",
        valuesPlaceholder: "Red, Blue, Green",
        addOption: "Add option",
        removeOption: (name: string) => `Remove option: ${name}`,
        variants: "Variants",
        count: (n: number) => (n === 1 ? "1 variant" : `${formatNumber(n)} variants`),
        tooMany: `There can be at most ${MAX_VARIANTS} variants; use fewer option values.`,
        variant: "Variant",
        price: "Price",
        sale: "Sale price",
        sku: "SKU",
        gtin: "Barcode",
        mpn: "MPN",
        weight: "Weight (g)",
        image: "Image",
        stock: "Stock",
        noImage: "No image",
        imageN: (n: number) => `Image ${n}`,
        unlimited: "Unlimited",
        editStock: "Edit",
        editStockOf: (label: string) => `Edit stock: ${label}`,
        cell: (label: string, column: string) => `${label}: ${column}`,
        stockHint: "A new variant's stock is entered here; stock left empty is unlimited.",
    },
});

interface OptionDraft {
    name: string;
    values: string;
}

export interface VariantsEditorProps {
    currency: string;
    /** Yeni ürün: stok burada yazılır */
    create: boolean;
    options: ProductOption[];
    rows: VariantRow[];
    /** Ürünün görsellerinin adresleri (görsel düzenleyicisi değiştikçe olayla yenilenir) */
    images: string[];
    /** Var olan ürünün sayfası (stok panelinin adresi için); yeni üründe ve yazamayan rolde yok */
    productHref?: string;
    /** Seçeneksiz ürünün tek varyantı: seçenek eklenince ilk satır onun kimliğini ve stokunu taşır */
    single?: { id: string; stock: number | null };
    /** Ürünü yazamayan rol: seçenekler ve varyantlar yalnız okunur (formun öteki alanları gibi) */
    disabled?: boolean;
}

const symbolOf = (currency: string): string => {
    try {
        return new Intl.NumberFormat(UI_LOCALE, { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(1).find((part) => part.type === "currency")?.value ?? currency;
    } catch {
        return currency;
    }
};

const draftsOf = (options: readonly ProductOption[]): OptionDraft[] => options.map((option) => ({ name: option.name, values: option.values.join(", ") }));

/** Hatadan sonra yazılanlar: işlemin geri verdiği değerlerden */
const fromAnswer = (values: Record<string, string> | undefined): { drafts: OptionDraft[]; rows: VariantRow[] } | null => {
    if (!values || !(VARIANT_COUNT in values || optionInput(0, "name") in values)) return null;
    const get = (name: string) => values[name] ?? "";
    const drafts: OptionDraft[] = [];
    for (let index = 0; index < MAX_OPTIONS; index += 1) {
        const name = get(optionInput(index, "name"));
        const text = get(optionInput(index, "values"));
        if (name || text) drafts.push({ name, values: text });
    }
    return { drafts, rows: rowsFrom(get) };
};

const parsed = (drafts: readonly OptionDraft[]): ProductOption[] =>
    drafts.map((draft) => ({ name: draft.name.trim().replace(/\s+/g, " "), values: optionValuesFrom(draft.values) })).filter((option) => option.name && option.values.length);

export function VariantsEditor({ currency, create, options, rows: initialRows, images: initialImages, productHref, single, disabled = false }: VariantsEditorProps) {
    const answer = useFormAnswer();
    const [initial] = useState(() => fromAnswer(answer.values) ?? { drafts: draftsOf(options), rows: initialRows });
    const [drafts, setDrafts] = useState<OptionDraft[]>(initial.drafts);
    const [edits, setEdits] = useState<Map<string, VariantRow>>(() => new Map(initial.rows.map((row) => [row.key, row])));
    const [images, setImages] = useState<string[]>(initialImages);
    const [enhanced, setEnhanced] = useState(false);
    const signal = useRef<HTMLInputElement>(null);

    useEffect(() => setEnhanced(true), []);
    useEffect(() => {
        const onImages = (event: Event) => {
            const detail = (event as CustomEvent<string[]>).detail;
            if (Array.isArray(detail)) setImages(detail);
        };
        window.addEventListener(IMAGES_EVENT, onImages);
        return () => window.removeEventListener(IMAGES_EVENT, onImages);
    }, []);

    const current = useMemo(() => parsed(drafts), [drafts]);
    const total = combinationCount(current);
    const tooMany = total > MAX_VARIANTS;
    const singleId = single?.id;
    const rows = useMemo(() => (tooMany ? [] : matrixRows(current, [...edits.values()], { id: singleId })), [current, edits, tooMany, singleId]);
    const labels = useMemo(() => new Map(combinations(current).map((combination) => [combination.key, combination.label])), [current]);
    // Satırlar programla değişir (seçenek yazıldıkça): formun değişiklik izlemesine söylenir
    useSignalChange(signal, rows.map((row) => row.key).join("|"));

    const shownDrafts = enhanced || disabled ? drafts : [...drafts, ...Array.from({ length: Math.max(0, MAX_OPTIONS - drafts.length) }, () => ({ name: "", values: "" }))];
    const setDraft = (index: number, part: keyof OptionDraft, value: string) =>
        setDrafts((list) => {
            const next = [...list];
            while (next.length <= index) next.push({ name: "", values: "" });
            next[index] = { ...next[index], [part]: value };
            return next;
        });
    const removeDraft = (index: number) => setDrafts((list) => list.filter((_, position) => position !== index));
    const setCell = (key: string, part: VariantPart, value: string) =>
        setEdits((map) => {
            const next = new Map(map);
            const row = rows.find((item) => item.key === key) ?? map.get(key);
            if (row) next.set(key, { ...row, [part]: value });
            return next;
        });

    const invalid = (name: string) => answer.field === name;
    const symbol = symbolOf(currency);
    const cellInput = (row: VariantRow, index: number, part: VariantPart, column: string, extra: { mode?: "decimal" | "numeric"; className?: string; maxLength?: number } = {}) => (
        <span className={cx("pfs-field", "pfs-field-sm", invalid(variantInput(index, part)) && "is-invalid")}>
            <input
                className="pfs-input"
                name={variantInput(index, part)}
                value={row[part]}
                onChange={(event) => setCell(row.key, part, event.target.value)}
                inputMode={extra.mode}
                maxLength={extra.maxLength}
                autoComplete="off"
                disabled={disabled}
                aria-label={T.cell(labels.get(row.key) ?? "", column)}
                aria-invalid={invalid(variantInput(index, part)) || undefined}
            />
        </span>
    );

    // Yazamayan role seçeneksiz üründe gösterilecek bir şey yoktur: boş bir "Seçenekler" başlığı eklenecekmiş gibi durur
    if (disabled && !drafts.length) return null;
    return (
        <div className="pfp-options" data-variants={rows.length ? "on" : "off"}>
            <div className="pfp-stack">
                <h3 className="pfc-label">{T.options}</h3>
                <p className="pfc-help" id="pfp-options-help">
                    {T.optionsHelp}
                </p>
                {shownDrafts.map((draft, index) => (
                    <div className="pfp-option" key={index}>
                        <label className="pfc-field">
                            <span className="pfc-label">{T.optionName(index + 1)}</span>
                            <span className={cx("pfs-field", "pfs-field-sm", invalid(optionInput(index, "name")) && "is-invalid")}>
                                <input
                                    className="pfs-input"
                                    name={optionInput(index, "name")}
                                    value={draft.name}
                                    placeholder={T.namePlaceholder}
                                    maxLength={40}
                                    autoComplete="off"
                                    disabled={disabled}
                                    onChange={(event) => setDraft(index, "name", event.target.value)}
                                    aria-invalid={invalid(optionInput(index, "name")) || undefined}
                                />
                            </span>
                        </label>
                        <label className="pfc-field">
                            <span className="pfc-label">{T.optionValues(index + 1)}</span>
                            <span className={cx("pfs-field", "pfs-field-sm", invalid(optionInput(index, "values")) && "is-invalid")}>
                                <input
                                    className="pfs-input"
                                    name={optionInput(index, "values")}
                                    value={draft.values}
                                    placeholder={T.valuesPlaceholder}
                                    autoComplete="off"
                                    disabled={disabled}
                                    onChange={(event) => setDraft(index, "values", event.target.value)}
                                    aria-describedby="pfp-options-help"
                                    aria-invalid={invalid(optionInput(index, "values")) || undefined}
                                />
                            </span>
                        </label>
                        {enhanced && !disabled ? (
                            <button type="button" className="pfs-ibtn" onClick={() => removeDraft(index)} aria-label={T.removeOption(draft.name || String(index + 1))}>
                                <Icon name="trash" size={16} />
                            </button>
                        ) : null}
                    </div>
                ))}
                {enhanced && !disabled && drafts.length < MAX_OPTIONS ? (
                    <button type="button" className="pfs-btn pfs-btn-outline pfs-btn-sm" onClick={() => setDrafts((list) => [...list, { name: "", values: "" }])}>
                        <Icon name="plus" size={14} />
                        {T.addOption}
                    </button>
                ) : null}
            </div>

            <input ref={signal} type="hidden" name={VARIANT_COUNT} value={String(rows.length)} />
            <p className="pfp-hint" aria-live="polite">
                {tooMany ? T.tooMany : rows.length ? T.count(rows.length) : ""}
            </p>
            {rows.length ? (
                <div className="pfp-variants-wrap" role="region" aria-label={T.variants} tabIndex={0}>
                    <table className="pfk-table pfp-variants">
                        <thead>
                            <tr>
                                <th scope="col">{T.variant}</th>
                                <th scope="col">{`${T.price} (${symbol})`}</th>
                                <th scope="col">{`${T.sale} (${symbol})`}</th>
                                <th scope="col">{T.sku}</th>
                                <th scope="col">{T.gtin}</th>
                                <th scope="col">{T.mpn}</th>
                                <th scope="col" className="pfp-physical">
                                    {T.weight}
                                </th>
                                <th scope="col">{T.image}</th>
                                <th scope="col">{T.stock}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row, index) => {
                                const label = labels.get(row.key) ?? "";
                                // Seçeneksiz üründen gelen ilk satırın stoku o tek varyantınkidir (satırda yazılı değil)
                                const stock = row.id && row.id === single?.id && row.stock === "" ? (single.stock === null ? "" : String(single.stock)) : row.stock;
                                return (
                                    <tr key={row.key}>
                                        <th scope="row">
                                            {label}
                                            <input type="hidden" name={variantInput(index, "key")} value={row.key} />
                                            <input type="hidden" name={variantInput(index, "id")} value={row.id} />
                                        </th>
                                        <td>{cellInput(row, index, "price", T.price, { mode: "decimal" })}</td>
                                        <td>{cellInput(row, index, "sale", T.sale, { mode: "decimal" })}</td>
                                        <td className="pfp-wide-cell">{cellInput(row, index, "sku", T.sku, { maxLength: PRODUCT_LIMITS.code })}</td>
                                        <td className="pfp-wide-cell">{cellInput(row, index, "gtin", T.gtin, { mode: "numeric" })}</td>
                                        <td className="pfp-wide-cell">{cellInput(row, index, "mpn", T.mpn, { maxLength: PRODUCT_LIMITS.code })}</td>
                                        <td className="pfp-physical">{cellInput(row, index, "weight", T.weight, { mode: "numeric" })}</td>
                                        <td>
                                            <span className="pfs-select-wrap">
                                                <select
                                                    className="pfs-select"
                                                    name={variantInput(index, "image")}
                                                    value={images.includes(row.image) ? row.image : ""}
                                                    onChange={(event) => setCell(row.key, "image", event.target.value)}
                                                    disabled={disabled}
                                                    aria-label={T.cell(label, T.image)}
                                                >
                                                    <option value="">{T.noImage}</option>
                                                    {images.map((src, position) => (
                                                        <option key={src} value={src}>
                                                            {T.imageN(position + 1)}
                                                        </option>
                                                    ))}
                                                </select>
                                                <Icon name="chevronDown" size={14} />
                                            </span>
                                        </td>
                                        <td>
                                            {create || !row.id ? (
                                                cellInput(row, index, "stock", T.stock, { mode: "numeric" })
                                            ) : (
                                                <span className="pfp-cell">
                                                    <span>{stock === "" ? T.unlimited : formatNumber(Number(stock))}</span>
                                                    {productHref ? (
                                                        <Link className="pfs-link" href={`${productHref}?stock=${encodeURIComponent(row.id)}`} aria-label={T.editStockOf(label)}>
                                                            {T.editStock}
                                                        </Link>
                                                    ) : null}
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    {create || rows.some((row) => !row.id) ? <p className="pfp-hint">{T.stockHint}</p> : null}
                </div>
            ) : null}
        </div>
    );
}
