/*
 * The parts of a catalogue page (server components): the search and sort form, the category chips, the product grid
 * and the page links. The form is a plain GET form: it works before any JavaScript loads, and every state of the page
 * is an address that can be shared.
 */
import Link from "next/link";
import type { CatalogProduct, StoreCategory, StoreList } from "@perafly/site";
import { SORTS, type ShopSort } from "@/lib/catalog";
import { messages, type Locale } from "@/lib/i18n";
import { CATALOG, catalogHref, categoryHref } from "@/lib/paths";
import { ProductGrid } from "./ProductCard";

export function CatalogControls({ action, q, sort, locale }: { action: string; q: string; sort: ShopSort; locale: Locale }) {
    const t = messages(locale);
    return (
        <form className="controls" action={action} method="get" role="search">
            <div className="controls-search">
                <label htmlFor="catalog-q" className="visually-hidden">
                    {t.searchLabel}
                </label>
                <input id="catalog-q" className="input" type="search" name="q" defaultValue={q} placeholder={t.searchPlaceholder} maxLength={100} enterKeyHint="search" />
            </div>
            <div className="controls-sort">
                <label htmlFor="catalog-sort" className="controls-label">
                    {t.catalog.sort}
                </label>
                <select id="catalog-sort" className="input select" name="sort" defaultValue={sort}>
                    {SORTS.map((value) => (
                        <option key={value} value={value}>
                            {t.catalog.sortOptions[value]}
                        </option>
                    ))}
                </select>
            </div>
            <button type="submit" className="button button-secondary">
                {t.catalog.apply}
            </button>
        </form>
    );
}

/** Category chips: "All" and the top-level categories, or a category's subcategories */
export function CategoryChips({ categories, current, locale, label }: { categories: StoreCategory[]; current: string | null; locale: Locale; label?: string }) {
    const t = messages(locale);
    if (!categories.length) return null;
    return (
        <nav aria-label={label ?? t.categories} className="chips-nav">
            <ul className="chips">
                {label ? null : (
                    <li>
                        <Link href={CATALOG} className="chip" aria-current={current === null ? "page" : undefined}>
                            {t.catalog.allCategories}
                        </Link>
                    </li>
                )}
                {categories.map((category) => (
                    <li key={category.id}>
                        <Link href={categoryHref(category.slug)} className="chip" aria-current={current === category.slug ? "page" : undefined}>
                            {category.name}
                            <span className="chip-count">{category.productCount}</span>
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
    );
}

/** The grid with its empty states and page links */
export function CatalogResults({
    page,
    list,
    base,
    q,
    sort,
    currency,
    locale
}: {
    page: number;
    list: StoreList<CatalogProduct>;
    base: string;
    q: string;
    sort: ShopSort;
    currency: string;
    locale: Locale;
}) {
    const t = messages(locale);
    if (!list.data.length) {
        const filtered = Boolean(q) || page > 1;
        return (
            <div className="empty-state empty-state-inline">
                <p className="lead">{filtered ? t.catalog.noResults : t.catalog.empty}</p>
                <p className="muted">{filtered ? t.catalog.noResultsHint : t.catalog.emptyHint}</p>
                {filtered ? (
                    <p>
                        <Link href={base} className="button button-secondary">
                            {t.catalog.clear}
                        </Link>
                    </p>
                ) : null}
            </div>
        );
    }
    const pages = Math.max(1, Math.ceil(list.total / list.limit));
    return (
        <>
            <ProductGrid products={list.data} currency={currency} locale={locale} eager={4} />
            {pages > 1 ? <Pagination page={page} pages={pages} href={(n) => catalogHref(base, { q, sort, page: n })} locale={locale} /> : null}
        </>
    );
}

/** Previous, the page numbers around this one, next. Numbers far from the current page fold into "…" */
function Pagination({ page, pages, href, locale }: { page: number; pages: number; href: (page: number) => string; locale: Locale }) {
    const t = messages(locale);
    const near = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
    const numbers = [...near].sort((a, b) => a - b);
    return (
        <nav className="pagination" aria-label={t.catalog.pagination}>
            <p className="visually-hidden">{t.catalog.pageOf(page, pages)}</p>
            <ul>
                <li>
                    {page > 1 ? (
                        <Link href={href(page - 1)} className="page-link" rel="prev" aria-label={t.catalog.previous}>
                            ‹
                        </Link>
                    ) : (
                        <span className="page-link page-link-off" aria-hidden="true">
                            ‹
                        </span>
                    )}
                </li>
                {numbers.map((n, i) => (
                    <li key={n}>
                        {i > 0 && n - (numbers[i - 1] ?? n) > 1 ? (
                            <span className="page-gap" aria-hidden="true">
                                …
                            </span>
                        ) : null}
                        <Link href={href(n)} className="page-link" aria-current={n === page ? "page" : undefined} aria-label={t.catalog.page(n)}>
                            {n}
                        </Link>
                    </li>
                ))}
                <li>
                    {page < pages ? (
                        <Link href={href(page + 1)} className="page-link" rel="next" aria-label={t.catalog.next}>
                            ›
                        </Link>
                    ) : (
                        <span className="page-link page-link-off" aria-hidden="true">
                            ›
                        </span>
                    )}
                </li>
            </ul>
        </nav>
    );
}

export function Breadcrumbs({ items, locale }: { items: { href?: string; label: string }[]; locale: Locale }) {
    const t = messages(locale);
    return (
        <nav aria-label={t.breadcrumb} className="breadcrumbs">
            <ol>
                {items.map((item, i) => (
                    <li key={`${item.label}-${i}`}>
                        {item.href && i < items.length - 1 ? <Link href={item.href}>{item.label}</Link> : <span aria-current={i === items.length - 1 ? "page" : undefined}>{item.label}</span>}
                    </li>
                ))}
            </ol>
        </nav>
    );
}
