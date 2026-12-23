import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { SINGLE, editable, type LinkValue } from "@perafly/site";
import { PeraflyBridge } from "@perafly/site/react";
import { MobileMenu } from "@/components/site/MobileMenu";
import { Notice } from "@/components/site/Notice";
import { PreviewBar } from "@/components/site/PreviewBar";
import { SmartLink } from "@/components/site/SmartLink";
import { StudioRefresh } from "@/components/site/StudioRefresh";
import { CartLink } from "@/components/store/CartLink";
import { StoreProvider } from "@/components/store/StoreProvider";
import { getCategories, getStore } from "@/lib/catalog";
import { getInfoPages, getSettings } from "@/lib/content";
import { messages, siteLocale } from "@/lib/i18n";
import { CATALOG, categoryHref } from "@/lib/paths";
import { browserConfig, isConfigured, isPreview } from "@/lib/perafly";
import { studioOrigins } from "@/lib/studio";
import "../shop.css";

const FALLBACK_NAME = "Nilva";

const SearchIcon = () => (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4 4" />
    </svg>
);

export async function generateMetadata(): Promise<Metadata> {
    const settings = isConfigured() ? await getSettings() : null;
    const name = settings?.storeName || FALLBACK_NAME;
    return { title: { default: name, template: `%s · ${name}` }, description: settings?.tagline, openGraph: { siteName: name, type: "website" } };
}

/*
 * The shop's chrome: the announcement bar, the header (name, menu, search, cart), the footer, and the store provider
 * the cart and checkout read. Header and footer come from the `settings` single; `edit(...)` marks an element as the
 * rendering of one field so Studio can edit it in place (outside Studio the marker is an inert attribute).
 *
 * The browser gets the project and the publishable key, nothing else (`browserConfig`, lib/perafly.ts).
 */
