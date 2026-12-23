"use client";

/*
 * Checkout: contact details, delivery (an address, or collection when the store offers it), billing, the store's
 * extra fields, the newsletter and the order terms, then "Pay". The store's settings (`storefront.checkout`) decide
 * which of these appear.
 *
 * The total on the button is the last quote's. It goes to the server as `expectedTotalMinor`: if prices changed in
 * the meantime the server places no order (`store_price_changed`), the summary is priced again and the customer
 * confirms the new total. On success the browser goes to the payment page (`paymentUrl`, the store's payment
 * provider), which sends the customer back to /siparis. Card details never touch this site.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useCart } from "@perafly/site/react";
import type { CheckoutInput, StoreAddress, StoreQuote } from "@perafly/site";
import { countryName, deliveryCountries, offeredCountry } from "@/lib/countries";
import { describeFailure, type CheckoutFailure } from "@/lib/errors";
import { CART, CATALOG } from "@/lib/paths";
import { pricedLine, problemText } from "./CartView";
import { rememberPendingOrder, usePrefs } from "./prefs";
import { useShop } from "./StoreProvider";
import { Totals } from "./Totals";
import { useQuote } from "./useQuote";

interface AddressFields {
    name: string;
    line1: string;
    line2: string;
    district: string;
    city: string;
    postalCode: string;
    country: string;
}

/** What every form control gets: its id, and the error marker while the API rejected it */
interface FieldProps {
    id: string;
    "aria-invalid": true | undefined;
    "aria-describedby": string | undefined;
}

const NO_ADDRESS: AddressFields = { name: "", line1: "", line2: "", district: "", city: "", postalCode: "", country: "" };

/** Only the parts that were filled in: the API takes `line1` and `city` as required, the rest as optional */
const address = (a: AddressFields, country: string): StoreAddress => ({
    line1: a.line1.trim(),
    city: a.city.trim(),
    ...(a.name.trim() ? { name: a.name.trim() } : {}),
    ...(a.line2.trim() ? { line2: a.line2.trim() } : {}),
    ...(a.district.trim() ? { district: a.district.trim() } : {}),
    ...(a.postalCode.trim() ? { postalCode: a.postalCode.trim() } : {}),
    country
});

/** The API's field path → the form control's id (`validation_error` names the path) */
const controlFor = (field: string): string | null => {
    const [head, rest] = [field.split(".")[0] ?? "", field.split(".").slice(1).join(".")];
    if (head === "email" || head === "name" || head === "phone" || head === "note" || head === "acceptPolicies") return `co-${head}`;
    if (head === "shippingAddress" && rest) return `co-ship-${rest}`;
    if (head === "billingAddress" && rest) return `co-bill-${rest}`;
    if (head === "extra" && rest) return `co-extra-${rest}`;
    if (head === "shippingOption") return "co-delivery";
    return null;
};

