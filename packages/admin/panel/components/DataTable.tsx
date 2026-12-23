"use client";

/*
 * Mağaza listelerinin tablosu: sütun tanımları, bağlantı olan sıralama başlıkları, satır seçimi ve toplu işlem çubuğu,
 * yapışkan başlık ve seçim sütunu, boş durum. Hücreler sunucuda çizilmiş içeriktir (`cells`): tablo veriyi biçimlendirmez.
 *
 * Satır seçimi JavaScript'siz de çalışır: her satırın onay kutusu `name="ids"` taşır ve toplu işlem formuna `form=` ile
 * bağlıdır (formlar iç içe girmez). Toplu işlem formunu sayfa kurar (`bulk`: `<ActionForm id={bulkForm}>` ve düğmeleri);
 * JavaScript'siz çubuk hep görünür, JavaScript'le yalnız seçim varken. "Tümünü seç" bu sayfadaki satırları seçer.
 *
 *   <DataTable
 *       label="Ürünler"
 *       columns={[{ key: "name", label: "Ad", sort: sortLink(BASE, state, SPEC, "name") }, { key: "price", label: "Fiyat", end: true }]}
 *       rows={page.data.map((product) => ({ id: product.id, href: storeItemHref("product", product.id), cells: [name, price] }))}
 *       bulkForm="bulk-products"
 *       bulk={<ActionForm id="bulk-products" action={bulkProducts}>…</ActionForm>}
 *       empty={<Empty … />}
 *   />
 */
import { useEffect, useId, useState, type ReactNode } from "react";
import { Link } from "../../editor/shell/Link";
import { cx } from "../../editor/shell/ui";
import { formatNumber, texts } from "../../i18n";
import "../styles/list.css";
import "../styles/kit.css";

const T = texts({
    tr: {
        selectAll: "Bu sayfadaki tümünü seç",
        select: (name: string) => `Seç: ${name}`,
        selected: (count: number) => `${formatNumber(count)} seçili`,
        noneSelected: "Satırları seçip toplu işlem yapın",
        clear: "Seçimi kaldır",
        ascending: "artan",
        descending: "azalan",
        open: "Aç",
    },
    en: {
        selectAll: "Select all on this page",
        select: (name: string) => `Select ${name}`,
        selected: (count: number) => `${formatNumber(count)} selected`,
        noneSelected: "Select rows to act on them together",
        clear: "Clear selection",
        ascending: "ascending",
        descending: "descending",
        open: "Open",
    },
});

export interface DataColumn {
    key: string;
    label: string;
    /** Sıralama bağlantısı (`sortLink`); yoksa başlık düz yazıdır */
    sort?: { href: string; direction: "asc" | "desc" | null } | null;
    /** Sağa yaslı (tutar, adet) */
    end?: boolean;
    /** Dar pencerede gizlenir */
    narrow?: boolean;
    /** Başlık görünmez, yalnız ekran okuyucuya söylenir (satır menüsü sütunu) */
    hidden?: boolean;
}

export interface DataRow {
    id: string;
    /** Satırın bağlantısı: ilk hücre bağlantı olur ve satırın tamamına gerilir */
    href?: string;
    /** Sütun sırasıyla hücreler */
    cells: readonly ReactNode[];
    /** Onay kutusunun ekran okuyucu adı (ürün adı); yoksa kimlik */
    name?: string;
    /** Seçilemez satır (yetki yoksa ya da işlem bu satıra uymuyorsa) */
    locked?: boolean;
}

export interface DataTableProps {
    label: string;
    columns: readonly DataColumn[];
    rows: readonly DataRow[];
    /** Toplu işlem formunun kimliği: verilirse satırlar seçilebilir */
    bulkForm?: string;
    /** Toplu işlem çubuğunun düğmeleri (formun kendisiyle) */
    bulk?: ReactNode;
    /** Seçili kimliklerin girdi adı */
    selectName?: string;
    /** Satır yokken */
    empty?: ReactNode;
}

function SortHeader({ column }: { column: DataColumn }) {
    const sort = column.sort;
    if (!sort) return <>{column.label}</>;
    const mark = sort.direction === "asc" ? "↑" : sort.direction === "desc" ? "↓" : "";
    return (
        <Link className="pfk-sort" href={sort.href} aria-current={sort.direction ? "true" : undefined}>
            {column.label}
            <span className="pfk-sort-mark" aria-hidden="true">
                {mark}
            </span>
            {sort.direction ? <span className="pfs-vh">{sort.direction === "asc" ? T.ascending : T.descending}</span> : null}
        </Link>
    );
}

