/*
 * Mağaza ayarları formlarının saf yarısı: formdan gelen yazılar → API'nin ayar grupları (backend app/v1/openapiStore.ts
 * `StoreSettingsInput`). Her sayfa yalnız kendi grubunu gönderir ve gönderilen grup bütünüyle değişir; bu yüzden liste
 * düzenleyen işlemler (gönderim seçeneği, ek alan, ürün alanı) var olan listeyi alır, tek ögeyi değiştirip listenin
 * tamamını verir (`upsert`, `removeAt`).
 *
 * Girdilerin adları API'deki yollarıdır (`business.name`, `paths.product`); satırlı girdiler sıra numarası taşır
 * (`rateCountry.2`). Burada yalnız biçim denetlenir; asıl doğrulama API'nindir ve onun hatası alanın yanında gösterilir
 * (../../../actions/storeSettings.ts). Tutarlar ana birimle gelir, kuruşa `minorFromMajor` çevirir: kayan noktalı
 * sayıyla hesap yapılmaz. Oranlar baz puandır (2000 = %20).
 *
 * İçinde React, Next.js ve Perafly istemcisi yoktur: türler SDK'nınkilerin (`StoreSettingsInput`…) yapısal eşidir.
 * Testleri ./forms.test.ts'tedir.
 */
import { bpsFromPercent, integerFrom, isSitePath, isStoreCurrency, minorFromMajor, type StoreCurrencyCode } from "../../lib/store";
import { countryFrom } from "./countries";

/** Formun okunan yanı (`FormData` buna uyar) */
export interface FormReader {
    get(name: string): unknown;
}

/** Bir girdinin neden kabul edilmediği; cümlesi işlemdedir */
export type Problem =
    | "currency"
    | "email"
    | "integer"
    | "orderNumber"
    | "amount"
    | "percent"
    | "path"
    | "pathTemplate"
    | "link"
    | "country"
    | "required"
    | "fieldName"
    | "nameTaken"
    | "options"
    | "tiers"
    | "reserve"
    | "threshold"
    | "kind"
    | "type"
    | "tooMany"
    | "moneyMax"
    | "missing";

export type Parsed<T> = { ok: true; value: T } | { ok: false; field: string; problem: Problem };

const ok = <T>(value: T): Parsed<T> => ({ ok: true, value });
const bad = (field: string, problem: Problem): { ok: false; field: string; problem: Problem } => ({ ok: false, field, problem });

/** Formdaki yazı, kırpılmış; yoksa boş dize */
export const textOf = (form: FormReader, name: string): string => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
};

/** Onay kutusu işaretli mi */
export const isOn = (form: FormReader, name: string): boolean => {
    const value = form.get(name);
    return typeof value === "string" && value !== "" && value !== "off" && value !== "false";
};

/** Boşsa `null` */
const optional = (value: string): string | null => (value === "" ? null : value);

/** E-posta: boşluksuz, bir `@`, noktalı alan adı (API daha sıkı denetler) */
export const isEmail = (value: string): boolean => value.length <= 320 && /^[^\s@<>"',;:\\]+@[^\s@<>"',;:\\]+\.[^\s@<>"',;:\\]{2,}$/.test(value);

