import Link from "next/link";
import { priceRange, type CatalogProduct } from "@perafly/site";
import { INTL_LOCALE, messages, type Locale } from "@/lib/i18n";
import { money } from "@/lib/money";
import { productHref } from "@/lib/paths";

/**
 * A product in a grid: picture, name, price (the range when variants differ, the crossed-out price when on sale) and
 * one badge. The whole card is one link; the name is its accessible text.
 */
export function ProductCard({ product, currency, locale, eager = false }: { product: CatalogProduct; currency: string; locale: Locale; eager?: boolean }) {
    const t = messages(locale);
    const image = product.images[0];
    const second = product.images[1];
    const lowStock = product.available && product.variants.some((v) => v.available && v.lowStock) && !product.variants.some((v) => v.available && !v.lowStock);
    const badge = !product.available ? t.card.soldOut : product.price.onSale ? t.card.onSale : lowStock ? t.card.lowStock : product.type === "service" ? t.card.service : null;
    const tone = !product.available ? "muted" : product.price.onSale ? "sale" : "plain";
    const compareAt = product.price.onSale ? product.price.compareAtMinor : null;
    return (
        <article className={`card${product.available ? "" : " card-out"}`}>
            <Link href={productHref(product.slug)} className="card-link">
                <span className="card-media">
                    {image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={image.src} alt={image.alt || ""} width={image.width ?? 800} height={image.height ?? 800} loading={eager ? "eager" : "lazy"} decoding="async" className="card-image" />
                    ) : (
                        <span className="card-image card-image-empty" aria-hidden="true" />
                    )}
                    {second ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={second.src} alt="" width={second.width ?? 800} height={second.height ?? 800} loading="lazy" decoding="async" className="card-image card-image-alt" aria-hidden="true" />
                    ) : null}
                    {badge ? <span className={`badge badge-${tone}`}>{badge}</span> : null}
                </span>
                <span className="card-body">
                    <span className="card-title">{product.name}</span>
                    <span className="card-price">
                        {compareAt && compareAt > product.price.minMinor ? (
                            <>
                                <span className="visually-hidden">{t.product.was}: </span>
                                <s className="price-was">{money(compareAt, currency, locale)}</s>{" "}
                                <span className="visually-hidden">{t.product.now}: </span>
                                <span className="price-sale">{priceRange(product, currency, INTL_LOCALE[locale])}</span>
                            </>
                        ) : (
                            priceRange(product, currency, INTL_LOCALE[locale])
                        )}
                    </span>
                </span>
            </Link>
        </article>
    );
}

export function ProductGrid({ products, currency, locale, eager = 0 }: { products: CatalogProduct[]; currency: string; locale: Locale; eager?: number }) {
    return (
        <ul className="grid">
            {products.map((product, i) => (
                <li key={product.id}>
                    <ProductCard product={product} currency={currency} locale={locale} eager={i < eager} />
                </li>
            ))}
        </ul>
    );
}
