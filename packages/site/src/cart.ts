/**
 * The shopping cart in the browser (backend docs/API.md §24.3): product references and quantities, nothing else.
 * Prices are not kept here: the server prices the order from the product records at checkout, so a stale or edited
 * cart cannot change what is charged.
 *
 *     const cart = createCart();              // localStorage when there is one, memory otherwise
 *     cart.add("rec_…");                      // or a product slug
 *     const { paymentUrl } = await perafly.store.checkout({ lines: cart.lines(), ...customer });
 *     location.assign(paymentUrl);            // clear the cart on the thank-you page, once the order is paid
 *
 * No dependencies; works in any framework (`subscribe` for re-rendering).
 */

export interface CartLine { product: string; quantity: number }

export interface Cart {
    lines(): CartLine[];
    /** Total number of items */
    count(): number;
    /** Adds to the line (or opens it); the quantity stays within 1–99 */
    add(product: string, quantity?: number): void;
    /** Sets the line's quantity; 0 removes it */
    set(product: string, quantity: number): void;
    remove(product: string): void;
    clear(): void;
    /** Called after every change, also from another tab; returns the unsubscribe function */
    subscribe(listener: (lines: CartLine[]) => void): () => void;
}

export const CART_MAX_LINES = 50;
export const CART_MAX_QUANTITY = 99;

interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }

const clean = (raw: unknown): CartLine[] => {
    if (!Array.isArray(raw)) return [];
    const out: CartLine[] = [];
    for (const line of raw) {
        if (!line || typeof line !== "object") continue;
        const product = (line as CartLine).product;
        const quantity = (line as CartLine).quantity;
        if (typeof product !== "string" || !product || product.length > 200) continue;
        if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1) continue;
        if (out.some((l) => l.product === product)) continue;
        out.push({ product, quantity: Math.min(CART_MAX_QUANTITY, quantity) });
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

export const createCart = (options: { key?: string; storage?: StorageLike | null } = {}): Cart => {
    const key = options.key ?? "perafly:cart";
    const storage = options.storage === undefined ? defaultStorage() : options.storage;
    let memory: CartLine[] = [];
    const listeners = new Set<(lines: CartLine[]) => void>();

    const read = (): CartLine[] => {
        if (!storage) return memory.map((l) => ({ ...l }));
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
        for (const listener of listeners) listener(next.map((l) => ({ ...l })));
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
        add: (product, quantity = 1) => {
            const lines = read();
            const line = lines.find((l) => l.product === product);
            if (line) line.quantity = Math.min(CART_MAX_QUANTITY, line.quantity + Math.max(1, Math.floor(quantity)));
            else if (lines.length < CART_MAX_LINES) lines.push({ product, quantity: Math.min(CART_MAX_QUANTITY, Math.max(1, Math.floor(quantity))) });
            write(lines);
        },
        set: (product, quantity) => {
            const q = Math.floor(quantity);
            write(q <= 0 ? read().filter((l) => l.product !== product) : read().map((l) => (l.product === product ? { ...l, quantity: Math.min(CART_MAX_QUANTITY, q) } : l)));
        },
        remove: (product) => write(read().filter((l) => l.product !== product)),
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
