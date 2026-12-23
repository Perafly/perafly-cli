/*
 * Money on the page. Every amount the API sends is an integer in minor units (kuruş, cents): `34900` is ₺349,00. The
 * site only ever prints amounts; it never adds, multiplies or rounds them. Totals, discounts, shipping and tax come
 * from the server (`store.quote`), which is also what checkout charges.
 *
 * No imports from the server side: the browser components use these too.
 */
import { formatMoney } from "@perafly/site";
import { INTL_LOCALE, type Locale } from "./i18n";

/** `34900`, `"TRY"` → "₺349,00" (Turkish) or "TRY 349.00" (English) */
export const money = (minor: number, currency: string, locale: Locale): string => formatMoney(minor, currency, INTL_LOCALE[locale]);

/**
 * `34900` → "349.00": the plain decimal that structured data (JSON-LD `price`) asks for. Built from the integer with
 * integer division, so no floating point touches the amount.
 */
export const decimal = (minor: number): string => {
    const value = Number.isSafeInteger(minor) ? minor : 0;
    const sign = value < 0 ? "-" : "";
    const abs = Math.abs(value);
    return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
};