export function CheckoutForm() {
    const { cart, client, storefront, t, locale, money } = useShop();
    const { lines } = useCart(cart);
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);
    const { prefs, ready, update } = usePrefs();
    const settings = storefront?.checkout;
    const countries = deliveryCountries(storefront?.shippingCountries ?? [], settings?.defaultCountry ?? "TR");
    const country = offeredCountry(prefs.country || settings?.defaultCountry || "TR", countries);

    const [contact, setContact] = useState({ email: "", name: "", phone: "" });
    const [quoteEmail, setQuoteEmail] = useState("");
    const [ship, setShip] = useState<AddressFields>(NO_ADDRESS);
    const [billingSame, setBillingSame] = useState(true);
    const [bill, setBill] = useState<AddressFields>(NO_ADDRESS);
    const [note, setNote] = useState("");
    const [extra, setExtra] = useState<Record<string, string | boolean>>({});
    const [marketing, setMarketing] = useState<boolean>(Boolean(settings?.newsletter.enabled && settings.newsletter.checked));
    const [accepted, setAccepted] = useState(false);
    const [sending, setSending] = useState(false);
    const [failure, setFailure] = useState<CheckoutFailure | null>(null);
    const alertRef = useRef<HTMLDivElement>(null);

    const { quote, loading, error, refresh } = useQuote(
        lines,
        { discountCode: prefs.discountCode, country, shippingOption: prefs.shippingOption, email: quoteEmail },
        ready
    );

    useEffect(() => {
        if (failure) alertRef.current?.focus();
    }, [failure]);

    if (!mounted) return <p className="muted">{t.loading}</p>;
    if (!lines.length) {
        return (
            <section className="empty-state">
                <h1>{t.checkout.title}</h1>
                <p className="lead">{t.checkout.emptyCart}</p>
                <p>
                    <Link href={CATALOG} className="button button-primary">
                        {t.cartPage.browse}
                    </Link>
                </p>
            </section>
        );
    }

    const options = quote?.shippingOptions ?? [];
    const chosen = options.find((o) => o.id === quote?.shippingOption) ?? null;
    const needsShipping = quote?.needsShipping ?? true;
    const pickup = chosen?.method === "pickup";
    const askAddress = needsShipping && !pickup;
    const terms = settings?.policies.terms || null;
    const returns = settings?.policies.returns || null;
    const privacy = settings?.policies.privacy || null;
    const quoteFailure = error ? describeFailure(error, t, money, () => null) : null;
    // A typed code that does not apply is not sent: the order goes through without it, as the summary shows
    const discountCode = prefs.discountCode && quote && !quote.discountProblem ? prefs.discountCode : undefined;
    const canPay = Boolean(client && storefront?.ready && quote?.canCheckout) && !loading && !error && !sending;

    const labels: Record<string, string> = {
        "co-email": t.checkout.email,
        "co-name": t.checkout.name,
        "co-phone": t.checkout.phone,
        "co-note": t.checkout.note,
        "co-acceptPolicies": t.checkout.acceptPlain,
        "co-delivery": t.cartPage.delivery,
        "co-ship-line1": t.checkout.line1,
        "co-ship-line2": t.checkout.line2,
        "co-ship-district": t.checkout.district,
        "co-ship-city": t.checkout.city,
        "co-ship-postalCode": t.checkout.postalCode,
        "co-ship-country": t.checkout.country,
        "co-bill-name": t.checkout.billingName,
        "co-bill-line1": t.checkout.line1,
        "co-bill-line2": t.checkout.line2,
        "co-bill-district": t.checkout.district,
        "co-bill-city": t.checkout.city,
        "co-bill-postalCode": t.checkout.postalCode,
        "co-bill-country": t.checkout.country,
        ...Object.fromEntries((settings?.extraFields ?? []).map((f) => [`co-extra-${f.name}`, f.label]))
    };
    const invalid = failure?.field ? controlFor(failure.field) : null;
    const fieldProps = (id: string): FieldProps => ({ id, "aria-invalid": invalid === id || undefined, "aria-describedby": invalid === id ? "co-alert" : undefined });

    const submit = async () => {
        if (!client || !quote || !canPay) return;
        setSending(true);
        setFailure(null);
        const billingAddress = billingSame ? null : address(bill, bill.country || country);
        const extraAnswers = Object.fromEntries(
            (settings?.extraFields ?? []).flatMap((f): [string, string | boolean][] => {
                const value = extra[f.name];
                if (f.type === "checkbox") return [[f.name, value === true]];
                return typeof value === "string" && value.trim() ? [[f.name, value.trim()]] : [];
            })
        );
        const input: CheckoutInput = {
            lines: lines.map((l) => (l.variant ? { product: l.product, variant: l.variant, quantity: l.quantity } : { product: l.product, quantity: l.quantity })),
            email: contact.email.trim(),
            name: contact.name.trim(),
            ...(contact.phone.trim() ? { phone: contact.phone.trim() } : {}),
            ...(askAddress ? { shippingAddress: address(ship, country) } : {}),
            ...(billingAddress ? { billingAddress } : {}),
            ...(needsShipping && quote.shippingOption ? { shippingOption: quote.shippingOption } : {}),
            ...(discountCode ? { discountCode } : {}),
            ...(note.trim() ? { note: note.trim().slice(0, 1000) } : {}),
            ...(Object.keys(extraAnswers).length ? { extra: extraAnswers } : {}),
            ...(settings?.newsletter.enabled ? { acceptsMarketing: marketing } : {}),
            ...(terms ? { acceptPolicies: accepted } : {}),
            locale,
            expectedTotalMinor: quote.totalMinor
        };
        try {
            const result = await client.store.checkout(input);
            rememberPendingOrder({ id: result.order.id, token: result.order.token });
            // The payment page must open as a page of its own, never in a frame
            window.location.assign(result.paymentUrl);
        } catch (failed) {
            const described = describeFailure(failed, t, money, (field) => {
                const id = controlFor(field);
                return id ? labels[id] ?? null : null;
            });
            setFailure(described);
            if (described.requote) refresh();
            setSending(false);
            const id = described.field ? controlFor(described.field) : null;
            if (id) window.setTimeout(() => document.getElementById(id)?.focus(), 0);
        }
    };

    return (
        <div className="checkout">
            <div className="cart-head">
                <h1>{t.checkout.title}</h1>
                <Link href={CART} className="text-link">
                    {t.checkout.backToCart}
                </Link>
            </div>
            <div className="cart-layout">
                <form
                    className="checkout-form"
                    onSubmit={(event) => {
                        event.preventDefault();
                        void submit();
                    }}
                >
                    {!client ? <p className="alert alert-bad">{t.cartPage.noKey}</p> : null}
                    {failure ? (
                        <div className="alert alert-bad" role="alert" id="co-alert" tabIndex={-1} ref={alertRef}>
                            <p className="alert-title">{t.checkout.errorTitle}</p>
                            <p>{failure.message}</p>
                            {failure.lines.length ? (
                                <ul className="alert-list">
                                    {failure.lines.map((p) => {
                                        // `index` is the line's place in the request (the cart); the quote leaves out lines it cannot price
                                        const cartLine = lines[p.index];
                                        const title = cartLine ? pricedLine(quote, cartLine)?.title : null;
                                        return (
                                            <li key={`${p.index}-${p.code}`}>
                                                {title ? `${title}: ` : ""}
                                                {problemText(p, t)}
                                            </li>
                                        );
                                    })}
                                </ul>
                            ) : null}
                            {failure.lines.length || failure.code === "store_discount_invalid" || failure.code === "store_min_subtotal" ? (
                                <Link href={CART} className="text-link">
                                    {t.checkout.editCart}
                                </Link>
                            ) : null}
                            {failure.reference ? <p className="muted">{t.errors.reference(failure.reference)}</p> : null}
                        </div>
                    ) : null}

                    <Section title={t.checkout.contact}>
                        <Field label={t.checkout.email} htmlFor="co-email" hint={t.checkout.emailHint}>
                            <input
                                {...fieldProps("co-email")}
                                className="input"
                                type="email"
                                name="email"
                                autoComplete="email"
                                required
                                maxLength={254}
                                value={contact.email}
                                onChange={(e) => setContact({ ...contact, email: e.target.value })}
                                onBlur={(e) => setQuoteEmail(e.target.validity.valid ? e.target.value.trim() : "")}
                            />
                        </Field>
                        <div className="field-row">
                            <Field label={t.checkout.name} htmlFor="co-name">
                                <input {...fieldProps("co-name")} className="input" name="name" autoComplete="name" required maxLength={120} value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} />
                            </Field>
                            <Field label={t.checkout.phone} htmlFor="co-phone" hint={needsShipping ? t.checkout.phoneHint : undefined} optional>
                                <input {...fieldProps("co-phone")} className="input" type="tel" name="phone" autoComplete="tel" maxLength={40} value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} />
                            </Field>
                        </div>
                    </Section>

                    {needsShipping ? (
                        <Section title={t.checkout.delivery}>
                            <Field label={t.checkout.country} htmlFor="co-ship-country">
                                <select
                                    {...fieldProps("co-ship-country")}
                                    className="input select"
                                    autoComplete="shipping country"
                                    value={country}
                                    onChange={(e) => update({ country: e.target.value, shippingOption: "" })}
                                >
                                    {countries.map((c) => (
                                        <option key={c} value={c}>
                                            {countryName(c, locale)}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            {quote ? (
                                options.length ? (
                                    <fieldset className="choices" id="co-delivery" tabIndex={-1} aria-invalid={invalid === "co-delivery" || undefined}>
                                        <legend className="field-label">{t.cartPage.delivery}</legend>
                                        {options.map((option) => (
                                            <label key={option.id} className="choice">
                                                <input type="radio" name="delivery" value={option.id} checked={quote.shippingOption === option.id} onChange={() => update({ shippingOption: option.id })} />
                                                <span className="choice-name">{option.name}</span>
                                                <span className="choice-price">{option.priceMinor === 0 ? t.cartPage.free : money(option.priceMinor)}</span>
                                            </label>
                                        ))}
                                    </fieldset>
                                ) : (
                                    <p className="field-error">{t.cartPage.noShipping}</p>
                                )
                            ) : (
                                <p className="muted">{t.cartPage.updating}</p>
                            )}

                            {pickup ? (
                                <div className="pickup">
                                    <p className="pickup-title">{t.checkout.pickupTitle(storefront?.pickup.name || chosen?.name || t.checkout.pickupDefault)}</p>
                                    {storefront?.pickup.instructions ? <p className="muted">{storefront.pickup.instructions}</p> : null}
                                </div>
                            ) : (
                                <AddressBlock prefix="co-ship" kind="shipping" value={ship} onChange={setShip} fieldProps={fieldProps} title={t.checkout.address} />
                            )}
                        </Section>
                    ) : null}

                    <Section title={t.checkout.billing}>
                        <label className="check-field">
                            <input type="checkbox" checked={!billingSame} onChange={(e) => setBillingSame(!e.target.checked)} />
                            <span>{t.checkout.billingAdd}</span>
                        </label>
                        {askAddress && billingSame ? <p className="muted field-hint">{t.checkout.billingSame}</p> : null}
                        {!billingSame ? (
                            <>
                                <Field label={t.checkout.billingName} htmlFor="co-bill-name" optional>
                                    <input {...fieldProps("co-bill-name")} className="input" autoComplete="billing organization" maxLength={120} value={bill.name} onChange={(e) => setBill({ ...bill, name: e.target.value })} />
                                </Field>
                                <AddressBlock prefix="co-bill" kind="billing" value={bill} onChange={setBill} fieldProps={fieldProps} countries={countries} fallbackCountry={country} />
                            </>
                        ) : null}
                    </Section>

                    <Section title={t.checkout.extra}>
                        {(settings?.extraFields ?? []).map((f) => {
                            const id = `co-extra-${f.name}`;
                            if (f.type === "checkbox") {
                                return (
                                    <label key={f.name} className="check-field">
                                        <input {...fieldProps(id)} type="checkbox" required={f.required} checked={extra[f.name] === true} onChange={(e) => setExtra({ ...extra, [f.name]: e.target.checked })} />
                                        <span>{f.label}</span>
                                    </label>
                                );
                            }
                            const value = typeof extra[f.name] === "string" ? (extra[f.name] as string) : "";
                            return (
                                <Field key={f.name} label={f.label} htmlFor={id} optional={!f.required}>
                                    {f.type === "textarea" ? (
                                        <textarea {...fieldProps(id)} className="input textarea" rows={3} maxLength={1000} required={f.required} value={value} onChange={(e) => setExtra({ ...extra, [f.name]: e.target.value })} />
                                    ) : f.type === "select" ? (
                                        <select {...fieldProps(id)} className="input select" required={f.required} value={value} onChange={(e) => setExtra({ ...extra, [f.name]: e.target.value })}>
                                            <option value="">—</option>
                                            {(f.options ?? []).map((o) => (
                                                <option key={o} value={o}>
                                                    {o}
                                                </option>
                                            ))}
                                        </select>
                                    ) : (
                                        <input {...fieldProps(id)} className="input" maxLength={200} required={f.required} value={value} onChange={(e) => setExtra({ ...extra, [f.name]: e.target.value })} />
                                    )}
                                </Field>
                            );
                        })}
                        <Field label={t.checkout.note} htmlFor="co-note" hint={t.checkout.noteHint} optional>
                            <textarea {...fieldProps("co-note")} className="input textarea" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
                        </Field>
                    </Section>

                    <div className="consents">
                        {settings?.newsletter.enabled ? (
                            <label className="check-field">
                                <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
                                <span>{settings.newsletter.label || t.checkout.newsletter}</span>
                            </label>
                        ) : null}
                        {terms ? (
                            <label className="check-field">
                                <input {...fieldProps("co-acceptPolicies")} type="checkbox" required checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
                                <span>
                                    {t.checkout.acceptBefore}
                                    <PolicyLink href={terms}>{t.checkout.terms}</PolicyLink>
                                    {returns ? (
                                        <>
                                            {t.checkout.and}
                                            <PolicyLink href={returns}>{t.checkout.returns}</PolicyLink>
                                        </>
                                    ) : null}
                                    {t.checkout.acceptAfter}
                                </span>
                            </label>
                        ) : null}
                        {privacy ? (
                            <p className="muted consents-privacy">
                                {t.checkout.privacy} <PolicyLink href={privacy}>{t.checkout.privacyLink}</PolicyLink>
                            </p>
                        ) : null}
                    </div>

                    <div className="pay">
                        <button type="submit" className="button button-primary button-block button-large" disabled={!canPay} aria-describedby="co-pay-note">
                            {sending ? t.checkout.paying : quote ? t.checkout.pay(money(quote.totalMinor)) : t.cartPage.updating}
                        </button>
                        <p className="summary-secure" id="co-pay-note">
                            {storefront?.cart.reserveMinutes ? `${t.checkout.reserve(storefront.cart.reserveMinutes)} ` : ""}
                            {t.cartPage.secure}
                        </p>
                        {storefront && !storefront.ready ? <p className="alert alert-warn">{t.cartPage.notReady}</p> : null}
                    </div>
                </form>

                <aside className="summary" aria-labelledby="co-summary">
                    <div className="summary-head">
                        <h2 id="co-summary" className="summary-title">
                            {t.checkout.summary}
                        </h2>
                        <Link href={CART} className="text-link">
                            {t.checkout.editCart}
                        </Link>
                    </div>
                    <OrderLines quote={quote} />
                    <div className="summary-totals" aria-live="polite" aria-busy={loading}>
                        {quote ? <Totals quote={quote} /> : null}
                        {loading ? <p className="muted summary-status">{t.cartPage.updating}</p> : null}
                        {quoteFailure ? (
                            <div className="alert alert-bad">
                                <p>{quoteFailure.code === "unknown" ? t.cartPage.quoteFailed : quoteFailure.message}</p>
                                <button type="button" className="text-link" onClick={refresh}>
                                    {t.retry}
                                </button>
                            </div>
                        ) : null}
                        {quote?.problems.length ? (
                            <p className="alert alert-warn">
                                {t.cartPage.fixFirst}{" "}
                                <Link href={CART} className="text-link">
                                    {t.checkout.editCart}
                                </Link>
                            </p>
                        ) : null}
                        {quote && quote.minSubtotalMinor !== null && quote.subtotalMinor < quote.minSubtotalMinor ? <p className="alert alert-warn">{t.cartPage.minSubtotal(money(quote.minSubtotalMinor))}</p> : null}
                        {prefs.discountCode && quote?.discountProblem ? <p className="field-error">{t.cartPage.discountProblem[quote.discountProblem]}</p> : null}
                    </div>
                </aside>
            </div>
        </div>
    );
}

function OrderLines({ quote }: { quote: StoreQuote | null }) {
    const { t, money } = useShop();
    if (!quote) return null;
    return (
        <ul className="mini-lines">
            {quote.lines.map((line, i) => (
                <li key={`${line.product}:${line.variant}:${i}`} className="mini-line">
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
                            {line.quantity} × {money(line.priceMinor)}
                        </span>
                    </span>
                    <span className="mini-line-total">{money(line.totalMinor)}</span>
                    <span className="visually-hidden">{t.product.quantity}: {line.quantity}</span>
                </li>
            ))}
        </ul>
    );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <fieldset className="form-section">
            <legend className="form-section-title">{title}</legend>
            {children}
        </fieldset>
    );
}

