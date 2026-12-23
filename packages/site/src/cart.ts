/**
 * The shopping cart in the browser (backend docs/API.md §24): product and variant references and quantities, nothing
 * else. Prices are not kept here: the server prices the order from the products at checkout, so a stale or edited cart
 * cannot change what is charged.
 *
 *     const cart = createCart();                          // localStorage when there is one, memory otherwise
 *     cart.add("prd_…");                                  // a simple product (or its slug)
 *     cart.add({ product: "prd_…", variant: "var_…" }, 2); // a product with options
 *     const quote = await perafly.store.quote({ lines: cart.lines() });
 *     const { paymentUrl } = await perafly.store.checkout({ lines: cart.lines(), ...customer });
 *     location.assign(paymentUrl);                        // clear the cart on the thank-you page, once the order is paid
 *
 * No dependencies; works in any framework (`subscribe` for re-rendering).
 */

/** One line: a product id or slug, the variant when the product has more than one, 1–99 */
export interface CartLine { product: string; variant?: string; quantity: number }

/** A product (a string: no variant), or a product and one of its variants. Lines are keyed by both */
export type CartItem = string | { product: string; variant?: string | null };

export interface Cart {
    lines(): CartLine[];
    /** Total number of items */
    count(): number;
    /** Adds to the line (or opens it); the quantity stays within 1–99 */
    add(item: CartItem, quantity?: number): void;
    /** Sets the line's quantity; 0 removes it */
    set(item: CartItem, quantity: number): void;
    /** Removes that one line: a product without a variant is not the same line as one of its variants */
    remove(item: CartItem): void;
    clear(): void;
    /** Called after every change, also from another tab; returns the unsubscribe function */
    subscribe(listener: (lines: CartLine[]) => void): () => void;
}

export const CART_MAX_LINES = 50;
export const CART_MAX_QUANTITY = 99;
/** Where the cart is kept. 0.2.0 kept product-only lines under `perafly:cart`; they move here once */
export const CART_STORAGE_KEY = "perafly:cart:v2";
const LEGACY_KEY = "perafly:cart";

interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }

const reference = (value: unknown): value is string => typeof value === "string" && value !== "" && value.length <= 200;

const itemOf = (item: CartItem): { product: string; variant?: string } => {
    const product = typeof item === "string" ? item : item?.product;
    const variant = typeof item === "string" ? undefined : item?.variant;
    return reference(variant) ? { product, variant } : { product };
};

const sameLine = (a: { product: string; variant?: string }, b: { product: string; variant?: string }): boolean =>
    a.product === b.product && (a.variant ?? "") === (b.variant ?? "");

const clean = (raw: unknown): CartLine[] => {
    if (!Array.isArray(raw)) return [];
    const out: CartLine[] = [];
    for (const line of raw) {
        if (!line || typeof line !== "object") continue;
        const { product, variant, quantity } = line as { product?: unknown; variant?: unknown; quantity?: unknown };
        if (!reference(product)) continue;
        // A variant that is there but is not a reference is a damaged line, not a product without one
        if (variant !== undefined && variant !== null && !reference(variant)) continue;
        if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1) continue;
        const next: CartLine = reference(variant) ? { product, variant, quantity: Math.min(CART_MAX_QUANTITY, quantity) } : { product, quantity: Math.min(CART_MAX_QUANTITY, quantity) };
        if (out.some((l) => sameLine(l, next))) continue;
        out.push(next);
        if (out.length >= CART_MAX_LINES) break;
    }
    return out;
};

const defaultStorage = (): StorageLike | null => {
    try {
        const s = (globalThis as { localStorage?: StorageLike }).localStorage;
        return s ?? null;
    } catch {
        return null;
    }
};

/** Moves a 0.2.0 cart to the new key once; the old key is removed either way */
const migrate = (storage: StorageLike): void => {
    try {
        const old = storage.getItem(LEGACY_KEY);
        if (old === null) return;
        if (storage.getItem(CART_STORAGE_KEY) === null) {
            let lines: CartLine[] = [];
            try {
                lines = clean(JSON.parse(old));
            } catch {
                // A damaged old cart is dropped
            }
            if (lines.length) storage.setItem(CART_STORAGE_KEY, JSON.stringify(lines));
        }
        storage.removeItem(LEGACY_KEY);
    } catch {
        // Storage refused (private mode, quota): the old cart stays where it is
    }
};

const copy = (lines: CartLine[]): CartLine[] => lines.map((l) => ({ ...l }));
const bound = (quantity: number): number => Math.min(CART_MAX_QUANTITY, Math.max(1, Math.floor(quantity)));

