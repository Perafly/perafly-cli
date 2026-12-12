import type { ContentAction, Grants, MediaAccess } from "./types";

const own = (object: object, key: string): boolean => Object.prototype.hasOwnProperty.call(object, key);

/**
 * The actions that apply in a collection: its own row if it has one, otherwise `*`.
 * A collection's own row replaces `*` for that collection (an empty row closes it).
 */
export const actionsFor = (grants: Grants | null | undefined, collection: string): readonly ContentAction[] => {
    const content = grants?.content;
    if (!content || typeof content !== "object") return [];
    const row = own(content, collection) ? content[collection] : own(content, "*") ? content["*"] : [];
    return Array.isArray(row) ? row : [];
};

/** What a session may do, from `session.grants`. The server decides; use these to show or hide controls */
export const can = (grants: Grants | null | undefined, collection: string, action: ContentAction): boolean =>
    actionsFor(grants, collection).includes(action);

const MEDIA_RANK: Record<MediaAccess, number> = { none: 0, read: 1, write: 2 };
const mediaRank = (grants: Grants | null | undefined): number => (grants && own(MEDIA_RANK, grants.media) ? MEDIA_RANK[grants.media] : 0);

/** `write`: upload, move, delete. Otherwise: list and download */
export const canMedia = (grants: Grants | null | undefined, write = false): boolean => mediaRank(grants) >= (write ? 2 : 1);

export const canManageUsers = (grants: Grants | null | undefined): boolean => grants?.users === true;

/** Reads the site's traffic summary (`site.analytics`) */
export const canReadAnalytics = (grants: Grants | null | undefined): boolean => grants?.analytics === true;

/**
 * Whether `holder` holds every right that `wanted` gives: the rule behind `grant_exceeds_own`. Nobody can create,
 * change, delete or hand out a role that `covers(session.grants, role.grants)` is false for.
 *
 * Content is compared for every collection named on either side and for all the others (`*`), because a collection's
 * own row can narrow `*` as well as widen it: a holder with `{ "*": ["read"], secrets: [] }` does not cover
 * `{ "*": ["read"] }`, which would open `secrets`.
 */
export const covers = (holder: Grants | null | undefined, wanted: Grants | null | undefined): boolean => {
    if (!wanted) return true;
    if (wanted.users === true && holder?.users !== true) return false;
    if (wanted.analytics === true && holder?.analytics !== true) return false;
    if (mediaRank(wanted) > mediaRank(holder)) return false;
    const names = new Set<string>(["*", ...Object.keys(holder?.content ?? {}), ...Object.keys(wanted.content ?? {})]);
    for (const name of names) {
        const have = actionsFor(holder, name);
        if (actionsFor(wanted, name).some((action) => !have.includes(action))) return false;
    }
    return true;
};
