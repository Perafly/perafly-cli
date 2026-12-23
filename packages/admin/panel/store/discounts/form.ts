/*
 * İndirim düzenleyicisinin formu → API'nin gövdesi (`StoreDiscountInput`, backend app/v1/openapiStore.ts). Formdaki
 * adlar ./DiscountEditor.tsx'teki girdilerdir; işlem (../../../actions/storeDiscounts.ts `saveDiscount`) bunu çağırır ve
 * hatanın cümlesini kendi dilinde yazar. Kurallar API'ninkilerdir (yüzde 1–100 tamsayı, tutar kuruşla en az 1, kodda
 * boşluk yok, bitiş başlangıçtan sonra); API yine de denetler, bu yalnız kişiye hatayı alanın yanında erken söyler.
 *
 * Tutarlar ana birimle yazılır ve tamsayı kuruşa çevrilir (`minorFromMajor`); kayan noktalı sayıyla hesap yapılmaz.
 * Tarihler arayüzün saat dilimindeki duvar saatidir (`datetime-local`), API'ye ISO 8601 gider.
 *
 * Saf modüldür (React, Next.js ve istemci yok); testleri ./form.test.ts'tedir.
 */
import { integerFrom, isoFromLocalInput, minorFromMajor } from "../../lib/store";

/** Formun alan adları: düzenleyici ve işlem aynı adları kullanır */
export const DISCOUNT_FIELDS = {
    name: "name",
    how: "how",
    code: "code",
    kind: "kind",
    percent: "percent",
    amount: "amount",
    scope: "scope",
    productIds: "productIds",
    categoryIds: "categoryIds",
    minSubtotal: "minSubtotal",
    usageLimit: "usageLimit",
    oncePerCustomer: "oncePerCustomer",
    startsAt: "startsAt",
    endsAt: "endsAt",
    enabled: "enabled",
} as const;

/** API'nin sınırları (backend app/src/store/discounts.ts) */
export const DISCOUNT_LIMITS = { name: 120, code: 64, products: 200, categories: 50, money: 1_000_000_000, usage: 1_000_000_000 } as const;

export type DiscountKindValue = "percent" | "amount" | "free_shipping";
export type DiscountScopeValue = "order" | "products" | "categories";

export interface DiscountBody {
    name: string;
    code: string | null;
    automatic: boolean;
    kind: DiscountKindValue;
    value: number;
    scope: { type: DiscountScopeValue; productIds: string[]; categoryIds: string[] };
    minSubtotalMinor: number | null;
    usageLimit: number | null;
    oncePerCustomer: boolean;
    startsAt: string | null;
    endsAt: string | null;
    enabled: boolean;
}

/** Hatanın türü; cümlesini çağıran yazar */
export type DiscountProblemKey =
    | "name"
    | "code"
    | "percent"
    | "amount"
    | "products"
    | "categories"
    | "tooManyProducts"
    | "tooManyCategories"
    | "minSubtotal"
    | "usageLimit"
    | "startsAt"
    | "endsAt"
    | "endsBeforeStart";

export type DiscountParse = { ok: true; body: DiscountBody } | { ok: false; field: string; problem: DiscountProblemKey };

/** Formu okuyan iki işlev: tek değer (kırpılmış; yoksa "") ve tekrar eden ad */
export interface FormReader {
    get(name: string): string;
    all(name: string): string[];
}

const KINDS: readonly DiscountKindValue[] = ["percent", "amount", "free_shipping"];
const SCOPES: readonly DiscountScopeValue[] = ["order", "products", "categories"];
const CONTROL = /[\u0000-\u001f\u007f]/;

const isOn = (value: string): boolean => value !== "" && value !== "off" && value !== "false";

/** Bir önekin kimlikleri (`prd_…`, `cat_…`): tekrarsız, biçimi bozuk olan atlanır */
export const idsWithPrefix = (values: readonly string[], prefix: "prd" | "cat"): string[] => {
    const pattern = new RegExp(`^${prefix}_[A-Za-z0-9]{1,60}$`);
    const seen = new Set<string>();
    for (const raw of values) {
        const id = raw.trim();
        if (pattern.test(id)) seen.add(id);
    }
    return [...seen];
};

/** İndirim kodu: kırpılmış; boşluk ya da denetim karakteri taşımaz, en çok 64 karakter. Geçersizse `null` */
export const discountCodeFrom = (input: string): string | null => {
    const code = input.trim();
    if (!code || code.length > DISCOUNT_LIMITS.code || /\s/.test(code) || CONTROL.test(code)) return null;
    return code;
};

