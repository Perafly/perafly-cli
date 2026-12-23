/*
 * The site's own content: the shapes of content/schema.json and the reads the pages make (server only). Products,
 * categories and orders are not here: they are the store's (lib/catalog.ts).
 *
 *   settings     single   the shop's name, announcement bar, header and footer links, contact details
 *   home         single   the home page: hero, featured products, categories, promises, a banner
 *   info_pages   list     about, contact and the policies, each at /<slug>
 *
 * The page collection is `info_pages`, not `pages`: the admin panel keeps the name `pages` for its page editor, and
 * this site has no page editor (site/config.ts, BUILDER = false).
 */
import "server-only";
import { cache } from "react";
import { isPeraflyError, type ContentRecord, type ImageValue, type LinkValue, type PeraflyClient } from "@perafly/site";
import { isConfigured, perafly } from "./perafly";

/* ─── Shapes ───
 * Every field is optional in the types: a draft can be saved half-written, so a preview may get a record without its
 * required fields. Published records always have them.
 */

export interface Settings {
    storeName?: string;
    tagline?: string;
    announcement?: string;
    navigation?: LinkValue[];
    footerNote?: string;
    footerLinks?: LinkValue[];
    email?: string;
    phone?: string;
    address?: string;
    social?: LinkValue[];
}

export interface ShopPromise {
    title?: string;
    text?: string;
}

export interface Home {
    eyebrow?: string;
    title?: string;
    lead?: string;
    hero?: ImageValue;
    cta?: LinkValue;
    secondaryCta?: LinkValue;
    featuredHeading?: string;
    featuredCount?: number;
    showCategories?: boolean;
    categoriesHeading?: string;
    promises?: ShopPromise[];
    bannerTitle?: string;
    bannerText?: string;
    bannerLink?: LinkValue;
    bannerImage?: ImageValue;
}

export interface InfoPage {
    title?: string;
    slug?: string;
    summary?: string;
    /** Rich text: HTML the API cleaned when it was written */
    body?: string;
    /** `Sayfa` (about, contact) or `Politika` (returns, terms, privacy); the footer lists pages first. The values are the panel's tab names */
    kind?: "Sayfa" | "Politika";
    /** Shows the shop's email, phone and address under the text */
    showContact?: boolean;
    /** Order in the footer, smallest first */
    position?: number;
}

export type InfoPageRecord = ContentRecord<InfoPage>;

/* ─── Reading ─── */

/**
 * Runs one read, with the two answers that mean "nothing to show yet" instead of "something broke": the project is
 * not configured, or the collection does not exist yet (before `perafly data apply`). Every other failure throws.
 */
const read = async <T>(fallback: T, run: (client: PeraflyClient) => Promise<T>): Promise<T> => {
    if (!isConfigured()) return fallback;
    try {
        return await run(await perafly());
    } catch (error) {
        if (isPeraflyError(error, "collection_not_found")) return fallback;
        throw error;
    }
};

export const getSettings = cache(() => read<Settings | null>(null, (client) => client.single<Settings>("settings").get()));

export const getHome = cache(() => read<Home | null>(null, (client) => client.single<Home>("home").get()));

export const getInfoPages = cache(() =>
    read<InfoPageRecord[]>([], (client) => client.collection<InfoPage>("info_pages").all({ sort: "position" }))
);

export const getInfoPage = cache((slug: string) =>
    read<InfoPageRecord | null>(null, (client) => client.collection<InfoPage>("info_pages").first({ filter: { slug } }))
);