export default async function SiteLayout({ children }: { children: ReactNode }) {
    const locale = siteLocale();
    const t = messages(locale);
    if (!isConfigured()) {
        return (
            <main className="page page-alone" id="content">
                <Notice title={t.setup.connectTitle}>
                    <p>{t.setup.connectText}</p>
                    <pre className="command">
                        <code>perafly env ls</code>
                    </pre>
                </Notice>
            </main>
        );
    }
    const [settings, preview, store, categories, pages] = await Promise.all([getSettings(), isPreview(), getStore(), getCategories(), getInfoPages()]);
    const browser = browserConfig();
    const edit = editable("settings", SINGLE);
    const name = settings?.storeName || FALLBACK_NAME;
    const top = categories.filter((c) => !c.parentId && c.productCount > 0).sort((a, b) => a.position - b.position);
    const navigation: LinkValue[] = settings?.navigation?.length
        ? settings.navigation
        : [{ href: CATALOG, label: t.allProducts }, ...top.slice(0, 4).map((c) => ({ href: categoryHref(c.slug), label: c.name }))];
    const fromSettings = Boolean(settings?.navigation?.length);
    const policies = pages.filter((p) => p.kind === "Politika" && p.slug);
    const about = pages.filter((p) => p.kind !== "Politika" && p.slug);

    return (
        <StoreProvider
            project={browser?.project ?? null}
            publishableKey={browser?.publishableKey ?? null}
            baseUrl={browser?.baseUrl ?? null}
            storefront={store.kind === "open" ? store.storefront : null}
            locale={locale}
        >
            <a className="skip-link" href="#content">
                {t.skip}
            </a>
            {preview ? <PreviewBar text={t.page.preview} exit={t.page.exitPreview} /> : null}
            {settings?.announcement ? (
                <p className="announcement" {...edit("announcement")}>
                    {settings.announcement}
                </p>
            ) : null}
            <header className="site-header">
                <div className="site-header-inner">
                    <MobileMenu label={t.menu}>
                        <div className="menu-panel">
                            <form action={CATALOG} method="get" role="search" className="menu-search">
                                <label htmlFor="menu-q" className="visually-hidden">
                                    {t.searchLabel}
                                </label>
                                <input id="menu-q" className="input" type="search" name="q" placeholder={t.searchPlaceholder} maxLength={100} enterKeyHint="search" />
                                <button type="submit" className="icon-button" aria-label={t.search}>
                                    <SearchIcon />
                                </button>
                            </form>
                            <nav aria-label={t.mainNav}>
                                <ul>
                                    {navigation.map((link, i) => (
                                        <li key={`${link.href}-${i}`}>
                                            <SmartLink link={link} />
                                        </li>
                                    ))}
                                </ul>
                            </nav>
                        </div>
                    </MobileMenu>
                    <Link href="/" className="brand" {...edit("storeName")}>
                        {name}
                    </Link>
                    <nav aria-label={t.mainNav} className="site-nav">
                        <ul>
                            {navigation.map((link, i) => (
                                <li key={`${link.href}-${i}`}>
                                    <SmartLink link={link} {...(fromSettings ? edit("navigation", i) : {})} />
                                </li>
                            ))}
                        </ul>
                    </nav>
                    <div className="header-tools">
                        <form action={CATALOG} method="get" role="search" className="header-search">
                            <label htmlFor="header-q" className="visually-hidden">
                                {t.searchLabel}
                            </label>
                            <input id="header-q" className="input header-search-input" type="search" name="q" placeholder={t.searchPlaceholder} maxLength={100} enterKeyHint="search" />
                            <button type="submit" className="icon-button" aria-label={t.search}>
                                <SearchIcon />
                            </button>
                        </form>
                        <CartLink />
                    </div>
                </div>
            </header>
            <main className="page" id="content" tabIndex={-1}>
                {children}
            </main>
            <footer className="site-footer">
                <div className="footer-grid">
                    <div className="footer-brand">
                        <p className="footer-name">{name}</p>
                        {settings?.tagline ? (
                            <p className="footer-tagline" {...edit("tagline")}>
                                {settings.tagline}
                            </p>
                        ) : null}
                    </div>
                    <nav aria-label={t.footer.shop} className="footer-col">
                        <h2 className="footer-title">{t.footer.shop}</h2>
                        <ul>
                            <li>
                                <Link href={CATALOG}>{t.allProducts}</Link>
                            </li>
                            {top.map((c) => (
                                <li key={c.id}>
                                    <Link href={categoryHref(c.slug)}>{c.name}</Link>
                                </li>
                            ))}
                        </ul>
                    </nav>
                    <nav aria-label={t.footer.help} className="footer-col">
                        <h2 className="footer-title">{t.footer.help}</h2>
                        <ul>
                            {[...about, ...policies].map((p) => (
                                <li key={p.id}>
                                    <Link href={`/${encodeURIComponent(p.slug ?? "")}`}>{p.title}</Link>
                                </li>
                            ))}
                            {(settings?.footerLinks ?? []).map((link, i) => (
                                <li key={`${link.href}-${i}`}>
                                    <SmartLink link={link} {...edit("footerLinks", i)} />
                                </li>
                            ))}
                        </ul>
                    </nav>
                    <div className="footer-col">
                        <h2 className="footer-title">{t.footer.contact}</h2>
                        <ul>
                            {settings?.email ? (
                                <li>
                                    <a href={`mailto:${settings.email}`} {...edit("email")}>
                                        {settings.email}
                                    </a>
                                </li>
                            ) : null}
                            {settings?.phone ? (
                                <li>
                                    <a href={`tel:${settings.phone.replace(/[^+0-9]/g, "")}`} {...edit("phone")}>
                                        {settings.phone}
                                    </a>
                                </li>
                            ) : null}
                            {settings?.address ? (
                                <li className="footer-address" {...edit("address")}>
                                    {settings.address}
                                </li>
                            ) : null}
                        </ul>
                        {settings?.social?.length ? (
                            <ul className="footer-social">
                                {settings.social.map((link, i) => (
                                    <li key={`${link.href}-${i}`}>
                                        <SmartLink link={link} {...edit("social", i)} />
                                    </li>
                                ))}
                            </ul>
                        ) : null}
                    </div>
                </div>
                <div className="footer-bottom">
                    <p {...edit("footerNote")}>{settings?.footerNote || `© ${name}`}</p>
                </div>
            </footer>
            {/* Does nothing for visitors: it wakes up only inside Studio's frame, and only for these origins */}
            <PeraflyBridge studioOrigin={studioOrigins()} />
            <StudioRefresh />
        </StoreProvider>
    );
}
