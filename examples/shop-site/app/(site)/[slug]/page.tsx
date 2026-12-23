import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SINGLE, editable } from "@perafly/site";
import { Breadcrumbs } from "@/components/site/Catalog";
import { RichText } from "@/components/site/RichText";
import { getInfoPage, getInfoPages, getSettings } from "@/lib/content";
import { messages, siteLocale } from "@/lib/i18n";
import { isConfigured } from "@/lib/perafly";

type Props = { params: Promise<{ slug: string }> };

/*
 * The shop's own pages from the `info_pages` collection, each at /<slug>: about, contact and the policies the
 * checkout links to (returns, terms of sale, privacy). Addresses the site's code owns (/urunler, /sepet, /admin…) are
 * their own routes and always win over this one.
 */
export async function generateStaticParams(): Promise<{ slug: string }[]> {
    if (!isConfigured()) return [];
    return (await getInfoPages()).flatMap((page) => (page.slug ? [{ slug: page.slug }] : []));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const page = await getInfoPage(decodeURIComponent((await params).slug));
    if (!page) return { robots: { index: false } };
    return { title: page.title, description: page.summary, alternates: { canonical: `/${encodeURIComponent(page.slug ?? "")}` } };
}

export default async function InfoPageView({ params }: Props) {
    const locale = siteLocale();
    const t = messages(locale);
    const page = await getInfoPage(decodeURIComponent((await params).slug));
    if (!page) notFound();
    const settings = page.showContact ? await getSettings() : null;
    const edit = editable("info_pages", page);
    const editSettings = editable("settings", SINGLE);
    return (
        <article className="info-page">
            <Breadcrumbs items={[{ href: "/", label: t.home }, { label: page.title ?? "" }]} locale={locale} />
            <header className="info-head">
                <h1 {...edit("title")}>{page.title}</h1>
                {page.summary ? (
                    <p className="lead" {...edit("summary")}>
                        {page.summary}
                    </p>
                ) : null}
            </header>
            <div className="info-body">
                <RichText className="prose" html={page.body} {...edit("body")} />
                {settings && (settings.email || settings.phone || settings.address) ? (
                    <aside className="contact-card">
                        <dl className="facts">
                            {settings.email ? (
                                <div>
                                    <dt>{t.page.email}</dt>
                                    <dd>
                                        <a href={`mailto:${settings.email}`} className="text-link" {...editSettings("email")}>
                                            {settings.email}
                                        </a>
                                    </dd>
                                </div>
                            ) : null}
                            {settings.phone ? (
                                <div>
                                    <dt>{t.page.phone}</dt>
                                    <dd>
                                        <a href={`tel:${settings.phone.replace(/[^+0-9]/g, "")}`} className="text-link" {...editSettings("phone")}>
                                            {settings.phone}
                                        </a>
                                    </dd>
                                </div>
                            ) : null}
                            {settings.address ? (
                                <div>
                                    <dt>{t.page.address}</dt>
                                    <dd {...editSettings("address")}>{settings.address}</dd>
                                </div>
                            ) : null}
                        </dl>
                    </aside>
                ) : null}
            </div>
        </article>
    );
}
