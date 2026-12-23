/*
 * `@site/data`: the content model as the admin package sees it (server and browser). The package passes these types
 * and functions through as they are.
 *
 * They feed the page editor's blocks, and this site has no page editor: the source and the client data carry only the
 * fields the package writes, and the blocks' `data` is the source itself. The site's own content model is
 * lib/content.ts. Reference: node_modules/@perafly/admin/docs/adapters.md (`@site/data`), docs/site-guide.md §4.
 */
import type { SiteDataModule } from "@perafly/admin/contract";
import type { HeaderSettings } from "@perafly/admin/core/header";
import type { NavView } from "@perafly/admin/core/nav";

/** The plain source sent from the server to the browser (it must survive JSON) */
export interface SiteSource {
    /** The menu saved in the page editor, resolved (the package writes it) */
    nav?: NavView[];
}

/** What blocks receive as `data`: the source itself */
export type SiteData = SiteSource;

/** The small part of the content that client components get; the package writes all three fields */
export interface ClientSiteData {
    nav?: NavView[];
    header?: HeaderSettings;
    social?: string[];
}

export const siteData = (source: SiteSource): SiteData => source;

/** The site's social media addresses (the header's "Social links" setting draws them): none */
export const socialLinks: SiteDataModule["socialLinks"] = () => [];

const TURKISH: Readonly<Record<string, string>> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };

/** A name as an address part, for a new page's address: "Rental Guide" → "rental-guide" (Turkish letters too) */
export const slugify = (value: string): string =>
    value
        .toLocaleLowerCase("tr")
        .replace(/[çğıöşü]/g, (letter) => TURKISH[letter] ?? letter)
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

/**
 * Can the image go through Next's image optimizer: only the site's own files (`public/`). Uploads from the panel
 * (`/_files/…`) and outside addresses are served as they are.
 */
export const isOptimizable = (src: string): boolean => src.startsWith("/") && !src.startsWith("//") && !src.startsWith("/_files/");
