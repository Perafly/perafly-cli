/*
 * The store's catalogue as the shop's pages read it (server only): what the storefront needs, products on sale,
 * categories. Every read goes through `serverClient()` and is cached under `perafly:store` (`STORE_TAG`) for 60
 * seconds; a price or stock change in the panel reaches these pages within that window. The cart and checkout do not
 * use this file: they ask the API live from the browser (components/store), so what the customer pays is always
 * today's price.
 *
 * Catalogue reads carry no stock counts: each variant says only whether it is `available` and `lowStock`.
 */
import "server-only";
import { cache } from "react";
import { isPeraflyError, type CatalogProduct, type CatalogProductQuery, type CatalogSort, type StoreCategory, type StoreList, type Storefront } from "@perafly/site";
import { isConfigured, perafly } from "./perafly";

/** Products per catalogue page */
export const PAGE_SIZE = 24;
/** The API pages up to offset 5,000 */
const MAX_OFFSET = 5000;

export const SORTS = ["-created", "price", "-price", "name"] as const satisfies readonly CatalogSort[];
export type ShopSort = (typeof SORTS)[number];

/** Where the store stands: open, not set up yet (`perafly store setup`), or importing an older store */
export type StoreState = { kind: "open"; storefront: Storefront } | { kind: "unconfigured" } | { kind: "not_set_up" } | { kind: "importing" };

/** The store is not open yet: pages show a notice instead of failing */
const closed = (error: unknown): "not_set_up" | "importing" | null =>
    isPeraflyError(error, "store_not_set_up") ? "not_set_up" : isPeraflyError(error, "store_importing") ? "importing" : null;

/** Currency, whether checkout works, pickup, checkout fields and policies, cart behaviour, product and category paths */
export const getStore = cache(async (): Promise<StoreState> => {
    if (!isConfigured()) return { kind: "unconfigured" };
    try {
        return { kind: "open", storefront: await (await perafly()).store.storefront() };
    } catch (error) {
        const state = closed(error);
        if (state) return { kind: state };
        throw error;
    }
});

const emptyList = <T>(limit: number): StoreList<T> => ({ data: [], total: 0, limit, offset: 0 });

/** A page of products on sale; an empty page while the store is not open */
export const getProducts = cache(async (query: CatalogProductQuery = {}): Promise<StoreList<CatalogProduct>> => {
    const limit = query.limit ?? PAGE_SIZE;
    if (!isConfigured()) return emptyList(limit);
    try {
        return await (await perafly()).store.products.list({ ...query, limit, offset: Math.min(Math.max(query.offset ?? 0, 0), MAX_OFFSET) });
    } catch (error) {
        if (closed(error)) return emptyList(limit);
        throw error;
    }
});

/** One product on sale by slug (or id); `null` when there is none (not on sale, never existed, store not open) */
export const getProduct = cache(async (slug: string): Promise<CatalogProduct | null> => {
    if (!isConfigured()) return null;
    try {
        return await (await perafly()).store.products.get(slug);
    } catch (error) {
        if (closed(error) || (isPeraflyError(error) && error.status === 404)) return null;
        throw error;
    }
});

/** Every category, with the number of products on sale in each */
export const getCategories = cache(async (): Promise<StoreCategory[]> => {
    if (!isConfigured()) return [];
    try {
        return await (await perafly()).store.categories();
    } catch (error) {
        if (closed(error)) return [];
        throw error;
    }
});

/** Up to four products to show under a product: the ones picked for it in the panel, else others from its category */
export const getRelated = cache(async (product: CatalogProduct): Promise<CatalogProduct[]> => {
    const picked = product.relatedIds.slice(0, 12);
    if (picked.length) return (await getProducts({ ids: picked, limit: 4 })).data.filter((p) => p.id !== product.id);
    const category = product.categories[0];
    if (!category) return [];
    return (await getProducts({ category: category.id, limit: 5 })).data.filter((p) => p.id !== product.id).slice(0, 4);
});

/** The page's query string, read safely: unknown values fall back to the defaults */
export const catalogQuery = (params: Record<string, string | string[] | undefined>): { q: string; sort: ShopSort; page: number } => {
    const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
    const q = one(params.q).trim().slice(0, 100);
    const sort = (SORTS as readonly string[]).includes(one(params.sort)) ? (one(params.sort) as ShopSort) : "-created";
    const page = Math.min(Math.max(Number.parseInt(one(params.page), 10) || 1, 1), Math.floor(MAX_OFFSET / PAGE_SIZE) + 1);
    return { q, sort, page };
};
