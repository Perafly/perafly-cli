"use client";

/*
 * A live price for the cart (`store.quote`): lines at today's prices, problems per line, the discount that applies,
 * the delivery options for the country, tax and the total. Nothing is reserved. The quote is asked again a moment
 * after the cart or a choice changes; an answer that arrives after a newer question is dropped.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { CartLine, StoreQuote, StoreQuoteRequest } from "@perafly/site";
import { useShop } from "./StoreProvider";

export interface QuoteState {
    quote: StoreQuote | null;
    /** A question is on its way */
    loading: boolean;
    /** The last question failed (the error itself; lib/errors.ts says what it means) */
    error: unknown;
    /** Asks again at once, for example after checkout said the prices changed */
    refresh: () => void;
}

const WAIT_MS = 300;

export function useQuote(lines: CartLine[], choices: Omit<StoreQuoteRequest, "lines">, enabled = true): QuoteState {
    const { client } = useShop();
    const [quote, setQuote] = useState<StoreQuote | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const [nonce, setNonce] = useState(0);
    const asked = useRef(0);

    // One string for everything the price depends on, so the effect runs only when one of them really changed
    const key = JSON.stringify({
        lines: lines.map((l) => [l.product, l.variant ?? "", l.quantity]),
        code: choices.discountCode || "",
        country: choices.country || "",
        option: choices.shippingOption || "",
        email: choices.email || ""
    });

    useEffect(() => {
        if (!enabled || !client || !lines.length) {
            setQuote(null);
            setLoading(false);
            setError(null);
            return;
        }
        const id = ++asked.current;
        setLoading(true);
        const timer = window.setTimeout(() => {
            const input: StoreQuoteRequest = {
                lines: lines.map((l) => (l.variant ? { product: l.product, variant: l.variant, quantity: l.quantity } : { product: l.product, quantity: l.quantity })),
                ...(choices.discountCode ? { discountCode: choices.discountCode } : {}),
                ...(choices.country ? { country: choices.country } : {}),
                ...(choices.shippingOption ? { shippingOption: choices.shippingOption } : {}),
                ...(choices.email ? { email: choices.email } : {})
            };
            client.store
                .quote(input)
                .then((answer) => {
                    if (id !== asked.current) return;
                    setQuote(answer);
                    setError(null);
                })
                .catch((failure: unknown) => {
                    if (id !== asked.current) return;
                    setError(failure);
                })
                .finally(() => {
                    if (id === asked.current) setLoading(false);
                });
        }, WAIT_MS);
        return () => window.clearTimeout(timer);
        // `key` stands for `lines` and `choices`
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, client, enabled, nonce]);

    const refresh = useCallback(() => setNonce((n) => n + 1), []);
    return { quote, loading, error, refresh };
}