/** Formun indirimi. `timeZone`: tarih girdilerinin saat dilimi */
export const discountFromForm = (form: FormReader, timeZone: string): DiscountParse => {
    const F = DISCOUNT_FIELDS;
    const problem = (field: string, key: DiscountProblemKey): DiscountParse => ({ ok: false, field, problem: key });

    const name = form.get(F.name).replace(/\s+/g, " ");
    if (!name || name.length > DISCOUNT_LIMITS.name || CONTROL.test(name)) return problem(F.name, "name");

    const automatic = form.get(F.how) === "automatic";
    let code: string | null = null;
    if (!automatic) {
        code = discountCodeFrom(form.get(F.code));
        if (!code) return problem(F.code, "code");
    }

    const kindInput = form.get(F.kind);
    const kind: DiscountKindValue = (KINDS as readonly string[]).includes(kindInput) ? (kindInput as DiscountKindValue) : "percent";
    let value = 0;
    if (kind === "percent") {
        const percent = integerFrom(form.get(F.percent).replace(/^%\s*|\s*%$/g, ""), 1, 100);
        if (typeof percent !== "number") return problem(F.percent, "percent");
        value = percent;
    } else if (kind === "amount") {
        const minor = minorFromMajor(form.get(F.amount));
        if (typeof minor !== "number" || minor < 1 || minor > DISCOUNT_LIMITS.money) return problem(F.amount, "amount");
        value = minor;
    }

    const scopeInput = form.get(F.scope);
    const type: DiscountScopeValue = (SCOPES as readonly string[]).includes(scopeInput) ? (scopeInput as DiscountScopeValue) : "order";
    const productIds = type === "products" ? idsWithPrefix(form.all(F.productIds), "prd") : [];
    const categoryIds = type === "categories" ? idsWithPrefix(form.all(F.categoryIds), "cat") : [];
    if (type === "products" && !productIds.length) return problem(F.productIds, "products");
    if (type === "products" && productIds.length > DISCOUNT_LIMITS.products) return problem(F.productIds, "tooManyProducts");
    if (type === "categories" && !categoryIds.length) return problem(F.categoryIds, "categories");
    if (type === "categories" && categoryIds.length > DISCOUNT_LIMITS.categories) return problem(F.categoryIds, "tooManyCategories");

    const minSubtotalMinor = minorFromMajor(form.get(F.minSubtotal));
    if (minSubtotalMinor === undefined || (minSubtotalMinor !== null && minSubtotalMinor > DISCOUNT_LIMITS.money)) return problem(F.minSubtotal, "minSubtotal");
    const usageLimit = integerFrom(form.get(F.usageLimit), 1, DISCOUNT_LIMITS.usage);
    if (usageLimit === undefined) return problem(F.usageLimit, "usageLimit");

    const startsAt = isoFromLocalInput(form.get(F.startsAt), timeZone);
    if (startsAt === undefined) return problem(F.startsAt, "startsAt");
    const endsAt = isoFromLocalInput(form.get(F.endsAt), timeZone);
    if (endsAt === undefined) return problem(F.endsAt, "endsAt");
    if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) return problem(F.endsAt, "endsBeforeStart");

    return {
        ok: true,
        body: {
            name,
            code,
            automatic,
            kind,
            value,
            scope: { type, productIds, categoryIds },
            minSubtotalMinor: minSubtotalMinor || null,
            usageLimit,
            oncePerCustomer: isOn(form.get(F.oncePerCustomer)),
            startsAt,
            endsAt,
            enabled: isOn(form.get(F.enabled)),
        },
    };
};

/** API'nin alan yolu → formdaki girdinin adı (`fail()`'in `fields`'ı). `value` türe göre iki girdiden biridir */
export const discountFieldOf = (path: string, kind: DiscountKindValue): string | undefined => {
    if (path === "value") return kind === "amount" ? DISCOUNT_FIELDS.amount : kind === "percent" ? DISCOUNT_FIELDS.percent : DISCOUNT_FIELDS.kind;
    if (path.startsWith("scope.productIds")) return DISCOUNT_FIELDS.productIds;
    if (path.startsWith("scope.categoryIds")) return DISCOUNT_FIELDS.categoryIds;
    if (path.startsWith("scope")) return DISCOUNT_FIELDS.scope;
    if (path === "minSubtotalMinor") return DISCOUNT_FIELDS.minSubtotal;
    if (path === "automatic") return DISCOUNT_FIELDS.how;
    const direct: readonly string[] = [DISCOUNT_FIELDS.name, DISCOUNT_FIELDS.code, DISCOUNT_FIELDS.kind, DISCOUNT_FIELDS.usageLimit, DISCOUNT_FIELDS.oncePerCustomer, DISCOUNT_FIELDS.startsAt, DISCOUNT_FIELDS.endsAt, DISCOUNT_FIELDS.enabled];
    return direct.includes(path) ? path : undefined;
};

