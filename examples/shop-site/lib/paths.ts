/*
 * The shop's addresses. They are the routes in app/(site); the store's `paths` setting must say the same
 * (content/store-settings.json sets `/urun/{slug}` and `/kategori/{slug}`), because the panel's "View on site" and the
 * product feed build product addresses from that setting.
 */

export const CATALOG = "/urunler";
export const CART = "/sepet";
export const CHECKOUT = "/odeme";
/** The store's `successPath`: the payment page sends the customer back here with `?order=…&token=pfv_…` */
export const ORDER = "/siparis";

export const productHref = (slug: string): string => `/urun/${encodeURIComponent(slug)}`;
export const categoryHref = (slug: string): string => `/kategori/${encodeURIComponent(slug)}`;

/** A catalogue address with its query string; empty values and defaults are left out */
export const catalogHref = (base: string, query: { q?: string; sort?: string; page?: number }): string => {
    const params = new URLSearchParams();
    if (query.q) params.set("q", query.q);
    if (query.sort && query.sort !== "-created") params.set("sort", query.sort);
    if (query.page && query.page > 1) params.set("page", String(query.page));
    const search = params.toString();
    return search ? `${base}?${search}` : base;
};