function Field({ label, htmlFor, hint, optional = false, children }: { label: string; htmlFor: string; hint?: string; optional?: boolean; children: ReactNode }) {
    const { t } = useShop();
    return (
        <div className="field">
            <label htmlFor={htmlFor} className="field-label">
                {label}
                {optional ? <span className="field-optional"> ({t.optional})</span> : null}
            </label>
            {children}
            {hint ? <p className="field-hint">{hint}</p> : null}
        </div>
    );
}

function AddressBlock({
    prefix,
    kind,
    value,
    onChange,
    fieldProps,
    title,
    countries,
    fallbackCountry
}: {
    prefix: string;
    kind: "shipping" | "billing";
    value: AddressFields;
    onChange: (next: AddressFields) => void;
    fieldProps: (id: string) => FieldProps;
    title?: string;
    /** Billing only: its own country list (the delivery country is chosen above for shipping) */
    countries?: string[];
    fallbackCountry?: string;
}) {
    const { t, locale } = useShop();
    const set = (key: keyof AddressFields) => (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value });
    const ac = (part: string) => `${kind} ${part}`;
    return (
        <div className="address">
            {title ? <p className="address-title">{title}</p> : null}
            <Field label={t.checkout.line1} htmlFor={`${prefix}-line1`} hint={t.checkout.line1Hint}>
                <input {...fieldProps(`${prefix}-line1`)} className="input" autoComplete={ac("address-line1")} required maxLength={200} value={value.line1} onChange={set("line1")} />
            </Field>
            <Field label={t.checkout.line2} htmlFor={`${prefix}-line2`} optional>
                <input {...fieldProps(`${prefix}-line2`)} className="input" autoComplete={ac("address-line2")} maxLength={200} value={value.line2} onChange={set("line2")} />
            </Field>
            <div className="field-row field-row-3">
                <Field label={t.checkout.district} htmlFor={`${prefix}-district`} optional>
                    <input {...fieldProps(`${prefix}-district`)} className="input" autoComplete={ac("address-level2")} maxLength={100} value={value.district} onChange={set("district")} />
                </Field>
                <Field label={t.checkout.city} htmlFor={`${prefix}-city`}>
                    <input {...fieldProps(`${prefix}-city`)} className="input" autoComplete={ac("address-level1")} required maxLength={100} value={value.city} onChange={set("city")} />
                </Field>
                <Field label={t.checkout.postalCode} htmlFor={`${prefix}-postalCode`} optional>
                    <input {...fieldProps(`${prefix}-postalCode`)} className="input" autoComplete={ac("postal-code")} inputMode="numeric" maxLength={20} value={value.postalCode} onChange={set("postalCode")} />
                </Field>
            </div>
            {countries ? (
                <Field label={t.checkout.country} htmlFor={`${prefix}-country`}>
                    <select {...fieldProps(`${prefix}-country`)} className="input select" autoComplete={ac("country")} value={value.country || fallbackCountry || ""} onChange={set("country")}>
                        {countries.map((c) => (
                            <option key={c} value={c}>
                                {countryName(c, locale)}
                            </option>
                        ))}
                    </select>
                </Field>
            ) : null}
        </div>
    );
}

/** A policy is a path on this site or an https address; either opens in a new tab so the form keeps what was typed */
function PolicyLink({ href, children }: { href: string; children: ReactNode }) {
    const safe = href.startsWith("/") && !href.startsWith("//") ? href : /^https:\/\//.test(href) ? href : null;
    if (!safe) return <>{children}</>;
    return (
        <a href={safe} target="_blank" rel="noopener noreferrer" className="text-link">
            {children}
        </a>
    );
}