/** Sitedeki yol; API `#` ve `\` de kabul etmez */
export const isStorePath = (value: string): boolean => isSitePath(value) && !/[\\#]/.test(value);

/** `{slug}`'ı bir kez taşıyan site yolu: `/urun/{slug}` */
export const isPathTemplate = (value: string): boolean => value.split("{slug}").length === 2 && isStorePath(value.replace("{slug}", "x"));

/** Politika bağlantısının üst sınırı (API: site yolu ya da `https` adresi, ≤ 2048) */
export const POLICY_LINK_MAX = 2048;

/** `https` adresi: boşluksuz, sunucusu olan, en çok 2048 karakter (kargo takibinin 500 sınırı burada geçmez) */
const isHttpsAddress = (value: string): boolean => {
    if (value.length > POLICY_LINK_MAX || /\s/.test(value) || !/^https:\/\/[^/]/i.test(value)) return false;
    try {
        const url = new URL(value);
        return url.protocol === "https:" && Boolean(url.host);
    } catch {
        return false;
    }
};

/** Politika bağlantısı: site yolu ya da https adresi */
export const isPolicyLink = (value: string): boolean => isStorePath(value) || isHttpsAddress(value);

/** Tutar alanlarının üst sınırı, küçük birimle (backend docs/API.md §24 `MONEY_MAX`) */
export const MONEY_MAX = 1_000_000_000;

/** Tutar üst sınırı aşıyor mu (`minorFromMajor` dokuz haneli ana birim kabul eder: kuruşta 1e11'e kadar) */
const overMax = (minor: number | null | undefined): boolean => typeof minor === "number" && minor > MONEY_MAX;

/** Seçim listesinin seçenekleri: satır başına bir tane, kırpılmış, tekrarsız */
export const optionsFrom = (input: string): string[] => {
    const out: string[] = [];
    for (const line of input.split(/\r?\n/)) {
        const option = line.trim();
        if (option && !out.includes(option)) out.push(option);
    }
    return out;
};

/** Alan adı (veri katmanının kuralı): küçük harfle başlar, harf, rakam ve `_`; en çok 64 karakter */
export const FIELD_NAME = /^[a-z][a-zA-Z0-9_]{0,63}$/;

const FOLD: Record<string, string> = { ç: "c", ğ: "g", ı: "i", İ: "i", ö: "o", ş: "s", ü: "u", Ç: "c", Ğ: "g", Ö: "o", Ş: "s", Ü: "u" };

/** Etiketten alan adı: "Hediye notu" → `hediyeNotu`; harf yoksa `field` */
export const fieldNameFrom = (label: string): string => {
    const words = [...label]
        .map((letter) => FOLD[letter] ?? letter)
        .join("")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .split(/[^A-Za-z0-9]+/)
        .filter(Boolean);
    const joined = words.map((word, index) => (index === 0 ? word.toLowerCase() : word[0].toUpperCase() + word.slice(1).toLowerCase())).join("");
    const name = joined.replace(/^[^a-z]+/, "").slice(0, 64);
    return FIELD_NAME.test(name) ? name : "field";
};

/* ─── Liste düzenleme ─── */

/**
 * Listede bir ögeyi değiştirir ya da sona ekler. `original`: düzenlenen ögenin anahtarı (yeni ögede yok). Aynı anahtar
 * başka bir ögede varsa `nameTaken`; düzenlenen öge artık yoksa (bu arada silindi) `missing`.
 */
export const upsert = <T>(list: readonly T[], keyOf: (item: T) => string | undefined, original: string | null, item: T, keyField = "name"): Parsed<{ list: T[]; index: number }> => {
    const key = keyOf(item);
    const at = original === null ? -1 : list.findIndex((entry) => keyOf(entry) === original);
    if (original !== null && at < 0) return bad(keyField, "missing");
    if (key !== undefined && list.some((entry, index) => index !== at && keyOf(entry) === key)) return bad(keyField, "nameTaken");
    const next = [...list];
    if (at < 0) next.push(item);
    else next[at] = item;
    return ok({ list: next, index: at < 0 ? next.length - 1 : at });
};

/** Anahtarı verilen ögeyi çıkarır; yoksa `missing` */
export const removeAt = <T>(list: readonly T[], keyOf: (item: T) => string | undefined, key: string): Parsed<T[]> => {
    const at = list.findIndex((entry) => keyOf(entry) === key);
    return at < 0 ? bad("key", "missing") : ok(list.filter((_, index) => index !== at));
};

/* ─── İşletme bilgileri ─── */

export interface GeneralInput {
    currency: StoreCurrencyCode;
    business: { name: string | null; email: string | null; phone: string | null; address: string | null; taxId: string | null };
    orderEmail: string | null;
    nextOrderNumber?: number;
    paths: { product: string; category: string };
    successPath: string;
    cancelPath: string;
}

/** İşletme bilgileri sayfası. `nextOrderNumber` yalnız değiştiyse gönderilir (geri gidemez) */
export const parseGeneral = (form: FormReader, current: { nextOrderNumber: number }): Parsed<GeneralInput> => {
    const currency = textOf(form, "currency");
    if (!isStoreCurrency(currency)) return bad("currency", "currency");
    const business = {
        name: optional(textOf(form, "business.name")),
        email: optional(textOf(form, "business.email").toLowerCase()),
        phone: optional(textOf(form, "business.phone")),
        address: optional(textOf(form, "business.address")),
        taxId: optional(textOf(form, "business.taxId")),
    };
    if (business.email !== null && !isEmail(business.email)) return bad("business.email", "email");
    const orderEmail = optional(textOf(form, "orderEmail").toLowerCase());
    if (orderEmail !== null && !isEmail(orderEmail)) return bad("orderEmail", "email");
    const number = integerFrom(textOf(form, "nextOrderNumber"), 1, 2_000_000_000);
    if (number === undefined) return bad("nextOrderNumber", "integer");
    if (number !== null && number < current.nextOrderNumber) return bad("nextOrderNumber", "orderNumber");
    const product = textOf(form, "paths.product");
    if (!isPathTemplate(product)) return bad("paths.product", "pathTemplate");
    const category = textOf(form, "paths.category");
    if (!isPathTemplate(category)) return bad("paths.category", "pathTemplate");
    const successPath = textOf(form, "successPath");
    if (!isStorePath(successPath)) return bad("successPath", "path");
    const cancelPath = textOf(form, "cancelPath");
    if (!isStorePath(cancelPath)) return bad("cancelPath", "path");
    return ok({
        currency,
        business,
        orderEmail,
        ...(number !== null && number !== current.nextOrderNumber ? { nextOrderNumber: number } : {}),
        paths: { product, category },
        successPath,
        cancelPath,
    });
};

/* ─── Ödeme adımı ─── */

export interface ExtraFieldInput {
    name: string;
    label: string;
    type: "text" | "textarea" | "checkbox" | "select";
    required: boolean;
    options: string[];
}

export interface CheckoutInput {
    minSubtotalMinor: number | null;
    defaultCountry: string;
    policies: { returns: string | null; terms: string | null; privacy: string | null };
    extraFields: ExtraFieldInput[];
    newsletter: { enabled: boolean; label: string | null; checked: boolean };
}

export const POLICY_KEYS = ["returns", "terms", "privacy"] as const;

/** Ödeme adımının ana formu; ek alanlar kendi penceresinde düzenlenir, burada var olanlar olduğu gibi kalır */
export const parseCheckout = (form: FormReader, extraFields: readonly ExtraFieldInput[]): Parsed<CheckoutInput> => {
    let minSubtotalMinor: number | null = null;
    if (isOn(form, "minEnabled")) {
        const min = minorFromMajor(textOf(form, "minSubtotal"));
        if (min === undefined) return bad("minSubtotal", "amount");
        if (min === null) return bad("minSubtotal", "required");
        if (overMax(min)) return bad("minSubtotal", "moneyMax");
        minSubtotalMinor = min;
    }
    const defaultCountry = countryFrom(textOf(form, "defaultCountry"));
    if (!defaultCountry) return bad("defaultCountry", "country");
    const policies = { returns: null, terms: null, privacy: null } as CheckoutInput["policies"];
    for (const key of POLICY_KEYS) {
        const link = textOf(form, `policies.${key}`);
        if (link && !isPolicyLink(link)) return bad(`policies.${key}`, "link");
        policies[key] = optional(link);
    }
    return ok({
        minSubtotalMinor,
        defaultCountry,
        policies,
        extraFields: [...extraFields],
        newsletter: { enabled: isOn(form, "newsletter.enabled"), label: optional(textOf(form, "newsletter.label")), checked: isOn(form, "newsletter.checked") },
    });
};

export const EXTRA_FIELD_TYPES = ["text", "textarea", "checkbox", "select"] as const;
export const EXTRA_FIELDS_MAX = 10;

const isExtraType = (value: string): value is ExtraFieldInput["type"] => (EXTRA_FIELD_TYPES as readonly string[]).includes(value);

/**
 * Ödeme adımının bir ek alanı. Yeni alanın adı yazılmadıysa etiketten türetilir; var olan alanın adı değişmez
 * (siparişlerdeki yanıtlar o adla durur): `original` onun adıdır.
 */
export const parseExtraField = (form: FormReader, original: string | null): Parsed<ExtraFieldInput> => {
    const label = textOf(form, "label");
    if (!label) return bad("label", "required");
    const name = original ?? (textOf(form, "name") || fieldNameFrom(label));
    if (!FIELD_NAME.test(name)) return bad("name", "fieldName");
    const type = textOf(form, "type");
    if (!isExtraType(type)) return bad("type", "type");
    const options = type === "select" ? optionsFrom(textOf(form, "options")) : [];
    if (type === "select" && (options.length < 1 || options.length > 50 || options.some((option) => option.length > 100))) return bad("options", "options");
    return ok({ name, label, type, required: isOn(form, "required"), options });
};

/* ─── Gönderim ─── */

export interface ShippingOptionInput {
    id?: string;
    name: string;
    kind: "flat" | "weight" | "free";
    flatMinor?: number;
    perItemMinor?: number;
    weightTiers?: { upToGrams: number | null; priceMinor: number }[];
    freeAboveMinor?: number | null;
    countries?: string[];
    enabled?: boolean;
}

export const SHIPPING_KINDS = ["flat", "weight", "free"] as const;
export const SHIPPING_OPTIONS_MAX = 20;
export const WEIGHT_TIERS_MAX = 20;

/** Ağırlık dilimlerinin satır sayısı: var olanlar ve boş üç satır (JavaScript'siz de dilim eklenebilsin) */
export const tierRows = (count: number): number => Math.min(WEIGHT_TIERS_MAX, count + 3);

const isShippingKind = (value: string): value is ShippingOptionInput["kind"] => (SHIPPING_KINDS as readonly string[]).includes(value);

/** Bir gönderim seçeneğinde en çok bu kadar ülke (API: `countries` en çok 250) */
export const COUNTRIES_MAX = 250;

/**
 * Ülke kodları (etiket girdisi: "TR, DE"); bilinmeyen kod `null`. Ürün etiketlerinin 50 sınırı burada geçmez: girdi
 * kendisi bölünür, tekrar eden kod bir kez kalır (sınırı `parseShippingOption` denetler).
 */
export const countriesFrom = (input: string): string[] | null => {
    const out: string[] = [];
    for (const part of input.split(/[,\n]/)) {
        const tag = part.trim();
        if (!tag) continue;
        const code = countryFrom(tag);
        if (!code) return null;
        if (!out.includes(code)) out.push(code);
    }
    return out;
};

/** Bir gönderim seçeneği. `id` var olanı düzenler; yoksa yeni seçenektir (kimliği API verir) */
export const parseShippingOption = (form: FormReader): Parsed<ShippingOptionInput> => {
    const id = textOf(form, "id");
    const name = textOf(form, "name");
    if (!name) return bad("name", "required");
    const kind = textOf(form, "kind");
    if (!isShippingKind(kind)) return bad("kind", "kind");
    const option: ShippingOptionInput = { ...(id ? { id } : {}), name, kind, flatMinor: 0, perItemMinor: 0, weightTiers: [] };
    if (kind === "flat") {
        const flat = minorFromMajor(textOf(form, "flat"));
        if (flat === undefined) return bad("flat", "amount");
        const perItem = minorFromMajor(textOf(form, "perItem"));
        if (perItem === undefined) return bad("perItem", "amount");
        if (overMax(flat)) return bad("flat", "moneyMax");
        if (overMax(perItem)) return bad("perItem", "moneyMax");
        option.flatMinor = flat ?? 0;
        option.perItemMinor = perItem ?? 0;
    }
    if (kind === "weight") {
        const rows = integerFrom(textOf(form, "tiers"), 0, WEIGHT_TIERS_MAX) ?? 0;
        const tiers: { upToGrams: number | null; priceMinor: number }[] = [];
        for (let row = 0; row < rows; row++) {
            const upToText = textOf(form, `tierUpTo.${row}`);
            const priceText = textOf(form, `tierPrice.${row}`);
            if (!upToText && !priceText) continue;
            const upTo = integerFrom(upToText, 1, 100_000_000);
            if (upTo === undefined) return bad(`tierUpTo.${row}`, "integer");
            const price = minorFromMajor(priceText);
            if (price === undefined) return bad(`tierPrice.${row}`, "amount");
            if (price === null) return bad(`tierPrice.${row}`, "required");
            if (overMax(price)) return bad(`tierPrice.${row}`, "moneyMax");
            if (tiers.some((tier) => tier.upToGrams === upTo)) return bad(`tierUpTo.${row}`, "tiers");
            tiers.push({ upToGrams: upTo, priceMinor: price });
        }
        if (!tiers.length) return bad("tierPrice.0", "tiers");
        option.weightTiers = tiers;
    }
    if (kind !== "free") {
        const freeAbove = minorFromMajor(textOf(form, "freeAbove"));
        if (freeAbove === undefined) return bad("freeAbove", "amount");
        if (overMax(freeAbove)) return bad("freeAbove", "moneyMax");
        option.freeAboveMinor = freeAbove;
    } else option.freeAboveMinor = null;
    const countries = countriesFrom(textOf(form, "countries"));
    if (countries === null) return bad("countries", "country");
    if (countries.length > COUNTRIES_MAX) return bad("countries", "tooMany");
    option.countries = countries;
    option.enabled = isOn(form, "enabled");
    return ok(option);
};

/**
 * Gönderilen seçeneğin ağırlık dilimlerinin formdaki satırları: API'deki `weightTiers[k]` formun `tierRows[k]`. satırıdır
 * (boş satırlar atlanır; API'nin dilim hatası doğru satırda gösterilsin). `parseShippingOption`'ın kabul ettiği formda
 * geçerlidir.
 */
export const shippingTierRows = (form: FormReader): number[] => {
    if (textOf(form, "kind") !== "weight") return [];
    const rows = integerFrom(textOf(form, "tiers"), 0, WEIGHT_TIERS_MAX) ?? 0;
    const out: number[] = [];
    for (let row = 0; row < rows; row++) if (textOf(form, `tierUpTo.${row}`) || textOf(form, `tierPrice.${row}`)) out.push(row);
    return out;
};

export interface PickupInput {
    enabled: boolean;
    name: string | null;
    instructions: string | null;
}

/** Mağazadan teslim; açıkken adı gerekir (müşteri ödeme adımında onu seçer) */
export const parsePickup = (form: FormReader): Parsed<PickupInput> => {
    const enabled = isOn(form, "pickup.enabled");
    const name = optional(textOf(form, "pickup.name"));
    if (enabled && !name) return bad("pickup.name", "required");
    return ok({ enabled, name, instructions: optional(textOf(form, "pickup.instructions")) });
};

/* ─── Vergiler ─── */

export interface TaxInput {
    included: boolean;
    defaultRateBps: number;
    rates: { country: string; rateBps: number; name: string | null }[];
    shippingTaxed: boolean;
}

export const TAX_RATES_MAX = 60;

/** Ülke oranlarının satır sayısı: var olanlar ve boş üç satır */
export const rateRows = (count: number): number => Math.min(TAX_RATES_MAX, count + 3);

/**
 * Vergiler. Ülkesi boş satır atlanır (oranı kaldırmanın yolu budur). `rows[i]`: API'deki `rates[i]`'nin formdaki satırı
 * (API'nin hatası doğru satırda gösterilsin).
 */
export const parseTaxes = (form: FormReader): Parsed<TaxInput & { rows: number[] }> => {
    const mode = textOf(form, "included");
    if (mode !== "included" && mode !== "added") return bad("included", "required");
    const rate = bpsFromPercent(textOf(form, "defaultRate"));
    if (rate === undefined) return bad("defaultRate", "percent");
    const count = integerFrom(textOf(form, "rates"), 0, TAX_RATES_MAX) ?? 0;
    const rates: TaxInput["rates"] = [];
    const rows: number[] = [];
    for (let row = 0; row < count; row++) {
        const countryText = textOf(form, `rateCountry.${row}`);
        const percentText = textOf(form, `ratePercent.${row}`);
        const name = optional(textOf(form, `rateName.${row}`));
        if (!countryText) {
            if (percentText || name) return bad(`rateCountry.${row}`, "country");
            continue;
        }
        const country = countryFrom(countryText);
        if (!country) return bad(`rateCountry.${row}`, "country");
        if (rates.some((entry) => entry.country === country)) return bad(`rateCountry.${row}`, "nameTaken");
        const bps = bpsFromPercent(percentText);
        if (bps === undefined) return bad(`ratePercent.${row}`, "percent");
        if (bps === null) return bad(`ratePercent.${row}`, "required");
        rates.push({ country, rateBps: bps, name });
        rows.push(row);
    }
    return ok({ included: mode === "included", defaultRateBps: rate ?? 0, rates, shippingTaxed: isOn(form, "shippingTaxed"), rows });
};

/* ─── Sepet ve azalan stok ─── */

export interface CartInput {
    skipCart: boolean;
    confirmation: "mini" | "button";
    continuePath: string;
    reserveMinutes: number;
}

export const RESERVE_MIN = 10;
export const RESERVE_MAX = 120;

export const parseCart = (form: FormReader): Parsed<CartInput> => {
    const confirmation = textOf(form, "confirmation");
    if (confirmation !== "mini" && confirmation !== "button") return bad("confirmation", "required");
    const continuePath = textOf(form, "continuePath") || "/";
    if (!isStorePath(continuePath)) return bad("continuePath", "path");
    const minutes = integerFrom(textOf(form, "reserveMinutes"), RESERVE_MIN, RESERVE_MAX);
    if (minutes === undefined || minutes === null) return bad("reserveMinutes", "reserve");
    return ok({ skipCart: isOn(form, "skipCart"), confirmation, continuePath, reserveMinutes: minutes });
};

export interface LowStockInput {
    enabled: boolean;
    threshold: number;
    email: string | null;
}

export const parseLowStock = (form: FormReader): Parsed<LowStockInput> => {
    const threshold = integerFrom(textOf(form, "threshold"), 1, 1_000_000);
    if (threshold === undefined || threshold === null) return bad("threshold", "threshold");
    const email = optional(textOf(form, "email").toLowerCase());
    if (email !== null && !isEmail(email)) return bad("email", "email");
    return ok({ enabled: isOn(form, "enabled"), threshold, email });
};

/* ─── Ürün alanları ─── */

/** Ürün alanı: veri katmanının alan tanımı ve `public` (SDK `StoreProductField`) */
export interface ProductFieldInput {
    name: string;
    type: string;
    label?: string;
    help?: string;
    required: boolean;
    options?: string[];
    public?: boolean;
    [setting: string]: unknown;
}

/** Panelde yeni ürün alanı olarak seçilebilen türler; öteki türler (liste, nesne…) CLI ya da API'den gelir ve korunur */
export const PRODUCT_FIELD_TYPES = ["text", "richtext", "number", "boolean", "date", "select", "image", "link"] as const;
export const PRODUCT_FIELDS_MAX = 30;

/**
 * Bir ürün alanı. Yeni alanda ad (yazılmadıysa etiketten) ve tür formdan gelir; var olan alanın (`existing`) adı ve
 * türü değişmez (API türün değişmesini reddeder), türe özgü öteki ayarları (en çok uzunluk, alt alanlar…) korunur.
 */
export const parseProductField = (form: FormReader, existing: ProductFieldInput | null): Parsed<ProductFieldInput> => {
    const label = textOf(form, "label");
    if (!label) return bad("label", "required");
    const help = textOf(form, "help");
    const name = existing ? existing.name : textOf(form, "name") || fieldNameFrom(label);
    if (!FIELD_NAME.test(name)) return bad("name", "fieldName");
    const type = existing ? existing.type : textOf(form, "type");
    if (!existing && !(PRODUCT_FIELD_TYPES as readonly string[]).includes(type)) return bad("type", "type");
    const field: ProductFieldInput = { ...(existing ?? {}), name, type, label, required: isOn(form, "required") };
    if (help) field.help = help;
    else delete field.help;
    if (type === "select") {
        const options = optionsFrom(textOf(form, "options"));
        if (options.length < 1 || options.length > 100 || options.some((option) => option.length > 100)) return bad("options", "options");
        field.options = options;
    }
    if (isOn(form, "public")) delete field.public;
    else field.public = false;
    return ok(field);
};
