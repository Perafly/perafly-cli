import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { SINGLE, editable } from "@perafly/site";
import { PeraflyBridge } from "@perafly/site/react";
import { Notice } from "@/components/site/Notice";
import { PreviewBar } from "@/components/site/PreviewBar";
import { SmartLink } from "@/components/site/SmartLink";
import { StudioRefresh } from "@/components/site/StudioRefresh";
import { getSettings, isConfigured, isPreview } from "@/lib/content";
import { studioOrigins } from "@/lib/studio";
import "../site.css";

const FALLBACK_NAME = "Content site";
const FALLBACK_NAV = [
    { href: "/", label: "Home" },
    { href: "/blog", label: "Journal" }
];

export async function generateMetadata(): Promise<Metadata> {
    const settings = isConfigured() ? await getSettings() : null;
    const name = settings?.siteName || FALLBACK_NAME;
    return { title: { default: name, template: `%s · ${name}` }, description: settings?.tagline };
}

/*
 * The public site's chrome: header and footer from the `settings` single, the draft-preview bar, and the bridge that
 * lets Studio edit the page visually. `edit(...)` marks an element as the rendering of one field; outside Studio the
 * marker is an inert attribute.
 */
export default async function SiteLayout({ children }: { children: ReactNode }) {
    if (!isConfigured()) {
        return (
            <main className="page page-alone">
                <Notice title="Connect this site to a Perafly project">
                    <p>
                        Copy <code>.env.example</code> to <code>.env.local</code> and fill in the project. <code>perafly env ls</code> shows the values.
                    </p>
                </Notice>
            </main>
        );
    }
    const [settings, preview] = await Promise.all([getSettings(), isPreview()]);
    const edit = editable("settings", SINGLE);
    const navigation = settings?.navigation?.length ? settings.navigation : FALLBACK_NAV;
    return (
        <>
            <a className="skip-link" href="#content">
                Skip to content
            </a>
            {preview ? <PreviewBar /> : null}
            <header className="site-header">
                <Link href="/" className="site-name" {...edit("siteName")}>
                    {settings?.siteName || FALLBACK_NAME}
                </Link>
                <nav aria-label="Main" className="site-nav-wrap">
                    <ul className="site-nav">
                        {navigation.map((link, i) => (
                            <li key={`${link.href}-${i}`}>
                                <SmartLink link={link} {...(settings?.navigation?.length ? edit("navigation", i) : {})} />
                            </li>
                        ))}
                    </ul>
                </nav>
            </header>
            <main className="page" id="content" tabIndex={-1}>
                {children}
            </main>
            <footer className="site-footer">
                {/* The name again, at the width of the page: a close, not a sitemap. The header link is the one Studio edits */}
                <p className="site-footer-name" aria-hidden="true">
                    {settings?.siteName || FALLBACK_NAME}
                </p>
                <div className="site-footer-row">
                    <p className="site-footer-note" {...edit("footerNote")}>
                        {settings?.footerNote || settings?.tagline || ""}
                    </p>
                    {settings?.social?.length ? (
                        <ul className="site-social">
                            {settings.social.map((link, i) => (
                                <li key={`${link.href}-${i}`}>
                                    <SmartLink link={link} {...edit("social", i)} />
                                </li>
                            ))}
                        </ul>
                    ) : null}
                </div>
            </footer>
            {/* Does nothing for visitors: it wakes up only inside Studio's frame, and only for these origins */}
            <PeraflyBridge studioOrigin={studioOrigins()} />
            <StudioRefresh />
        </>
    );
}
