"use client";

/*
 * The cart page. Lines are the cart's references (product and variant, quantity), priced live by `store.quote`: names,
 * pictures, prices, problems per line, the discount, delivery options for the chosen country, tax and the total all
 * come from the server. The customer's choices (code, country, delivery option) are carried to checkout.
 *
 * The cart is also the store's `cancelPath`: a customer who leaves the payment page without paying comes back here
 * with `?order=ord_…`. The cart says so, and asks about that order once (see `unpaid` below).
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useCart } from "@perafly/site/react";
import { CART_MAX_QUANTITY, type CartLine, type StoreLineProblem, type StoreQuote } from "@perafly/site";
import { countryName, deliveryCountries, offeredCountry } from "@/lib/countries";
import { describeFailure } from "@/lib/errors";
import { CATALOG, CHECKOUT, ORDER, productHref } from "@/lib/paths";
import { forgetPendingOrder, pendingOrder, usePrefs } from "./prefs";
import { QuantityStepper } from "./QuantityStepper";
import { useShop } from "./StoreProvider";
import { Totals } from "./Totals";
import { useQuote } from "./useQuote";

type QuoteLine = StoreQuote["lines"][number];

/** The priced line for a cart line: same product, and the same variant when the cart line names one */
export const pricedLine = (quote: StoreQuote | null, line: CartLine): QuoteLine | null =>
    quote?.lines.find((q) => q.product === line.product && (!line.variant || q.variant === line.variant)) ?? null;

