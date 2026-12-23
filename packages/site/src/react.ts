"use client";

import { useEffect, useState } from "react";
import type { Cart, CartLine } from "./cart";
import { connectStudio, type StudioOptions } from "./studio";

/**
 * Lets Studio edit the page visually. Render it once, in the root layout:
 *
 * ```tsx
 * import { PeraflyBridge } from "@perafly/site/react";
 * <body>{children}<PeraflyBridge /></body>
 * ```
 *
 * Outside Studio's frame it renders nothing and loads nothing.
 */
export function PeraflyBridge({ studioOrigin }: StudioOptions): null {
    // Origins never contain a space: one string keeps the effect stable when an array literal is passed
    const origins = Array.isArray(studioOrigin) ? studioOrigin.join(" ") : studioOrigin;
    useEffect(() => connectStudio({ studioOrigin: origins?.split(" ") }), [origins]);
    return null;
}

/**
 * The cart's lines in a component, kept current (also across tabs). The first render is empty, as on the server:
 * the stored cart appears after hydration, so the markup never mismatches.
 *
 * ```tsx
 * const cart = createCart();          // once, at module level
 * const { lines, count, add, set, remove } = useCart(cart);
 * add({ product: product.id, variant: variant.id });   // or add(product.id) for a simple product
 * set({ product: line.product, variant: line.variant }, 3);
 * ```
 */
export function useCart(cart: Cart): { lines: CartLine[]; count: number; add: Cart["add"]; set: Cart["set"]; remove: Cart["remove"]; clear: Cart["clear"] } {
    const [lines, setLines] = useState<CartLine[]>([]);
    useEffect(() => {
        setLines(cart.lines());
        return cart.subscribe(setLines);
    }, [cart]);
    return { lines, count: lines.reduce((n: number, l: CartLine) => n + l.quantity, 0), add: cart.add, set: cart.set, remove: cart.remove, clear: cart.clear };
}

export type { StudioOptions };
