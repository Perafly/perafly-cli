/*
 * Delivery countries for the cart and checkout. The store says where it ships (`storefront.shippingCountries`); an
 * empty list means everywhere, and then the customer picks from the list below. Names come from the browser's own
 * `Intl.DisplayNames`, in the site's language.
 */
import { INTL_LOCALE, type Locale } from "./i18n";

/** Offered when the store ships everywhere: Türkiye first, then its neighbours and the usual destinations */
const EVERYWHERE = [
    "TR", "AT", "AZ", "BE", "BG", "CH", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GB", "GE", "GR", "HR", "HU", "IE", "IT", "KZ", "LT", "LU", "LV",
    "MT", "NL", "NO", "PL", "PT", "RO", "SE", "SI", "SK", "UA", "US", "CA", "AE", "SA", "QA", "AU", "JP"
];

const ISO = /^[A-Z]{2}$/;

/** The countries to offer, the store's default first */
export const deliveryCountries = (shippingCountries: readonly string[], defaultCountry: string): string[] => {
    const own = shippingCountries.filter((c) => ISO.test(c));
    const list = own.length ? own : EVERYWHERE;
    const first = ISO.test(defaultCountry) && list.includes(defaultCountry) ? [defaultCountry] : [];
    return [...first, ...list.filter((c) => c !== defaultCountry)];
};

/** The delivery country, kept to the offered list: a stored or default country the list does not have is not used */
export const offeredCountry = (wanted: string, countries: readonly string[]): string => (countries.includes(wanted) ? wanted : countries[0] ?? wanted);

/** `TR` → "Türkiye"; the code itself when the browser has no name for it */
export const countryName = (code: string, locale: Locale): string => {
    try {
        return new Intl.DisplayNames([INTL_LOCALE[locale]], { type: "region" }).of(code) ?? code;
    } catch {
        return code;
    }
};