export function CartView() {
    const shop = useShop();
    const { cart, client, storefront, t, locale, money } = shop;
    const { lines, set, remove, clear } = useCart(cart);
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);
    const { prefs, ready, update } = usePrefs();
    const countries = deliveryCountries(storefront?.shippingCountries ?? [], storefront?.checkout.defaultCountry ?? "TR");
    const country = offeredCountry(prefs.country || storefront?.checkout.defaultCountry || "TR", countries);
    const { quote, loading, error, refresh } = useQuote(lines, { discountCode: prefs.discountCode, country, shippingOption: prefs.shippingOption }, ready);
    const [code, setCode] = useState("");
    useEffect(() => setCode(prefs.discountCode), [prefs.discountCode]);

    // Back from the payment page without paying. Asking about the order makes the API check the payment itself, so an
    // order whose payment was cancelled gives its stock and its discount use back at once, not when its time is up.
    // An order that was paid after all goes to its own page.
    const [unpaid, setUnpaid] = useState(false);
    useEffect(() => {
        const returned = new URLSearchParams(window.location.search).get("order");
        if (!returned) return;
        setUnpaid(true);
        const pending = pendingOrder();
        if (!client || !pending || pending.id !== returned) return;
        let stopped = false;
        client.store
            .order(pending.id, pending.token)
            .then((order) => {
                if (stopped) return;
                if (order.paymentStatus === "paid" || order.status === "paid" || order.status === "fulfilled") {
                    window.location.replace(`${ORDER}?order=${encodeURIComponent(pending.id)}&token=${encodeURIComponent(pending.token)}`);
                    return;
                }
                if (order.status !== "pending_payment") {
                    forgetPendingOrder();
                    refresh();
                }
            })
            .catch(() => {
                // The cart works without this answer; the order's stock is then released when its time is up
            });
        return () => {
            stopped = true;
        };
    }, [client, refresh]);

    // A delivery option that the new country does not have is dropped; the server then picks the cheapest one
    useEffect(() => {
        if (quote && prefs.shippingOption && !quote.shippingOptions.some((o) => o.id === prefs.shippingOption)) update({ shippingOption: "" });
    }, [quote, prefs.shippingOption, update]);

    if (!mounted) return <p className="muted cart-loading">{t.loading}</p>;

    if (!lines.length) {
        return (
            <section className="empty-state">
                <h1>{t.cartPage.title}</h1>
                <p className="lead">{t.cartPage.empty}</p>
                <p>{t.cartPage.emptyHint}</p>
                <p>
                    <Link href={storefront?.cart.continuePath || CATALOG} className="button button-primary">
                        {t.cartPage.browse}
                    </Link>
                </p>
            </section>
        );
    }

    const failure = error ? describeFailure(error, t, money, () => null) : null;
    const problems = quote?.problems ?? failure?.lines ?? [];
    // For delivery to an address the tax is fixed at checkout from the address's country: here it is an estimate
    const chosenOption = quote?.shippingOptions.find((o) => o.id === quote.shippingOption) ?? null;
    const estimate = Boolean(quote?.needsShipping && chosenOption?.method !== "pickup" && !quote?.taxIncluded && (quote?.taxMinor ?? 0) > 0);
    const ok = Boolean(quote?.canCheckout) && !loading && !error && Boolean(storefront?.ready);

    return (
        <div className="cart">
            <div className="cart-head">
                <h1>{t.cartPage.title}</h1>
                <Link href={storefront?.cart.continuePath || CATALOG} className="text-link">
                    {t.cartPage.keepShopping}
                </Link>
            </div>
            {unpaid ? (
                <p className="alert alert-warn cart-notice" role="status">
                    {t.cartPage.unpaid}
                </p>
            ) : null}
            <div className="cart-layout">
                <section aria-labelledby="cart-items" className="cart-items">
                    <h2 id="cart-items" className="visually-hidden">
                        {t.cartPage.items}
                    </h2>
                    {!client ? <p className="alert alert-bad">{t.cartPage.noKey}</p> : null}
                    <ul className="lines">
                        {lines.map((line, index) => (
                            <Line
                                key={`${line.product}:${line.variant ?? ""}`}
                                line={line}
                                priced={pricedLine(quote, line)}
                                problem={problems.find((p) => p.index === index) ?? null}
                                productQuantity={lines.reduce((sum, l) => (l.product === line.product ? sum + l.quantity : sum), 0)}
                                pending={!quote && !error}
                                onQuantity={(quantity) => set({ product: line.product, variant: line.variant }, quantity)}
                                onRemove={() => remove({ product: line.product, variant: line.variant })}
                            />
                        ))}
                    </ul>
                    <button type="button" className="text-link cart-clear" onClick={() => clear()}>
                        {t.cartPage.clear}
                    </button>
                </section>

                <aside className="summary" aria-labelledby="summary-title">
                    <h2 id="summary-title" className="summary-title">
                        {t.cartPage.summary}
                    </h2>

                    <form
                        className="code-form"
                        onSubmit={(event) => {
                            event.preventDefault();
                            update({ discountCode: code.trim().slice(0, 64) });
                        }}
                    >
                        <label htmlFor="discount-code" className="field-label">
                            {t.cartPage.code}
                        </label>
                        <div className="code-row">
                            <input
                                id="discount-code"
                                className="input"
                                // Shown in capitals by CSS. A code is not Turkish text: without this a Turkish page
                                // would show a typed "i" as "İ", while the API compares it as "I".
                                lang="en"
                                value={code}
                                onChange={(event) => setCode(event.target.value)}
                                placeholder={t.cartPage.codePlaceholder}
                                autoComplete="off"
                                autoCapitalize="characters"
                                spellCheck={false}
                                aria-invalid={Boolean(prefs.discountCode && quote?.discountProblem) || undefined}
                                aria-describedby="discount-status"
                            />
                            <button type="submit" className="button button-secondary" disabled={!code.trim() || code.trim() === prefs.discountCode}>
                                {t.cartPage.applyCode}
                            </button>
                        </div>
                        <div id="discount-status" aria-live="polite">
                            <DiscountStatus quote={quote} typed={prefs.discountCode} onRemove={() => update({ discountCode: "" })} />
                        </div>
                    </form>

                    {quote?.needsShipping !== false ? (
                        <div className="delivery">
                            <label htmlFor="cart-country" className="field-label">
                                {t.cartPage.country}
                            </label>
                            <select id="cart-country" className="input select" value={country} onChange={(event) => update({ country: event.target.value, shippingOption: "" })}>
                                {countries.map((c) => (
                                    <option key={c} value={c}>
                                        {countryName(c, locale)}
                                    </option>
                                ))}
                            </select>
                            {quote ? (
                                quote.shippingOptions.length ? (
                                    <fieldset className="choices">
                                        <legend className="field-label">{t.cartPage.delivery}</legend>
                                        {quote.shippingOptions.map((option) => (
                                            <label key={option.id} className="choice">
                                                <input
                                                    type="radio"
                                                    name="cart-delivery"
                                                    value={option.id}
                                                    checked={quote.shippingOption === option.id}
                                                    onChange={() => update({ shippingOption: option.id })}
                                                />
                                                <span className="choice-name">{option.name}</span>
                                                <span className="choice-price">{option.priceMinor === 0 ? t.cartPage.free : money(option.priceMinor)}</span>
                                            </label>
                                        ))}
                                    </fieldset>
                                ) : (
                                    <p className="field-error">{t.cartPage.noShipping}</p>
                                )
                            ) : null}
                        </div>
                    ) : null}

                    <div className="summary-totals" aria-live="polite" aria-busy={loading}>
                        {quote ? <Totals quote={quote} estimate={estimate} /> : null}
                        {loading ? <p className="muted summary-status">{t.cartPage.updating}</p> : null}
                        {failure ? (
                            <div className="alert alert-bad" role="alert">
                                <p>{failure.code === "unknown" ? t.cartPage.quoteFailed : failure.message}</p>
                                <button type="button" className="text-link" onClick={refresh}>
                                    {t.retry}
                                </button>
                            </div>
                        ) : null}
                        {quote && quote.minSubtotalMinor !== null && quote.subtotalMinor < quote.minSubtotalMinor ? (
                            <p className="alert alert-warn">{t.cartPage.minSubtotal(money(quote.minSubtotalMinor))}</p>
                        ) : null}
                        {quote && quote.problems.length ? <p className="alert alert-warn">{t.cartPage.fixFirst}</p> : null}
                        {storefront && !storefront.ready ? <p className="alert alert-warn">{t.cartPage.notReady}</p> : null}
                    </div>

                    {ok ? (
                        <Link href={CHECKOUT} className="button button-primary button-block">
                            {t.cartPage.toCheckout}
                        </Link>
                    ) : (
                        <button type="button" className="button button-primary button-block" disabled>
                            {t.cartPage.toCheckout}
                        </button>
                    )}
                    <p className="summary-secure">{t.cartPage.secure}</p>
                </aside>
            </div>
        </div>
    );
}

