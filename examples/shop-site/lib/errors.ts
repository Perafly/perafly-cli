/*
 * What a failed quote or checkout says to the customer. Every store error the API can answer a quote or a checkout
 * with (backend docs/API.md §24) has a sentence here, in the site's language; the problem's extras fill it in (the
 * stock left, the server's new total, the minimum order).
 *
 * Pure: no React, no network. The browser components call it with the error `store.quote` or `store.checkout` threw.
 */
import { isPeraflyError, type StoreLineProblem } from "@perafly/site";
import type { Messages } from "./i18n";

export interface CheckoutFailure {
    /** The sentence to show */
    message: string;
    /** Support reference (`requestId`) when the API sent one and the failure is not the customer's to fix */
    reference: string | null;
    /** Problems per cart line, by position in the request (`store_cart_invalid`, `store_out_of_stock`, `store_product_unavailable`) */
    lines: StoreLineProblem[];
    /** The rejected field (`validation_error`): `email`, `shippingAddress.city`, `extra.giftNote`… */
    field: string | null;
    /** Ask for a fresh quote before trying again (prices, stock or the cart changed) */
    requote: boolean;
    code: string;
}

const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const text = (value: unknown): string | null => (typeof value === "string" && value ? value : null);

const lineProblems = (value: unknown): StoreLineProblem[] =>
    Array.isArray(value) ? value.filter((p): p is StoreLineProblem => Boolean(p) && typeof p === "object" && typeof (p as StoreLineProblem).index === "number") : [];

/**
 * `error` → what to tell the customer. `money(minor)` prints an amount in the store's currency; `label(field)` names a
 * form field in the site's language (or `null` when the field is not on the form).
 */
export const describeFailure = (error: unknown, t: Messages, money: (minor: number) => string, label: (field: string) => string | null): CheckoutFailure => {
    const base: CheckoutFailure = { message: t.errors.unknown, reference: null, lines: [], field: null, requote: false, code: "unknown" };
    if (!isPeraflyError(error)) return base;
    const p = error.problem;
    const at = { ...base, code: error.code };
    switch (error.code) {
        case "store_not_set_up":
            return { ...at, message: t.errors.store_not_set_up };
        case "store_importing":
            return { ...at, message: t.errors.store_importing(num(p.retryAfterSeconds) ?? error.retryAfter ?? null) };
        case "store_payments_not_configured":
            return { ...at, message: t.errors.store_payments_not_configured };
        case "store_payment_unavailable":
            return { ...at, message: t.errors.store_payment_unavailable };
        case "store_payment_key_invalid":
            return { ...at, message: t.errors.store_payment_key_invalid, reference: error.requestId ?? null };
        case "store_cart_invalid":
            return { ...at, message: t.errors.store_cart_invalid, lines: lineProblems(p.errors), requote: true };
        case "store_out_of_stock":
            return { ...at, message: t.errors.store_out_of_stock(num(p.available)), lines: lineProblems(p.errors), requote: true };
        case "store_product_unavailable":
            return { ...at, message: t.errors.store_product_unavailable, lines: lineProblems(p.errors), requote: true };
        case "store_discount_invalid": {
            const reason = text(p.reason);
            const sentence = reason && reason in t.cartPage.discountProblem ? t.cartPage.discountProblem[reason as keyof Messages["cartPage"]["discountProblem"]] : null;
            // The reason sentence ends with a full stop; the error sentence adds its own
            return { ...at, message: t.errors.store_discount_invalid(sentence ? sentence.replace(/\.$/, "").replace(/^./, (c) => c.toLocaleLowerCase()) : null), field: "discountCode", requote: true };
        }
        case "store_min_subtotal": {
            const min = num(p.minSubtotalMinor);
            return { ...at, message: t.errors.store_min_subtotal(min === null ? null : money(min)), requote: true };
        }
        case "store_shipping_unavailable":
            return { ...at, message: t.errors.store_shipping_unavailable, field: "shippingOption", requote: true };
        case "store_price_changed": {
            const total = num(p.totalMinor);
            return { ...at, message: t.errors.store_price_changed(total === null ? null : money(total)), requote: true };
        }
        case "validation_error": {
            const field = error.field ?? null;
            return { ...at, message: t.errors.validation_error(field ? label(field) : null), field };
        }
        case "network_error":
            return { ...at, message: t.errors.network_error };
        default:
            if (error.status === 429) return { ...at, message: t.errors.rate_limited(error.retryAfter ?? null) };
            return { ...at, reference: error.requestId ?? null };
    }
};
