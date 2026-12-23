"use client";

/* The cart in the header: a link with the number of items, kept current across tabs */
import Link from "next/link";
import { useCart } from "@perafly/site/react";
import { CART } from "@/lib/paths";
import { useShop } from "./StoreProvider";

export function CartLink() {
    const { cart, t } = useShop();
    const { count } = useCart(cart);
    return (
        <Link href={CART} className="cart-link" aria-label={t.cartLink(count)}>
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 8h14l-1.2 11.1a2 2 0 0 1-2 1.9H8.2a2 2 0 0 1-2-1.9L5 8Z" />
                <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
            </svg>
            <span className="cart-link-label" aria-hidden="true">
                {t.cart}
            </span>
            {count ? (
                <span className="cart-count" aria-hidden="true">
                    {count > 99 ? "99+" : count}
                </span>
            ) : null}
        </Link>
    );
}