function DiscountStatus({ quote, typed, onRemove }: { quote: StoreQuote | null; typed: string; onRemove: () => void }) {
    const { t } = useShop();
    if (!quote) return null;
    const applied = quote.discount;
    const problem = typed && quote.discountProblem ? t.cartPage.discountProblem[quote.discountProblem] : null;
    return (
        <>
            {applied ? (
                <p className="field-ok">
                    {applied.automatic ? t.cartPage.automatic(applied.name) : t.cartPage.codeApplied(applied.name)}
                    {applied.freeShipping ? ` ${t.cartPage.freeShippingDiscount}` : null}
                </p>
            ) : null}
            {problem ? <p className="field-error">{problem}</p> : null}
            {typed ? (
                <button type="button" className="text-link" onClick={onRemove}>
                    {t.cartPage.removeCode}
                </button>
            ) : null}
        </>
    );
}

function Line({
    line,
    priced,
    problem,
    productQuantity,
    pending,
    onQuantity,
    onRemove
}: {
    line: CartLine;
    priced: QuoteLine | null;
    problem: StoreLineProblem | null;
    /** This product's quantity over all its cart lines: `quantity_limit` counts every variant together */
    productQuantity: number;
    pending: boolean;
    onQuantity: (quantity: number) => void;
    onRemove: () => void;
}) {
    const { t, money } = useShop();
    const name = priced?.title ?? (pending ? t.loading : t.cartPage.unknownProduct);
    const problemId = `line-problem-${line.product}-${line.variant ?? "x"}`;
    const fix = problem && (problem.code === "out_of_stock" || problem.code === "quantity_limit") ? fixedQuantity(problem, line.quantity, productQuantity) : null;
    return (
        <li className={`line${problem ? " line-problem" : ""}`}>
            <div className="line-image">
                {priced?.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={priced.image} alt="" width={160} height={160} loading="lazy" decoding="async" />
                ) : (
                    <span className="line-image-empty" aria-hidden="true" />
                )}
            </div>
            <div className="line-body">
                <p className="line-title">
                    {priced ? <Link href={productHref(line.product)}>{name}</Link> : name}
                </p>
                {priced?.variantLabel ? <p className="line-variant">{priced.variantLabel}</p> : null}
                {priced ? (
                    <p className="line-unit">
                        {priced.compareAtMinor && priced.compareAtMinor > priced.priceMinor ? (
                            <>
                                <s className="price-was">{money(priced.compareAtMinor)}</s>{" "}
                            </>
                        ) : null}
                        {t.cartPage.each(money(priced.priceMinor))}
                    </p>
                ) : null}
                {problem ? (
                    <div className="line-alert" id={problemId} role="alert">
                        <p>{problemText(problem, t)}</p>
                        {fix ? (
                            <button type="button" className="text-link" onClick={() => onQuantity(fix)}>
                                {t.cartPage.setTo(fix)}
                            </button>
                        ) : null}
                        {problem.code === "variant_required" ? (
                            <Link href={productHref(line.product)} className="text-link">
                                {t.cartPage.viewProduct}
                            </Link>
                        ) : null}
                    </div>
                ) : null}
                <div className="line-controls">
                    <QuantityStepper value={line.quantity} max={CART_MAX_QUANTITY} onChange={onQuantity} label={t.cartPage.quantityOf(priced?.title ?? t.cartPage.unknownProduct)} describedBy={problem ? problemId : undefined} />
                    <button type="button" className="text-link line-remove" onClick={onRemove} aria-label={t.cartPage.removeNamed(priced?.title ?? t.cartPage.unknownProduct)}>
                        {t.cartPage.remove}
                    </button>
                </div>
            </div>
            <p className="line-total">{priced ? money(priced.totalMinor) : null}</p>
        </li>
    );
}

