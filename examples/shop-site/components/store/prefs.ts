"use client";

/*
 * What the customer chose in the cart and carries to checkout: the discount code, the delivery country and the
 * delivery option. Kept in sessionStorage (this tab, until it closes); never prices, which always come from a fresh
 * quote.
 */
import { useCallback, useEffect, useState } from "react";

export interface CheckoutPrefs {
    discountCode: string;
    country: string;
    /** `shp_…`, `pickup`, or empty: the server picks the cheapest option */
    shippingOption: string;
}

const KEY = "shop:checkout:v1";
const EMPTY: CheckoutPrefs = { discountCode: "", country: "", shippingOption: "" };

const clip = (value: unknown, max: number): string => (typeof value === "string" ? value.slice(0, max) : "");

const read = (): CheckoutPrefs => {
    try {
        const raw = JSON.parse(window.sessionStorage.getItem(KEY) || "{}") as Partial<CheckoutPrefs>;
        return { discountCode: clip(raw.discountCode, 64), country: clip(raw.country, 2), shippingOption: clip(raw.shippingOption, 64) };
    } catch {
        return EMPTY;
    }
};

const write = (prefs: CheckoutPrefs): void => {
    try {
        window.sessionStorage.setItem(KEY, JSON.stringify(prefs));
    } catch {
        // Storage refused (private mode): the choice lasts until the page changes
    }
};

export const clearPrefs = (): void => {
    try {
        window.sessionStorage.removeItem(KEY);
    } catch {
        // Nothing stored
    }
};

/*
 * The order that is waiting for its payment. Checkout notes it just before the browser leaves for the payment page:
 * a customer who comes back without paying arrives at the cart with `?order=ord_…` and no token, and with this note
 * the cart can ask about that order (components/store/CartView.tsx). Only the order's id and its view token, which
 * shows the order without any customer details; this tab only.
 */
export interface PendingOrder {
    id: string;
    token: string;
}

const PENDING_KEY = "shop:pending-order:v1";

export const rememberPendingOrder = (order: PendingOrder): void => {
    try {
        window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(order));
    } catch {
        // Storage refused: the cart then simply does not ask
    }
};

export const pendingOrder = (): PendingOrder | null => {
    try {
        const raw = JSON.parse(window.sessionStorage.getItem(PENDING_KEY) || "null") as Partial<PendingOrder> | null;
        return raw && typeof raw.id === "string" && /^ord_[0-9a-z]{1,40}$/.test(raw.id) && typeof raw.token === "string" && /^pfv_[A-Za-z0-9_-]{1,200}$/.test(raw.token) ? { id: raw.id, token: raw.token } : null;
    } catch {
        return null;
    }
};

export const forgetPendingOrder = (): void => {
    try {
        window.sessionStorage.removeItem(PENDING_KEY);
    } catch {
        // Nothing stored
    }
};

/** The stored choices, and a setter that changes some of them. `ready` is false until they have been read */
export function usePrefs(): { prefs: CheckoutPrefs; ready: boolean; update: (changes: Partial<CheckoutPrefs>) => void } {
    const [prefs, setPrefs] = useState<CheckoutPrefs>(EMPTY);
    const [ready, setReady] = useState(false);
    useEffect(() => {
        setPrefs(read());
        setReady(true);
    }, []);
    const update = useCallback((changes: Partial<CheckoutPrefs>) => {
        setPrefs((current) => {
            const next = { ...current, ...changes };
            write(next);
            return next;
        });
    }, []);
    return { prefs, ready, update };
}
