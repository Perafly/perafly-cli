/*
 * The site's content: the shapes of content/schema.json and the functions the pages read them with.
 *
 * Everything goes through `serverClient()`. Visitors get the published view, cached by Next.js and refreshed by the
 * change hook (app/api/perafly/revalidate). In a draft preview opened from Studio the same calls return drafts and
 * cache nothing; no page has to know which it is.
 */
import { cache } from "react";
import { isPeraflyError, type Block, type ContentRecord, type ImageValue, type LinkValue, type PeraflyClient } from "@perafly/site";
import { serverClient } from "@perafly/site/next";

/* ─── Shapes ───
 * Every field is optional in the types: a draft can be saved half-written, so a preview may get a record without its
 * required fields. Published records always have them.
 */

export interface Settings {
    siteName?: string;
    tagline?: string;
    navigation?: LinkValue[];
    footerNote?: string;
    social?: LinkValue[];
}

export type Section =
    | Block<"feature", { heading?: string; body?: string; image?: ImageValue; link?: LinkValue; imageFirst?: boolean }>
    | Block<"highlights", { heading?: string; items?: { title?: string; text?: string }[] }>
    | Block<"quote", { text?: string; name?: string; role?: string }>
    | Block<"latestPosts", { heading?: string; count?: number }>
    | Block<"callout", { heading?: string; text?: string; link?: LinkValue }>;

export interface Home {
    eyebrow?: string;
    title?: string;
    lead?: string;
    hero?: ImageValue;
    cta?: LinkValue;
    sections?: Section[];
}

export interface Author {
    name?: string;
    role?: string;
    photo?: ImageValue;
    bio?: string;
}

export interface Post {
    title?: string;
    slug?: string;
    excerpt?: string;
    cover?: ImageValue;
    /** Rich text: HTML the API cleaned when it was written */
    body?: string;
    /** The author's record id */
    author?: string;
    publishedOn?: string;
    tags?: string[];
}

export type PostRecord = ContentRecord<Post>;
export type AuthorRecord = ContentRecord<Author>;

/* ─── Reading ─── */

/** `false` until the project is known. On Perafly it always is; locally it comes from `.env.local` */
export const isConfigured = (): boolean => Boolean(process.env.PERAFLY_PROJECT_ID);

/** One client per render, so every read of a page agrees on "published" or "draft" */
const client = cache(() => serverClient());

/** `true` while the visitor is in a draft preview */
export const isPreview = async (): Promise<boolean> => isConfigured() && (await client()).draft;

/**
 * Runs one read, with the two answers that mean "nothing to show yet" instead of "something broke":
 *
 *   - the project is not configured (the layout says what to do);
 *   - the collection does not exist, which is the case before `perafly data apply`. The first publish must still
 *     build, and the pages can then say what the next step is.
 *
 * Every other failure (a wrong key, the network) throws.
 */
const read = async <T>(fallback: T, run: (perafly: PeraflyClient) => Promise<T>): Promise<T> => {
    if (!isConfigured()) return fallback;
    try {
        return await run(await client());
    } catch (error) {
        if (isPeraflyError(error, "collection_not_found")) return fallback;
        throw error;
    }
};

export const getSettings = cache(() => read(null, (perafly) => perafly.single<Settings>("settings").get()));

export const getHome = cache(() => read(null, (perafly) => perafly.single<Home>("home").get()));

/** Newest first. `publishedOn` is an indexed field, which is what lets the API sort by it */
export const getPosts = cache((limit = 24) =>
    read<PostRecord[]>([], async (perafly) => (await perafly.collection<Post>("posts").list({ sort: "-publishedOn", limit })).data)
);

export const getPost = cache((slug: string) => read<PostRecord | null>(null, (perafly) => perafly.collection<Post>("posts").first({ filter: { slug } })));

/** Authors by record id: a post stores its author as that id (a `relation` field) */
export const getAuthors = cache(() =>
    read(new Map<string, AuthorRecord>(), async (perafly) => {
        const authors = await perafly.collection<Author>("authors").all({ sort: "name" });
        return new Map(authors.map((author) => [author.id, author]));
    })
);

/* ─── Small helpers for the pages ─── */

const DATE = new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" });

/** `2026-03-04` → "March 4, 2026"; an empty or unreadable date gives `null` */
export const formatDate = (value: string | undefined): string | null => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : DATE.format(date);
};

/** A stored link is a path on the site, a fragment, or an http(s), mailto or tel address; only the first two stay inside */
export const isInternal = (href: string): boolean => href.startsWith("/") || href.startsWith("#");
