import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import type { CatalogProduct, Storefront } from "@perafly/site";
import { Breadcrumbs } from "@/components/site/Catalog";
import { JsonLd } from "@/components/site/JsonLd";
import { ProductGrid } from "@/components/site/ProductCard";
import { RichText } from "@/components/site/RichText";
import { StoreNotice } from "@/components/site/StoreNotice";
import { ProductBuy } from "@/components/store/ProductBuy";
import { getProduct, getProducts, getRelated, getStore } from "@/lib/catalog";
import { messages, siteLocale } from "@/lib/i18n";
import { decimal } from "@/lib/money";
import { CATALOG, categoryHref, productHref } from "@/lib/paths";
import { isConfigured } from "@/lib/perafly";

type Props = { params: Promise<{ slug: string }> };

/*
 * The products on sale are built ahead of time (the first hundred); a product added later is rendered on its first
 * visit and cached like the rest. Prices and availability on a cached page are at most a minute old; the cart and
 * checkout always price again on the server.
 */
export async function generateStaticParams(): Promise<{ slug: string }[]> {
    if (!isConfigured()) return [];
    const list = await getProducts({ limit: 100 });
    return list.data.map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const product = await getProduct(decodeURIComponent((await params).slug));
    if (!product) return { title: messages(siteLocale()).product.notFound, robots: { index: false } };
    const image = product.images[0];
    const description = product.seo?.description || plain(product.description).slice(0, 160) || undefined;
    return {
        title: product.seo?.title || product.name,
        description,
        alternates: { canonical: productHref(product.slug) },
        openGraph: { title: product.seo?.title || product.name, description, ...(image ? { images: [{ url: image.src, alt: image.alt || product.name }] } : {}) }
    };
}

export default async function ProductPage({ params }: Props) {
    const locale = siteLocale();
    const t = messages(locale);
    const store = await getStore();
    if (store.kind !== "open") return <StoreNotice state={store} locale={locale} />;
    const slug = decodeURIComponent((await params).slug);
    const product = await getProduct(slug);
    if (!product) notFound();
    // The cart links to a product by its id; the page's own address is the slug
    if (slug !== product.slug) permanentRedirect(productHref(product.slug));
    const related = await getRelated(product);
    const category = product.categories[0];
    const skus = [...new Set(product.variants.map((v) => v.sku).filter(Boolean))];

    return (
        <article className="product-page">
            <Breadcrumbs
                items={[{ href: "/", label: t.home }, { href: CATALOG, label: t.products }, ...(category ? [{ href: categoryHref(category.slug), label: category.name }] : []), { label: product.name }]}
                locale={locale}
            />
            <ProductBuy
                product={product}
                eyebrow={
                    category ? (
                        <p className="eyebrow">
                            <Link href={categoryHref(category.slug)}>{category.name}</Link>
                        </p>
                    ) : null
                }
            >
                {product.description ? (
                    <section className="product-description" aria-labelledby="product-description">
                        <h2 id="product-description" className="product-subtitle">
                            {t.product.description}
                        </h2>
                        <RichText className="prose" html={product.description} />
                    </section>
                ) : null}
                {skus.length === 1 ? (
                    <dl className="facts product-facts">
                        <div>
                            <dt>{t.product.sku}</dt>
                            <dd>{skus[0]}</dd>
                        </div>
                    </dl>
                ) : null}
            </ProductBuy>

            {related.length ? (
                <section className="section" aria-labelledby="product-related">
                    <div className="section-head">
                        <h2 id="product-related">{t.product.related}</h2>
                    </div>
                    <ProductGrid products={related} currency={store.storefront.currency} locale={locale} />
                </section>
            ) : null}

            <JsonLd data={productJsonLd(product, store.storefront)} />
        </article>
    );
}

/** Text without tags, for the description meta tag */
const plain = (html: string): string =>
    html
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&[a-z]+;|&#\d+;/gi, " ")
        .replace(/\s+/g, " ")
        .trim();

/**
 * schema.org `Product` with one `Offer` per variant (price, availability, SKU, barcode). Prices are written as plain
 * decimals built from the integer amount (lib/money.ts), never through floating point.
 */
const productJsonLd = (product: CatalogProduct, storefront: Storefront): object => {
    const offers = product.variants.map((v) => ({
        "@type": "Offer",
        price: decimal(v.priceMinor),
        priceCurrency: storefront.currency,
        availability: v.available ? (v.lowStock ? "https://schema.org/LimitedAvailability" : "https://schema.org/InStock") : "https://schema.org/OutOfStock",
        url: productHref(product.slug),
        ...(v.sku ? { sku: v.sku } : {}),
        ...(v.gtin ? { gtin: v.gtin } : {}),
        ...(v.label ? { name: `${product.name} (${v.label})` } : {})
    }));
    return {
        "@context": "https://schema.org",
        "@type": "Product",
        name: product.name,
        ...(product.description ? { description: plain(product.description).slice(0, 5000) } : {}),
        ...(product.images.length ? { image: product.images.map((im) => im.src) } : {}),
        ...(product.variants.length === 1 && product.variants[0]?.sku ? { sku: product.variants[0].sku } : {}),
        ...(product.variants.length === 1 && product.variants[0]?.gtin ? { gtin: product.variants[0].gtin } : {}),
        ...(product.variants.length === 1 && product.variants[0]?.mpn ? { mpn: product.variants[0].mpn } : {}),
        ...(product.categories[0] ? { category: product.categories[0].name } : {}),
        ...(storefront.business.name ? { brand: { "@type": "Brand", name: storefront.business.name } } : {}),
        offers:
            offers.length === 1
                ? offers[0]
                : {
                      "@type": "AggregateOffer",
                      priceCurrency: storefront.currency,
                      lowPrice: decimal(product.price.minMinor),
                      highPrice: decimal(product.price.maxMinor),
                      offerCount: offers.length,
                      offers
                  }
    };
};
