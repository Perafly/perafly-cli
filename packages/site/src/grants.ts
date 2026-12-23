import type { ContentAction, Grants, MediaAccess, StoreArea, StoreLevel } from "./types";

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

const STORE_RANK: Record<StoreLevel, number> = { none: 0, read: 1, write: 2 };
const STORE_AREAS: readonly StoreArea[] = ["products", "orders", "customers", "discounts"];
/** A missing section, area or unknown value is `none` (roles saved before the store) */
const storeRank = (grants: Grants | null | undefined, area: StoreArea): number => {
    const store = grants?.store;
    if (!store || typeof store !== "object" || !own(store, area)) return 0;
    const level = store[area];
    return typeof level === "string" && own(STORE_RANK, level) ? STORE_RANK[level] : 0;
};
const storeFlag = (grants: Grants | null | undefined, flag: "settings" | "refunds"): boolean => {
    const store = grants?.store;
    return !!store && typeof store === "object" && own(store, flag) && store[flag] === true;
};

/**
 * A store area at a level (backend docs/API.md §24). products: products, categories, tags, stock, import and export.
 * orders: list and detail (`read`); fulfil, note, cancel unpaid (`write`). customers: list and detail, edit.
 * discounts: list, create, edit, delete
 */
export const canStore = (grants: Grants | null | undefined, area: StoreArea, level: Exclude<StoreLevel, "none"> = "read"): boolean =>
    storeRank(grants, area) >= STORE_RANK[level];

/** Store settings and setup */
export const canStoreSettings = (grants: Grants | null | undefined): boolean => storeFlag(grants, "settings");

/** Refunds and cancelling a paid order. The server also wants a person: an assistant connection never has it */
export const canRefund = (grants: Grants | null | undefined): boolean => storeFlag(grants, "refunds");

/**
 * Whether `holder` holds every right that `wanted` gives: the rule behind `grant_exceeds_own`. Nobody can create,
 * change, delete or hand out a role that `covers(session.grants, role.grants)` is false for.
 *
 * The store section is compared area by area (`none` < `read` < `write`) and flag by flag; a missing section is all
 * `none`. Content is compared for every collection named on either side and for all the others (`*`), because a collection's
 * own row can narrow `*` as well as widen it: a holder with `{ "*": ["read"], secrets: [] }` does not cover
 * `{ "*": ["read"] }`, which would open `secrets`.
 */
export const covers = (holder: Grants | null | undefined, wanted: Grants | null | undefined): boolean => {
    if (!wanted) return true;
    if (wanted.users === true && holder?.users !== true) return false;
    if (wanted.analytics === true && holder?.analytics !== true) return false;
    if (mediaRank(wanted) > mediaRank(holder)) return false;
    for (const area of STORE_AREAS) if (storeRank(wanted, area) > storeRank(holder, area)) return false;
    if (canStoreSettings(wanted) && !canStoreSettings(holder)) return false;
    if (canRefund(wanted) && !canRefund(holder)) return false;
    const names = new Set<string>(["*", ...Object.keys(holder?.content ?? {}), ...Object.keys(wanted.content ?? {})]);
    for (const name of names) {
        const have = actionsFor(holder, name);
        if (actionsFor(wanted, name).some((action) => !have.includes(action))) return false;
    }
    return true;
};
