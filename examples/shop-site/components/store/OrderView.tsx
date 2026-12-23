"use client";

/*
 * The thank-you page. The payment page sends the customer back to /siparis?order=ord_…&token=pfv_…; the token alone
 * shows the order (`store.order`, no credential and no customer details). While the payment is being confirmed the
 * page asks again every few seconds; once the order is paid the cart is emptied. An order that expired or was
 * cancelled keeps the cart, so the customer can try again.
 */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { isPeraflyError, orderFromReturnUrl, type StoreOrderView } from "@perafly/site";
import { INTL_LOCALE } from "@/lib/i18n";
import { money } from "@/lib/money";
import { CART, CATALOG } from "@/lib/paths";
import { clearPrefs, forgetPendingOrder } from "./prefs";
import { useShop } from "./StoreProvider";

const POLL_MS = 3000;
/** After this many tries (about two minutes) the page stops asking and says so */
const POLL_TRIES = 40;

/**
 * Empties the cart once per order. Opening the order's link again later (from the confirmation email) must not empty
 * a cart the customer has filled since
 */
const clearOnce = (order: string, clear: () => void): void => {
    const key = `shop:paid:${order}`;
    try {
        if (window.localStorage.getItem(key)) return;
        window.localStorage.setItem(key, "1");
    } catch {
        // Storage refused: clear anyway, this is the visit right after paying
    }
    clear();
};

type State = { kind: "loading" } | { kind: "missing" } | { kind: "not_found" } | { kind: "failed" } | { kind: "order"; order: StoreOrderView; slow: boolean };

/**
 * Puts what the page says into the tab's title. The page itself is static (app/(site)/siparis/page.tsx), so its title
 * is the neutral `placeholder`; the rest of the title (the shop's name, from the layout) stays as it is
 */
const useTabTitle = (title: string | null, placeholder: string): void => {
    const initial = useRef<string | null>(null);
    useEffect(() => {
        if (!title) return;
        initial.current ??= document.title;
        document.title = initial.current.includes(placeholder) ? initial.current.replace(placeholder, title) : title;
    }, [title, placeholder]);
};

