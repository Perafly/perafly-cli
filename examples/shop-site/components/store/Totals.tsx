"use client";

/*
 * The money part of the cart and checkout summaries, exactly as the server priced it (`StoreQuote`): subtotal,
 * discount, shipping, tax and total. Nothing is added up here.
 */
import type { StoreQuote } from "@perafly/site";
import { useShop } from "./StoreProvider";

/**
 * `estimate`: the cart page, before any address. The quote's `country` is only an estimate there; at checkout the
 * server takes the tax country from the delivery address (docs/API.md §24.4), so the total is marked as estimated.
 */
export function Totals({ quote, estimate = false }: { quote: StoreQuote; estimate?: boolean }) {
    const { t, money } = useShop();
    const chosen = quote.shippingOptions.find((o) => o.id === quote.shippingOption) ?? null;
    return (
        <>
            <dl className="totals">
                <div className="totals-row">
                    <dt>{t.cartPage.subtotal}</dt>
                    <dd>{money(quote.subtotalMinor)}</dd>
                </div>
                {quote.discount && quote.discount.amountMinor > 0 ? (
                    <div className="totals-row totals-discount">
                        <dt>
                            {t.cartPage.discount}
                            <span className="totals-note">{quote.discount.code ? ` (${quote.discount.code})` : ` · ${quote.discount.name}`}</span>
                        </dt>
                        <dd>−{money(quote.discount.amountMinor)}</dd>
                    </div>
                ) : null}
                {quote.needsShipping ? (
                    <div className="totals-row">
                        <dt>
                            {chosen?.method === "pickup" ? t.cartPage.pickupLine : t.cartPage.shipping}
                            {chosen ? <span className="totals-note"> · {chosen.name}</span> : null}
                        </dt>
                        <dd>{chosen || quote.shippingOption ? (quote.shippingMinor === 0 ? t.cartPage.free : money(quote.shippingMinor)) : t.cartPage.shippingLater}</dd>
                    </div>
                ) : null}
                {quote.taxMinor > 0 && !quote.taxIncluded ? (
                    <div className="totals-row">
                        <dt>{t.cartPage.taxLine}</dt>
                        <dd>{money(quote.taxMinor)}</dd>
                    </div>
                ) : null}
                <div className="totals-row totals-total">
                    <dt>{estimate ? t.cartPage.estimatedTotal : t.cartPage.total}</dt>
                    <dd>{money(quote.totalMinor)}</dd>
                </div>
                {quote.taxMinor > 0 && quote.taxIncluded ? (
                    <div className="totals-row totals-tax">
                        <dt>{t.cartPage.taxIncludedLine}</dt>
                        <dd>{money(quote.taxMinor)}</dd>
                    </div>
                ) : null}
            </dl>
            {estimate ? <p className="muted summary-status">{t.cartPage.estimateNote}</p> : null}
        </>
    );
}
