import type { Metadata } from "next";
import { Breadcrumbs, CatalogControls, CatalogResults, CategoryChips } from "@/components/site/Catalog";
import { StoreNotice } from "@/components/site/StoreNotice";
import { PAGE_SIZE, catalogQuery, getCategories, getProducts, getStore } from "@/lib/catalog";
import { messages, siteLocale } from "@/lib/i18n";
import { CATALOG } from "@/lib/paths";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
    const t = messages(siteLocale());
    const { q, page } = catalogQuery(await searchParams);
    return {
        title: q ? t.catalog.resultsFor(q) : t.catalog.title,
        alternates: { canonical: CATALOG },
        // A search or a later page is not a page of its own for search engines
        ...(q || page > 1 ? { robots: { index: false, follow: true } } : {})
    };
}

/*
 * The catalogue: every product on sale, with search (`q`: name, SKU, tags and category names, Turkish letters
 * folded), sort and pages. The query string is the page's state: /urunler?q=kupa&sort=price&page=2.
 */
export default async function CatalogPage({ searchParams }: Props) {
    const locale = siteLocale();
    const t = messages(locale);
    const store = await getStore();
    if (store.kind !== "open") return <StoreNotice state={store} locale={locale} />;
    const { q, sort, page } = catalogQuery(await searchParams);
    const [list, categories] = await Promise.all([getProducts({ ...(q ? { q } : {}), sort, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }), getCategories()]);
    const top = categories.filter((c) => !c.parentId && c.productCount > 0).sort((a, b) => a.position - b.position);
    return (
        <div className="catalog">
            <Breadcrumbs items={[{ href: "/", label: t.home }, { label: t.catalog.title }]} locale={locale} />
            <header className="catalog-head">
                <h1>{q ? t.catalog.resultsFor(q) : t.catalog.title}</h1>
                <p className="muted" aria-live="polite">
                    {t.catalog.count(list.total)}
                </p>
            </header>
            <CategoryChips categories={top} current={null} locale={locale} />
            <CatalogControls action={CATALOG} q={q} sort={sort} locale={locale} />
            <CatalogResults page={page} list={list} base={CATALOG} q={q} sort={sort} currency={store.storefront.currency} locale={locale} />
        </div>
    );
}