/** `key`: another storage key (no migration then). `storage: null` keeps the cart in memory */
export const createCart = (options: { key?: string; storage?: StorageLike | null } = {}): Cart => {
    const key = options.key ?? CART_STORAGE_KEY;
    const storage = options.storage === undefined ? defaultStorage() : options.storage;
    if (storage && options.key === undefined) migrate(storage);
    let memory: CartLine[] = [];
    const listeners = new Set<(lines: CartLine[]) => void>();

    const read = (): CartLine[] => {
        if (!storage) return copy(memory);
        try {
            return clean(JSON.parse(storage.getItem(key) || "[]"));
        } catch {
            return [];
        }
    };
    const write = (lines: CartLine[]) => {
        const next = clean(lines);
        if (storage) {
            try {
                if (next.length) storage.setItem(key, JSON.stringify(next));
                else storage.removeItem(key);
            } catch {
                memory = next;
            }
        } else memory = next;
        for (const listener of listeners) listener(copy(next));
    };

    // Another tab changed the cart
    const onStorage = (event: { key: string | null }) => {
        if (event.key !== key) return;
        const lines = read();
        for (const listener of listeners) listener(lines);
    };

    return {
        lines: read,
        count: () => read().reduce((n, l) => n + l.quantity, 0),
        add: (item, quantity = 1) => {
            const target = itemOf(item);
            const lines = read();
            const line = lines.find((l) => sameLine(l, target));
            if (line) line.quantity = Math.min(CART_MAX_QUANTITY, line.quantity + bound(quantity));
            else if (lines.length < CART_MAX_LINES) lines.push({ ...target, quantity: bound(quantity) });
            write(lines);
        },
        set: (item, quantity) => {
            const target = itemOf(item);
            const q = Math.floor(quantity);
            write(q <= 0 ? read().filter((l) => !sameLine(l, target)) : read().map((l) => (sameLine(l, target) ? { ...l, quantity: Math.min(CART_MAX_QUANTITY, q) } : l)));
        },
        remove: (item) => {
            const target = itemOf(item);
            write(read().filter((l) => !sameLine(l, target)));
        },
        clear: () => write([]),
        subscribe: (listener) => {
            listeners.add(listener);
            const target = globalThis as { addEventListener?: (type: string, fn: (e: { key: string | null }) => void) => void; removeEventListener?: (type: string, fn: (e: { key: string | null }) => void) => void };
            if (listeners.size === 1) target.addEventListener?.("storage", onStorage);
            return () => {
                listeners.delete(listener);
                if (!listeners.size) target.removeEventListener?.("storage", onStorage);
            };
        }
    };
};

/** The order id and view token that the payment page appends to the thank-you address */
export const orderFromReturnUrl = (url: string | URL): { order: string; token: string } | null => {
    try {
        const u = typeof url === "string" ? new URL(url, "http://local.invalid") : url;
        const order = u.searchParams.get("order");
        const token = u.searchParams.get("token");
        return order && token && /^pfv_[0-9A-Za-z]{40}$/.test(token) ? { order, token } : null;
    } catch {
        return null;
    }
};

/** An amount in minor units (kuruş, cents) as money in the given language */
export const formatMoney = (minor: number, currency: string, locale = "tr-TR"): string => {
    const value = (Number.isFinite(minor) ? minor : 0) / 100;
    try {
        return new Intl.NumberFormat(locale, { style: "currency", currency }).format(value);
    } catch {
        return `${value.toFixed(2)} ${currency}`;
    }
};

/* ─── Storefront helpers ─── */

/**
 * A product's address on the site: the `paths.product` template (from `store.storefront()`) with `{slug}` filled in,
 * otherwise the address the API worked out (`product.url`). `null` when there is neither
 */
export const productUrl = (paths: { product?: string | null } | string | null | undefined, product: { slug: string; url?: string | null }): string | null => {
    const template = typeof paths === "string" ? paths : paths?.product;
    if (typeof template === "string" && template.startsWith("/") && template.includes("{slug}") && product.slug) {
        return template.split("{slug}").join(encodeURIComponent(product.slug));
    }
    return product.url || null;
};

/**
 * The variant that matches the chosen options (`{ Renk: "Kırmızı", Beden: "M" }`), or `null` while an option is
 * still unchosen or no variant has that combination. A simple product (no options) gives its one variant
 */
export const variantFor = <V extends { options: Record<string, string> }>(
    product: { optionNames: readonly string[]; variants: readonly V[] }, options: Record<string, string | null | undefined> = {}
): V | null => {
    if (!product.optionNames.length) return product.variants.length === 1 ? product.variants[0] ?? null : null;
    const chosen = product.optionNames.map((name) => options[name]);
    if (chosen.some((value) => typeof value !== "string" || value === "")) return null;
    return product.variants.find((v) => product.optionNames.every((name, i) => v.options?.[name] === chosen[i])) ?? null;
};

/** The product's price, or its range when variants differ: `₺100,00` or `₺100,00 – ₺150,00` */
export const priceRange = (product: { price: { minMinor: number; maxMinor: number } }, currency: string, locale = "tr-TR"): string => {
    const { minMinor, maxMinor } = product.price;
    const low = formatMoney(minMinor, currency, locale);
    return maxMinor > minMinor ? `${low} – ${formatMoney(maxMinor, currency, locale)}` : low;
};
