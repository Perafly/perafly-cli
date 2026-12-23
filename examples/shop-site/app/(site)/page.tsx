import Link from "next/link";
import { SINGLE, editable } from "@perafly/site";
import { Notice } from "@/components/site/Notice";
import { Picture } from "@/components/site/Picture";
import { ProductGrid } from "@/components/site/ProductCard";
import { SmartLink } from "@/components/site/SmartLink";
import { StoreNotice } from "@/components/site/StoreNotice";
import { getCategories, getProducts, getStore } from "@/lib/catalog";
import { getHome } from "@/lib/content";
import { messages, siteLocale } from "@/lib/i18n";
import { CATALOG, categoryHref } from "@/lib/paths";

/*
 * The home page: the hero and the rest of the page's words come from the `home` single (editable in Studio and the
 * panel); the featured products and the categories come from the store's catalogue. Featured means "featured" in
 * the panel; when nothing is featured the newest products stand in.
 */
export default async function HomePage() {
    const locale = siteLocale();
    const t = messages(locale);
    const [home, store] = await Promise.all([getHome(), getStore()]);
    if (store.kind !== "open") return <StoreNotice state={store} locale={locale} />;

    const count = Math.min(Math.max(home?.featuredCount ?? 8, 1), 12);
    const [featured, categories] = await Promise.all([getProducts({ featured: true, limit: count }), getCategories()]);
    const products = featured.data.length ? featured.data : (await getProducts({ limit: count })).data;
    const currency = store.storefront.currency;
    const top = categories.filter((c) => !c.parentId && c.productCount > 0).sort((a, b) => a.position - b.position);
    const edit = editable("home", SINGLE);

    return (
        <>
            {home ? (
                <section className="hero">
                    <div className="hero-text">
                        {home.eyebrow ? (
                            <p className="eyebrow" {...edit("eyebrow")}>
                                {home.eyebrow}
                            </p>
                        ) : null}
                        <h1 className="hero-title" {...edit("title")}>
                            {home.title}
                        </h1>
                        {home.lead ? (
                            <p className="lead" {...edit("lead")}>
                                {home.lead}
                            </p>
                        ) : null}
                        <p className="hero-actions">
                            <SmartLink link={home.cta ?? { href: CATALOG, label: t.allProducts }} className="button button-primary button-large" {...(home.cta ? edit("cta") : {})} />
                            {home.secondaryCta ? <SmartLink link={home.secondaryCta} className="button button-ghost button-large" {...edit("secondaryCta")} /> : null}
                        </p>
                    </div>
                    {home.hero ? <Picture image={home.hero} className="hero-image" priority {...edit("hero")} /> : null}
                </section>
            ) : (
                <Notice title={t.setup.homeTitle}>
                    <p>{t.setup.homeText}</p>
                    <pre className="command">
                        <code>{"perafly data apply content/schema.json\nnpm run seed"}</code>
                    </pre>
                </Notice>
            )}

            {home?.promises?.length ? (
                <ul className="promises">
                    {home.promises.map((item, i) => (
                        <li key={i} className="promise" {...edit("promises", i)}>
                            <p className="promise-title" {...edit("promises", i, "title")}>
                                {item.title}
                            </p>
                            {item.text ? (
                                <p className="promise-text" {...edit("promises", i, "text")}>
                                    {item.text}
                                </p>
                            ) : null}
                        </li>
                    ))}
                </ul>
            ) : null}

            <section className="section" aria-labelledby="home-featured">
                <div className="section-head">
                    <h2 id="home-featured" {...(home?.featuredHeading ? edit("featuredHeading") : {})}>
                        {home?.featuredHeading || (featured.data.length ? t.homePage.featured : t.homePage.newest)}
                    </h2>
                    <Link href={CATALOG} className="text-link">
                        {t.homePage.seeAll}
                    </Link>
                </div>
                {products.length ? (
                    <ProductGrid products={products} currency={currency} locale={locale} eager={4} />
                ) : (
                    <div className="empty-state empty-state-inline">
                        <p className="lead">{t.catalog.empty}</p>
                        <pre className="command">
                            <code>perafly store products import content/products.csv</code>
                        </pre>
                    </div>
                )}
            </section>

            {home?.showCategories !== false && top.length ? (
                <section className="section" aria-labelledby="home-categories">
                    <div className="section-head">
                        <h2 id="home-categories" {...(home?.categoriesHeading ? edit("categoriesHeading") : {})}>
                            {home?.categoriesHeading || t.homePage.categories}
                        </h2>
                    </div>
                    <ul className="category-tiles">
                        {top.map((category) => (
                            <li key={category.id}>
                                <Link href={categoryHref(category.slug)} className="category-tile">
                                    {category.image ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={category.image.src} alt="" width={category.image.width ?? 600} height={category.image.height ?? 600} loading="lazy" decoding="async" className="category-tile-image" />
                                    ) : (
                                        <span className="category-tile-image category-tile-plain" aria-hidden="true">
                                            {category.name.slice(0, 1)}
                                        </span>
                                    )}
                                    <span className="category-tile-name">{category.name}</span>
                                    <span className="category-tile-count">{t.homePage.productCount(category.productCount)}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            ) : null}

            {home?.bannerTitle ? (
                <section className="banner">
                    <div className="banner-text">
                        <h2 {...edit("bannerTitle")}>{home.bannerTitle}</h2>
                        {home.bannerText ? <p {...edit("bannerText")}>{home.bannerText}</p> : null}
                        {home.bannerLink ? <SmartLink link={home.bannerLink} className="button button-light" {...edit("bannerLink")} /> : null}
                    </div>
                    {home.bannerImage ? <Picture image={home.bannerImage} className="banner-image" {...edit("bannerImage")} /> : null}
                </section>
            ) : null}
        </>
    );
}