export function DataTable({ label, columns, rows, bulkForm, bulk, selectName = "ids", empty }: DataTableProps) {
    const base = useId();
    const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
    const [enhanced, setEnhanced] = useState(false);
    useEffect(() => setEnhanced(true), []);

    // Sayfa değişince eski seçim kalmaz: yalnız görünen satırlar seçilebilir
    const ids = rows.filter((row) => !row.locked).map((row) => row.id);
    const shown = new Set(ids);
    const chosen = [...selected].filter((id) => shown.has(id));
    const all = ids.length > 0 && chosen.length === ids.length;
    const some = chosen.length > 0 && !all;

    const toggle = (id: string, on: boolean) =>
        setSelected((current) => {
            const next = new Set(current);
            if (on) next.add(id);
            else next.delete(id);
            return next;
        });

    if (!rows.length) return <>{empty ?? null}</>;

    const selectable = Boolean(bulkForm);
    return (
        <div className="pfk-table-block">
            {selectable && bulk ? (
                <div className="pfk-bulk" hidden={enhanced && chosen.length === 0} role="region" aria-label={label}>
                    <span className="pfk-bulk-count" aria-live="polite">
                        {enhanced ? T.selected(chosen.length) : T.noneSelected}
                    </span>
                    {bulk}
                    {enhanced ? (
                        <button type="button" className="pfs-btn pfs-btn-ghost pfs-btn-sm" onClick={() => setSelected(new Set())}>
                            <span className="pfs-btn-text">{T.clear}</span>
                        </button>
                    ) : null}
                </div>
            ) : null}
            <div className="pfk-table-wrap">
                <table className="pfk-table" aria-label={label}>
                    <thead>
                        <tr>
                            {selectable ? (
                                <th scope="col" className="pfk-col-check is-sticky">
                                    {enhanced ? (
                                        <span className="pfk-check">
                                            <input
                                                type="checkbox"
                                                aria-label={T.selectAll}
                                                checked={all}
                                                ref={(input) => {
                                                    if (input) input.indeterminate = some;
                                                }}
                                                onChange={(event) => setSelected(event.currentTarget.checked ? new Set(ids) : new Set())}
                                            />
                                        </span>
                                    ) : (
                                        <span className="pfs-vh">{T.selectAll}</span>
                                    )}
                                </th>
                            ) : null}
                            {columns.map((column, index) => (
                                <th
                                    key={column.key}
                                    scope="col"
                                    className={cx(column.end && "is-end", column.narrow && "is-narrow-hidden")}
                                    aria-sort={column.sort?.direction === "asc" ? "ascending" : column.sort?.direction === "desc" ? "descending" : undefined}
                                >
                                    {column.hidden ? <span className="pfs-vh">{column.label}</span> : <SortHeader column={column} />}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row) => {
                            const on = chosen.includes(row.id);
                            return (
                                <tr key={row.id} className={on ? "is-selected" : undefined}>
                                    {selectable ? (
                                        <td className="pfk-col-check is-sticky">
                                            {row.locked ? null : (
                                                <span className="pfk-check">
                                                    <input
                                                        type="checkbox"
                                                        id={`${base}-${row.id}`}
                                                        name={selectName}
                                                        value={row.id}
                                                        form={bulkForm}
                                                        aria-label={T.select(row.name ?? row.id)}
                                                        checked={on}
                                                        onChange={(event) => toggle(row.id, event.currentTarget.checked)}
                                                    />
                                                </span>
                                            )}
                                        </td>
                                    ) : null}
                                    {columns.map((column, index) => (
                                        <td key={column.key} className={cx(column.end && "is-end", column.narrow && "is-narrow-hidden")}>
                                            {index === 0 && row.href ? (
                                                <Link className="pfc-row-link" href={row.href}>
                                                    {row.cells[index] ?? null}
                                                </Link>
                                            ) : (
                                                (row.cells[index] ?? null)
                                            )}
                                        </td>
                                    ))}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

/** Yükleniyor durumu: tablonun biçiminde gri çubuklar (sayfanın `loading` dosyası ya da Suspense yedeği) */
export function DataTableSkeleton({ columns, rows = 8, label }: { columns: number; rows?: number; label: string }) {
    return (
        <div className="pfk-table-wrap" aria-busy="true" aria-label={label}>
            <table className="pfk-table">
                <tbody>
                    {Array.from({ length: rows }, (_, row) => (
                        <tr key={row}>
                            {Array.from({ length: columns }, (_, column) => (
                                <td key={column}>
                                    <span className="pfk-skeleton" style={{ width: column === 0 ? "60%" : "40%" }} />
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
