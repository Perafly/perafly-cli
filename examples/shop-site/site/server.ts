/*
 * `@site/server`: what the admin package reads from the site on the server (server only).
 *
 * The panel reads its own data with the signed-in user's token. The readers here serve the page editor and the pages
 * it builds, and this site has neither: nothing here calls Perafly or needs a key. No pages in code, no saved pages,
 * menu, header, footer or theme. Reference: node_modules/@perafly/admin/docs/adapters.md (`@site/server`),
 * docs/install.md step 4.
 */
import "server-only";
import type { SiteServer } from "@perafly/admin/contract";
import { siteData } from "./data";

/** Is the site connected to a Perafly project: without `PERAFLY_PROJECT_ID` the panel is closed and its sign-in page says so */
export const isConfigured: SiteServer["isConfigured"] = () => Boolean(process.env.PERAFLY_PROJECT_ID);

export const getSiteSource: SiteServer["getSiteSource"] = async () => ({});

export const getContent: SiteServer["getContent"] = async () => siteData(await getSiteSource());

export const getClientData: SiteServer["getClientData"] = async () => ({});

/** The records of the `pages` collection: there is no page editor, so none are read */
export const getPageRecords: SiteServer["getPageRecords"] = async () => [];

/** The page editor's fields of the `settings` record: treated as never saved (the site draws its own) */
export const getRawChrome: SiteServer["getRawChrome"] = async () => ({ nav: null, header: null, footer: null });

export const getRawTheme: SiteServer["getRawTheme"] = async () => null;

/** Pages defined in code (address → page): none */
export const BUILTIN: SiteServer["BUILTIN"] = new Map();

export const NOT_FOUND_METADATA: SiteServer["NOT_FOUND_METADATA"] = { robots: { index: false, follow: false } };

/** The search engine tags of a page built in the editor: from the page's own settings */
export const pageMetadata: SiteServer["pageMetadata"] = (page, data) => {
    // A page in code that was never saved keeps the tags its code writes
    const base = page.builtin?.metadata(data) ?? {};
    if (page.builtin && page.recordId === null) return base;
    const { title, description, image, noindex } = page.settings;
    return {
        ...base,
        ...(title ? { title } : {}),
        ...(description ? { description } : {}),
        alternates: { canonical: page.path },
        ...(noindex ? { robots: { index: false, follow: false } } : {}),
        ...(image.src ? { openGraph: { images: [{ url: image.src, alt: image.alt || title }] } } : {}),
    };
};

/** A page's structured data (JSON-LD): none. `JsonLd` draws nothing for an empty string (./chrome.tsx) */
export const pageJsonLd: SiteServer["pageJsonLd"] = () => "";

/** The menu before anyone saves one: no menu in code */
export const codeNav: SiteServer["codeNav"] = () => ({ links: [], extra: [] });

/** What blocks that draw the footer add to the source: nothing */
export const footerSource: SiteServer["footerSource"] = (source) => source;

/** Suggestions for address fields besides the site's pages: none */
export const extraLinks: SiteServer["extraLinks"] = () => [];