/**
 * The quantity for this line that would clear the problem, when there is one (never 0: that is "remove").
 * `quantity_limit` is about the product's total over all its variants (`productQuantity`), reported on its first line:
 * this line takes up the difference.
 */
const fixedQuantity = (problem: StoreLineProblem, quantity: number, productQuantity: number): number | null => {
    if (problem.code === "out_of_stock") return problem.available && problem.available > 0 && problem.available < quantity ? problem.available : null;
    const others = Math.max(0, productQuantity - quantity);
    if (problem.max && productQuantity > problem.max) return problem.max - others >= 1 ? problem.max - others : null;
    if (problem.min && productQuantity < problem.min) return problem.min - others <= CART_MAX_QUANTITY ? problem.min - others : null;
    return null;
};

export const problemText = (problem: StoreLineProblem, t: ReturnType<typeof useShop>["t"]): string => {
    switch (problem.code) {
        case "unavailable":
            return t.cartPage.problems.unavailable;
        case "variant_required":
            return t.cartPage.problems.variant_required;
        case "out_of_stock":
            return t.cartPage.problems.out_of_stock(problem.available ?? 0);
        case "quantity_limit":
            return t.cartPage.problems.quantity_limit(problem.min ?? null, problem.max ?? null);
        default:
            return t.cartPage.problems.unavailable;
    }
};
