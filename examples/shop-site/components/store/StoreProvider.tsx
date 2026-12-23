"use client";

/*
 * The store in the browser: one Perafly client with the publishable key, one cart, the storefront settings and the
 * site's language. app/(site)/layout.tsx renders it once around the shop's pages; the cart, product and checkout
 * components read it with `useShop()`.
 *
 * The publishable key (`pfp_…`) is not a secret: it can read the catalogue, price a cart and place an order, and that
 * is all. The secret key never reaches this file; the layout passes only the publishable one, and the SDK refuses a
 * secret key in a browser anyway.
 */
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { createCart, createClient, type Cart, type PeraflyClient, type Storefront } from "@perafly/site";
import { messages, type Locale, type Messages } from "@/lib/i18n";
import { money } from "@/lib/money";

export interface Shop {
    /** `null` when the site has no publishable key: the cart still works, prices and checkout do not */
    client: PeraflyClient | null;
    cart: Cart;
    /** `null` while the store is not open */
    storefront: Storefront | null;
    locale: Locale;
    t: Messages;
    /** An amount in the store's currency */
    money: (minor: number) => string;
}

let shared: Cart | null = null;

/**
 * The cart, created once. On the server it lives in memory and stays empty (nothing renders cart lines there: `useCart`
 * shows them after hydration); in the browser it is kept in localStorage under `perafly:cart:v2`.
 */
const theCart = (): Cart => (shared ??= createCart(typeof window === "undefined" ? { storage: null } : {}));

const ShopContext = createContext<Shop | null>(null);

export function StoreProvider({
    project,
    publishableKey,
    baseUrl,
    storefront,
    locale,
    children
}: {
    project: string | null;
    publishableKey: string | null;
    baseUrl: string | null;
    storefront: Storefront | null;
    locale: Locale;
    children: ReactNode;
}) {
    const value = useMemo<Shop>(() => {
        const client = project && publishableKey?.startsWith("pfp_") ? createClient({ project, key: publishableKey, ...(baseUrl ? { baseUrl } : {}) }) : null;
        const currency = storefront?.currency || "TRY";
        return { client, cart: theCart(), storefront, locale, t: messages(locale), money: (minor: number) => money(minor, currency, locale) };
    }, [project, publishableKey, baseUrl, storefront, locale]);
    return <ShopContext value={value}>{children}</ShopContext>;
}

export function useShop(): Shop {
    const shop = useContext(ShopContext);
    if (!shop) throw new Error("useShop() is used outside <StoreProvider>");
    return shop;
}