export function OrderView() {
    const { client, cart, t, locale } = useShop();
    const [state, setState] = useState<State>({ kind: "loading" });

    useEffect(() => {
        const ref = orderFromReturnUrl(window.location.href);
        if (!ref || !client) {
            setState({ kind: "missing" });
            return;
        }
        let stopped = false;
        let tries = 0;
        let timer = 0;
        const ask = async () => {
            tries += 1;
            try {
                const order = await client.store.order(ref.order, ref.token);
                if (stopped) return;
                const waiting = order.status === "pending_payment";
                setState({ kind: "order", order, slow: waiting && tries >= POLL_TRIES });
                // Settled one way or the other: the cart has nothing left to ask about this order
                if (!waiting) forgetPendingOrder();
                if (order.paymentStatus !== "pending") {
                    // Paid (or refunded later): this cart has been bought
                    if (order.paymentStatus === "paid" || order.status === "paid" || order.status === "fulfilled") clearOnce(order.id, () => {
                        cart.clear();
                        clearPrefs();
                    });
                    return;
                }
                if (waiting && tries < POLL_TRIES) timer = window.setTimeout(ask, POLL_MS);
            } catch (error) {
                if (stopped) return;
                if (isPeraflyError(error) && error.status === 404) setState({ kind: "not_found" });
                else if (tries < 3) timer = window.setTimeout(ask, POLL_MS);
                else setState({ kind: "failed" });
            }
        };
        void ask();
        return () => {
            stopped = true;
            window.clearTimeout(timer);
        };
    }, [client, cart]);

    useTabTitle(
        state.kind === "order" ? headingFor(state.order, t).title : state.kind === "missing" ? t.order.missingTitle : state.kind === "not_found" ? t.order.notFoundTitle : null,
        t.order.pageTitle
    );

    if (state.kind === "loading") return <p className="muted order-loading">{t.loading}</p>;
    if (state.kind === "missing" || state.kind === "not_found") {
        return (
            <section className="empty-state">
                <h1>{state.kind === "missing" ? t.order.missingTitle : t.order.notFoundTitle}</h1>
                <p>{t.order.missingText}</p>
                <p>
                    <Link href={CATALOG} className="button button-primary">
                        {t.order.backToShop}
                    </Link>
                </p>
            </section>
        );
    }
    if (state.kind === "failed") {
        return (
            <section className="empty-state">
                <h1>{t.order.pending_payment.title}</h1>
                <p className="alert alert-warn">{t.order.loadFailed}</p>
            </section>
        );
    }

    const { order, slow } = state;
    const cash = (minor: number) => money(minor, order.currency, locale);
    const heading = headingFor(order, t);
    const tone = order.status === "pending_payment" ? "wait" : order.status === "cancelled" || order.status === "expired" ? "bad" : "good";
    const pickup = order.shipping?.method === "pickup";
    const date = new Intl.DateTimeFormat(INTL_LOCALE[locale], { dateStyle: "long", timeStyle: "short" }).format(new Date(order.createdAt));
    const tracking = order.fulfillments.filter((f) => f.trackingNumber || f.trackingUrl);
    if (!tracking.length && (order.trackingNumber || order.trackingUrl)) {
        tracking.push({ id: "order", at: order.fulfilledAt ?? order.createdAt, lines: [], carrier: order.carrier, trackingNumber: order.trackingNumber, trackingUrl: order.trackingUrl });
    }

    return (
        <article className="order">
            <header className={`order-head order-${tone}`}>
                <span className="order-mark" aria-hidden="true">
                    {tone === "good" ? (
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="m5 12.5 4.5 4.5L19 7.5" />
                        </svg>
                    ) : tone === "wait" ? (
                        <span className="spinner" />
                    ) : (
                        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                            <path d="M12 7v6M12 16.5v.5" />
                        </svg>
                    )}
                </span>
                <p className="eyebrow">{t.order.number(order.number)}</p>
                <h1 aria-live="polite">{heading.title}</h1>
                <p className="lead">{heading.text}</p>
                {order.status === "paid" && heading === t.order.paid && order.shipping?.method === "shipping" ? <p>{t.order.paidShipped}</p> : null}
                {order.status === "paid" && pickup ? <p>{t.order.paidPickup}</p> : null}
                {order.status === "paid" && !order.shipping ? <p>{t.order.paidService}</p> : null}
                {order.paymentStatus === "partially_refunded" ? <p>{t.order.partiallyRefunded}</p> : null}
                {slow ? <p className="alert alert-warn">{t.order.slow}</p> : null}
            </header>

            {tracking.length ? (
                <section className="order-block" aria-labelledby="order-tracking">
                    <h2 id="order-tracking">{t.order.tracking}</h2>
                    {tracking.map((f) => (
                        <dl key={f.id} className="facts">
                            {f.carrier ? (
                                <div>
                                    <dt>{t.order.carrier}</dt>
                                    <dd>{f.carrier}</dd>
                                </div>
                            ) : null}
                            {f.trackingNumber ? (
                                <div>
                                    <dt>{t.order.trackingNumber}</dt>
                                    <dd>{f.trackingNumber}</dd>
                                </div>
                            ) : null}
                            {f.trackingUrl && /^https?:\/\//.test(f.trackingUrl) ? (
                                <div>
                                    <dt className="visually-hidden">{t.order.track}</dt>
                                    <dd>
                                        <a href={f.trackingUrl} target="_blank" rel="noopener noreferrer" className="text-link">
                                            {t.order.track}
                                        </a>
                                    </dd>
                                </div>
                            ) : null}
                        </dl>
                    ))}
                </section>
            ) : null}

            <section className="order-block" aria-labelledby="order-items">
                <h2 id="order-items">{t.order.items}</h2>
                <ul className="mini-lines">
                    {order.lines.map((line, i) => (
                        <li key={`${line.product}:${line.variant ?? ""}:${i}`} className="mini-line">
                            <span className="mini-line-image">
                                {line.image ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={line.image} alt="" width={64} height={64} loading="lazy" decoding="async" />
                                ) : null}
                                <span className="mini-line-qty" aria-hidden="true">
                                    {line.quantity}
                                </span>
                            </span>
                            <span className="mini-line-body">
                                <span className="mini-line-title">{line.title}</span>
                                <span className="mini-line-meta">
                                    {line.variantLabel ? `${line.variantLabel} · ` : ""}
                                    {line.quantity} × {cash(line.priceMinor)}
                                </span>
                            </span>
                            <span className="mini-line-total">{cash(line.totalMinor)}</span>
                        </li>
                    ))}
                </ul>
                <dl className="totals">
                    <div className="totals-row">
                        <dt>{t.cartPage.subtotal}</dt>
                        <dd>{cash(order.subtotalMinor)}</dd>
                    </div>
                    {order.discountMinor > 0 ? (
                        <div className="totals-row totals-discount">
                            <dt>
                                {t.cartPage.discount}
                                {order.discount?.code ? <span className="totals-note"> ({order.discount.code})</span> : null}
                            </dt>
                            <dd>−{cash(order.discountMinor)}</dd>
                        </div>
                    ) : null}
                    {order.shipping ? (
                        <div className="totals-row">
                            <dt>
                                {pickup ? t.cartPage.pickupLine : t.cartPage.shipping}
                                <span className="totals-note"> · {order.shipping.name}</span>
                            </dt>
                            <dd>{order.shippingMinor === 0 ? t.cartPage.free : cash(order.shippingMinor)}</dd>
                        </div>
                    ) : null}
                    {order.taxMinor > 0 && !order.taxIncluded ? (
                        <div className="totals-row">
                            <dt>{t.cartPage.taxLine}</dt>
                            <dd>{cash(order.taxMinor)}</dd>
                        </div>
                    ) : null}
                    <div className="totals-row totals-total">
                        <dt>{t.cartPage.total}</dt>
                        <dd>{cash(order.totalMinor)}</dd>
                    </div>
                    {order.taxMinor > 0 && order.taxIncluded ? (
                        <div className="totals-row totals-tax">
                            <dt>{t.cartPage.taxIncludedLine}</dt>
                            <dd>{cash(order.taxMinor)}</dd>
                        </div>
                    ) : null}
                    {order.refundedMinor > 0 ? (
                        <div className="totals-row">
                            <dt>{t.order.refundedAmount}</dt>
                            <dd>−{cash(order.refundedMinor)}</dd>
                        </div>
                    ) : null}
                </dl>
            </section>

            <section className="order-block" aria-label={t.order.delivery}>
                <dl className="facts">
                    <div>
                        <dt>{t.order.createdAt}</dt>
                        <dd>{date}</dd>
                    </div>
                    {order.shipping ? (
                        <div>
                            <dt>{t.order.delivery}</dt>
                            <dd>
                                {order.shipping.name}
                                {order.shipping.instructions ? <span className="muted block">{order.shipping.instructions}</span> : null}
                            </dd>
                        </div>
                    ) : null}
                </dl>
            </section>

            <p className="order-actions">
                {order.status === "expired" || order.status === "cancelled" ? (
                    <Link href={CART} className="button button-primary">
                        {t.order.backToCart}
                    </Link>
                ) : null}
                <Link href={CATALOG} className={order.status === "expired" || order.status === "cancelled" ? "button button-secondary" : "button button-primary"}>
                    {t.order.backToShop}
                </Link>
            </p>
        </article>
    );
}

const headingFor = (order: StoreOrderView, t: ReturnType<typeof useShop>["t"]): { title: string; text: string } => {
    switch (order.status) {
        case "pending_payment":
            return t.order.pending_payment;
        case "paid":
            return order.fulfillmentStatus === "partial" ? t.order.partial : t.order.paid;
        case "fulfilled":
            return order.fulfillmentStatus === "partial" ? t.order.partial : t.order.fulfilled;
        case "cancelled":
            return t.order.cancelled;
        case "expired":
            return t.order.expired;
        case "refunded":
            return t.order.refunded;
        default:
            return t.order.paid;
    }
};
