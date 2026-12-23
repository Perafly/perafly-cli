import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs, CatalogControls, CatalogResults, CategoryChips } from "@/components/site/Catalog";
import { StoreNotice } from "@/components/site/StoreNotice";
import { PAGE_SIZE, catalogQuery, getCategories, getProducts, getStore } from "@/lib/catalog";
import { messages, siteLocale } from "@/lib/i18n";
import { CATALOG, categoryHref } from "@/lib/paths";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const findCategory = async (slug: string) => (await getCategories()).find((c) => c.slug === slug) ?? null;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
    const { slug } = await params;
    const category = await findCategory(slug);
    if (!category) return { title: messages(siteLocale()).catalog.categoryNotFound, robots: { index: false } };
    const { q, page } = catalogQuery(await searchParams);
    return {
        title: category.seo?.title || category.name,
        description: category.seo?.description || category.description || undefined,
        alternates: { canonical: categoryHref(category.slug) },
        ...(q || page > 1 ? { robots: { index: false, follow: true } } : {})
    };
}

/*
 * One category: its products (subcategories included, the API's rule), its subcategories as chips, and the same
 * search, sort and pages as the catalogue.
 */
export default async function CategoryPage({ params, searchParams }: Props) {
    const locale = siteLocale();
    const t = messages(locale);
    const store = await getStore();
    if (store.kind !== "open") return <StoreNotice state={store} locale={locale} />;
    const { slug } = await params;
    const categories = await getCategories();
    const category = categories.find((c) => c.slug === slug);
    if (!category) notFound();
    const { q, sort, page } = catalogQuery(await searchParams);
    const list = await getProducts({ category: category.id, ...(q ? { q } : {}), sort, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
    const children = categories.filter((c) => c.parentId === category.id && c.productCount > 0).sort((a, b) => a.position - b.position);
    const trail: { href?: string; label: string }[] = [];
    for (let at = categories.find((c) => c.id === category.parentId); at && trail.length < 3; at = categories.find((c) => c.id === at?.parentId)) {
        trail.unshift({ href: categoryHref(at.slug), label: at.name });
    }
    const base = categoryHref(category.slug);
    return (
        <div className="catalog">
            <Breadcrumbs items={[{ href: "/", label: t.home }, { href: CATALOG, label: t.products }, ...trail, { label: category.name }]} locale={locale} />
            <header className="catalog-head">
                <h1>{category.name}</h1>
                {category.description ? <p className="lead">{category.description}</p> : null}
                <p className="muted" aria-live="polite">
                    {t.catalog.count(list.total)}
                </p>
            </header>
            <CategoryChips categories={children} current={null} locale={locale} label={t.catalog.subcategories} />
            <CatalogControls action={base} q={q} sort={sort} locale={locale} />
            <CatalogResults page={page} list={list} base={base} q={q} sort={sort} currency={store.storefront.currency} locale={locale} />
        </div>
    );
}
