/*
 * Ürün düzenleyicisinin formu → API'nin ürün gövdesi (`createStoreProduct`, `updateStoreProduct`; backend
 * app/v1/openapiStore.ts `StoreProductInput`). Ekran ./ProductEditor.tsx'tir; işlem ../../../actions/storeProducts.ts
 * `saveProduct`. Girdilerin adları burada tanımlıdır, ikisi de buradan okur.
 *
 * Kurallar:
 *   - Tutarlar ana birimle yazılır ("49,90"), tamsayı kuruşa çevrilir; kesirli sayıyla hesap yapılmaz.
 *   - Stok yalnız yeni üründe ve yeni varyantta (kimliksiz satır) gönderilir; API onu başlangıç stoğu olarak alır
 *     (docs/API.md §24.6). Var olan varyantın stoku `adjustStoreStock` ile değişir (stok paneli, liste): kaydetme var
 *     olan varyantın stokunu hiçbir zaman yazmaz.
 *   - Seçeneksiz ürün varyantın alanlarını üst düzeyde gönderir. Seçenekli ürün `optionNames` ve bütün `variants`
 *     listesini gönderir (kimliği olan kalır, olmayan yenidir, eksik olan kaldırılır). Seçenekliden seçeneksize dönen ürün
 *     tek varyantını kimliğiyle gönderir.
 *   - Özel alanlar (`fields`) burada değil, işlemde okunur: şemaları mağazanın ayarlarındadır (../../lib/fields.ts).
 *
 * Saf modüldür; testleri ./productForm.test.ts'tedir.
 */
import { bpsFromPercent, integerFrom, isoFromLocalInput, minorFromMajor, tagsFrom } from "../../lib/store";
import { matrixRows, optionsFrom, rowsFrom, variantInput, type VariantLike, type VariantRow } from "./variants";

/** Formun okunuşu: `FormData` ya da testte bir harita */
export interface FormReader {
    get(name: string): string;
    getAll(name: string): string[];
    has(name: string): boolean;
}

export const readerOf = (form: FormData): FormReader => ({
    get: (name) => {
        const value = form.get(name);
        return typeof value === "string" ? value : "";
    },
    getAll: (name) => form.getAll(name).filter((value): value is string => typeof value === "string"),
    has: (name) => form.has(name),
});

/** Görsel girdileri */
export const IMAGE_COUNT = "img.count";
export const imageInput = (index: number, part: "src" | "alt"): string => `img.${index}.${part}`;
export const MAX_IMAGES = 30;
export const MAX_CATEGORIES = 20;
export const MAX_RELATED = 12;

/** Formun girdi adları (tek değerliler) */
export const P = {
    product: "product",
    type: "type",
    name: "name",
    slug: "slug",
    description: "description",
    buttonLabel: "buttonLabel",
    price: "price",
    onSale: "onSale",
    sale: "sale",
    stock: "stock",
    unlimited: "unlimited",
    sku: "sku",
    gtin: "gtin",
    mpn: "mpn",
    weight: "weight",
    length: "dimL",
    width: "dimW",
    height: "dimH",
    quantityLimit: "qlimit",
    quantityMin: "qmin",
    quantityMax: "qmax",
    visibility: "visibility",
    publishAt: "publishAt",
    tags: "tags",
    category: "cat",
    featured: "featured",
    tax: "tax",
    related: "related",
    seoTitle: "seoTitle",
    seoDescription: "seoDescription",
} as const;

export type ProblemKind = "required" | "amount" | "integer" | "percent" | "sale" | "date" | "quantity" | "optionValues" | "optionName" | "tooMany" | "dimension" | "dimensions" | "quantityRange";

/** API'nin metin sınırları (backend app/src/store/catalog.ts; `code`: SKU ve MPN): girdilerin `maxLength`'i ve ipucundaki sayı */
export const PRODUCT_LIMITS = { name: 200, buttonLabel: 40, seoTitle: 200, seoDescription: 500, code: 100 } as const;

/** API'nin sipariş başına adet sınırı: `quantityLimit`'in `min` ve `max`'ı 1–99 */
export const MAX_QUANTITY = 99;

/** API'nin ölçü sınırı: her kenar 0–100 000 mm (backend app/src/store/catalog.ts) */
export const MAX_DIMENSION_MM = 100_000;

export interface Dimensions {
    lengthMm: number;
    widthMm: number;
    heightMm: number;
}

/**
 * Ölçü girdisi: santimetre, en çok bir ondalık ("12", "12,5", "12.5") → milimetre (120, 125). Boşsa `null`; sayı
 * değilse, eksiyse, birden çok ondalığı varsa ya da 10 000 cm'yi aşarsa `undefined`.
 */
export const mmFromCm = (input: string): number | null | undefined => {
    const value = input.trim();
    if (value === "") return null;
    const match = /^(\d{1,6})(?:[.,](\d))?$/.exec(value);
    if (!match) return undefined;
    const mm = Number(match[1]) * 10 + Number(match[2] ?? "0");
    return mm <= MAX_DIMENSION_MM ? mm : undefined;
};

/** Milimetre → girdide gösterilen santimetre: 125 → "12,5" (Türkçe) ya da "12.5"; tam santimetre tamsayı yazılır */
export const cmFromMm = (mm: number, lang: "tr" | "en" = "tr"): string => {
    const whole = Math.trunc(mm / 10);
    const tenth = Math.abs(mm % 10);
    return tenth ? `${whole}${lang === "en" ? "." : ","}${tenth}` : String(whole);
};

/**
 * Seçeneksiz ürünün ölçüleri (uzunluk, genişlik, yükseklik; cm yazılır, mm gider). Üçü de boşsa `null` (ölçü yok);
 * yalnız bir kısmı yazılmışsa ilk boş olan eksiktir (API üçünü birlikte ister); yanlış yazılan girdi kendi adıyla hatadır.
 */
export const dimensionsFrom = (get: (name: string) => string): Dimensions | null | FormProblem => {
    const names = [P.length, P.width, P.height] as const;
    const values: (number | null)[] = [];
    for (const name of names) {
        const mm = mmFromCm(get(name));
        if (mm === undefined) return { field: name, kind: "dimension" };
        values.push(mm);
    }
    if (values.every((value) => value === null)) return null;
    const missing = values.findIndex((value) => value === null);
    if (missing !== -1) return { field: names[missing], kind: "dimensions" };
    const [lengthMm, widthMm, heightMm] = values as number[];
    return { lengthMm, widthMm, heightMm };
};

export interface FormProblem {
    /** Formdaki girdinin adı */
    field: string;
    kind: ProblemKind;
}

interface ImageShape {
    src: string;
    alt?: string;
    width?: number;
    height?: number;
}

interface VariantInputShape {
    id?: string;
    options?: Record<string, string>;
    sku?: string | null;
    gtin?: string | null;
    mpn?: string | null;
    priceMinor?: number;
    salePriceMinor?: number | null;
    stock?: number | null;
    weightGrams?: number | null;
    dimensions?: Dimensions | null;
    image?: string | null;
}

/** API'nin ürün gövdesinin burada yazılan kadarı (SDK `StoreProductInput` bunu kabul eder) */
export interface ProductInputShape {
    type?: "physical" | "service";
    name?: string;
    slug?: string;
    description?: string;
    buttonLabel?: string | null;
    images?: ImageShape[];
    visibility?: "public" | "hidden" | "scheduled";
    publishAt?: string | null;
    optionNames?: string[];
    variants?: VariantInputShape[];
    priceMinor?: number;
    salePriceMinor?: number | null;
    stock?: number | null;
    sku?: string | null;
    gtin?: string | null;
    mpn?: string | null;
    weightGrams?: number | null;
    /** Seçeneksiz ürünün ölçüleri (`weightGrams` gibi tek varyantındır) */
    dimensions?: Dimensions | null;
    tags?: string[];
    categoryIds?: string[];
    featured?: boolean;
    quantityLimit?: { min: number | null; max: number | null } | null;
    taxRateBps?: number | null;
    seo?: { title?: string | null; description?: string | null };
    relatedIds?: string[];
}

/** Düzenlenen ürünün burada bilinen kadarı (SDK `StoreProduct` buna uyar) */
export interface CurrentProduct {
    id: string;
    type: "physical" | "service";
    optionNames: string[];
    variants: VariantLike[];
    images: ImageShape[];
}

export interface ProductFormContext {
    /** Düzenlenen ürün; yeni üründe `null` */
    current: CurrentProduct | null;
    /** Tarih girdilerinin saat dilimi */
    timeZone: string;
}

export type ProductRead = { input: ProductInputShape; fields: Record<string, string> } | { problem: FormProblem };

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const VISIBILITIES = ["public", "hidden", "scheduled"] as const;

const nullable = (value: string): string | null => (value.trim() ? value.trim() : null);

/** Tekrarsız, biçimi doğru kimlikler, en çok `max` */
const idsFrom = (values: readonly string[], max: number): string[] => [...new Set(values.map((value) => value.trim()).filter((value) => ID.test(value)))].slice(0, max);

const checked = (form: FormReader, name: string): boolean => {
    const value = form.get(name);
    return value !== "" && value !== "off" && value !== "false";
};

/** Görseller (`img.<sıra>.src`, `img.<sıra>.alt`), sırasıyla; adresi boş olan atlanır. Adres aynı kaldıkça ölçüsü kalır */
export const imagesFrom = (form: FormReader, current: readonly ImageShape[]): ImageShape[] => {
    const count = Math.min(MAX_IMAGES * 2, Math.max(0, Number.parseInt(form.get(IMAGE_COUNT), 10) || 0));
    const out: ImageShape[] = [];
    const seen = new Set<string>();
    for (let index = 0; index < count && out.length < MAX_IMAGES; index += 1) {
        const src = form.get(imageInput(index, "src")).trim();
        if (!src || seen.has(src)) continue;
        seen.add(src);
        const alt = form.get(imageInput(index, "alt")).trim();
        const before = current.find((image) => image.src === src);
        out.push({
            src,
            ...(alt ? { alt } : {}),
            ...(typeof before?.width === "number" ? { width: before.width } : {}),
            ...(typeof before?.height === "number" ? { height: before.height } : {}),
        });
    }
    return out;
};

/** Tutar: zorunluysa boşu da yanlıştır */
const moneyOf = (raw: string, field: string, required: boolean): number | null | FormProblem => {
    const minor = minorFromMajor(raw);
    if (minor === undefined) return { field, kind: "amount" };
    if (minor === null && required) return { field, kind: "required" };
    return minor;
};

const isProblem = (value: unknown): value is FormProblem => typeof value === "object" && value !== null && "kind" in value && "field" in value;

/** Bir satırın (ya da seçeneksiz ürünün) fiyatı, indirimli fiyatı, kodları ve ağırlığı */
const variantFields = (
    raw: { price: string; sale: string; onSale: boolean; sku: string; gtin: string; mpn: string; weight: string },
    names: { price: string; sale: string; weight: string },
    physical: boolean
): VariantInputShape | FormProblem => {
    const price = moneyOf(raw.price, names.price, true);
    if (isProblem(price)) return price;
    let sale: number | null = null;
    if (raw.onSale) {
        const typed = moneyOf(raw.sale, names.sale, true);
        if (isProblem(typed)) return typed;
        sale = typed;
        if (sale !== null && price !== null && sale >= price) return { field: names.sale, kind: "sale" };
    }
    // API'nin sınırı (backend app/src/store/catalog.ts): 10 ton. Daha dar bir sınır, başka yoldan girilmiş ağırlığı kaydedilemez yapar
    const weight = physical ? integerFrom(raw.weight, 0, 10_000_000) : null;
    if (weight === undefined) return { field: names.weight, kind: "integer" };
    return { priceMinor: price ?? 0, salePriceMinor: sale, sku: nullable(raw.sku), gtin: nullable(raw.gtin), mpn: nullable(raw.mpn), weightGrams: weight };
};

/**
 * Formdan ürünün gövdesi ve API'nin alan yollarının formdaki girdi adları (`variants[2].priceMinor` → `var.2.price`;
 * `fail()` hatayı doğru girdiye bağlasın diye). Yanlış bir girdi varsa yalnız o.
 */
export const productInputFrom = (form: FormReader, context: ProductFormContext): ProductRead => {
    const { current } = context;
    const create = current === null;
    const fields: Record<string, string> = {
        name: P.name,
        slug: P.slug,
        description: P.description,
        buttonLabel: P.buttonLabel,
        publishAt: P.publishAt,
        priceMinor: P.price,
        salePriceMinor: P.sale,
        sku: P.sku,
        gtin: P.gtin,
        mpn: P.mpn,
        weightGrams: P.weight,
        dimensions: P.length,
        "dimensions.lengthMm": P.length,
        "dimensions.widthMm": P.width,
        "dimensions.heightMm": P.height,
        tags: P.tags,
        categoryIds: P.category,
        quantityLimit: P.quantityMin,
        "quantityLimit.min": P.quantityMin,
        "quantityLimit.max": P.quantityMax,
        taxRateBps: P.tax,
        "seo.title": P.seoTitle,
        "seo.description": P.seoDescription,
        seo: P.seoTitle,
        relatedIds: P.related,
        images: "images",
        optionNames: "opt.0.name",
    };

    const type = create ? (form.get(P.type) === "service" ? "service" : "physical") : current.type;
    const physical = type === "physical";
    const name = form.get(P.name).trim().replace(/\s+/g, " ");
    if (!name) return { problem: { field: P.name, kind: "required" } };

    const input: ProductInputShape = { name };
    if (create) input.type = type;
    const slug = form.get(P.slug).trim().toLowerCase();
    if (slug) input.slug = slug;
    if (form.has(P.description)) {
        const description = form.get(P.description).replace(/\r\n?/g, "\n");
        if (!create || description.trim()) input.description = description;
    }
    input.buttonLabel = nullable(form.get(P.buttonLabel));
    input.images = imagesFrom(form, current?.images ?? []);

    // Görünürlük ve zamanlama
    const visibility = (VISIBILITIES as readonly string[]).includes(form.get(P.visibility)) ? (form.get(P.visibility) as (typeof VISIBILITIES)[number]) : "public";
    input.visibility = visibility;
    if (visibility === "scheduled") {
        const at = isoFromLocalInput(form.get(P.publishAt), context.timeZone);
        if (at === undefined) return { problem: { field: P.publishAt, kind: "date" } };
        if (at === null) return { problem: { field: P.publishAt, kind: "required" } };
        input.publishAt = at;
    } else {
        input.publishAt = null;
    }

    // Seçenekler ve varyantlar
    const read = optionsFrom((field) => form.get(field));
    if ("problem" in read) return { problem: read.problem };
    const simple = current && !current.optionNames.length ? current.variants[0] : undefined;
    if (read.options.length) {
        const rows: VariantRow[] = matrixRows(read.options, rowsFrom((field) => form.get(field)), { price: form.get(P.price), id: simple?.id });
        const known = new Set(current?.variants.map((variant) => variant.id) ?? []);
        const imageSources = new Set(input.images.map((image) => image.src));
        const combos = rows.map((row) => JSON.parse(row.key) as string[]);
        const variants: VariantInputShape[] = [];
        for (const [index, row] of rows.entries()) {
            const names = { price: variantInput(index, "price"), sale: variantInput(index, "sale"), weight: variantInput(index, "weight") };
            // İndirimli fiyat yazılmışsa satır indirimdedir
            const fieldsOf = variantFields({ ...row, onSale: row.sale.trim() !== "" }, names, physical);
            if (isProblem(fieldsOf)) return { problem: fieldsOf };
            const existing = Boolean(row.id && known.has(row.id));
            const variant: VariantInputShape = {
                ...(existing ? { id: row.id } : {}),
                options: Object.fromEntries(read.options.map((option, position) => [option.name, combos[index][position] ?? ""])),
                ...fieldsOf,
                image: imageSources.has(row.image) ? row.image : null,
            };
            // Yeni varyantın (yeni üründe her satır) başlangıç stoku; boşsa stok tutulmaz. Var olan varyantınki gönderilmez
            if (!existing) {
                const stock = integerFrom(row.stock, 0);
                if (stock === undefined) return { problem: { field: variantInput(index, "stock"), kind: "integer" } };
                variant.stock = stock;
            }
            variants.push(variant);
            for (const [api, part] of [
                ["priceMinor", "price"],
                ["salePriceMinor", "sale"],
                ["sku", "sku"],
                ["gtin", "gtin"],
                ["mpn", "mpn"],
                ["weightGrams", "weight"],
                ["image", "image"],
                ["stock", "stock"],
            ] as const) {
                fields[`variants[${index}].${api}`] = variantInput(index, part);
            }
            fields[`variants[${index}]`] = variantInput(index, "price");
        }
        input.optionNames = read.options.map((option) => option.name);
        input.variants = variants;
        fields.variants = variantInput(0, "price");
    } else {
        const single = variantFields(
            { price: form.get(P.price), sale: form.get(P.sale), onSale: checked(form, P.onSale), sku: form.get(P.sku), gtin: form.get(P.gtin), mpn: form.get(P.mpn), weight: form.get(P.weight) },
            { price: P.price, sale: P.sale, weight: P.weight },
            physical
        );
        if (isProblem(single)) return { problem: single };
        // Ölçüler yalnız fiziksel üründe ve form onları taşıyorsa (yoksa kayıtlı ölçü kalır)
        if (physical && form.has(P.length)) {
            const dimensions = dimensionsFrom((name) => form.get(name));
            if (isProblem(dimensions)) return { problem: dimensions };
            single.dimensions = dimensions;
        }
        if (current && current.optionNames.length) {
            // Seçenekliden seçeneksize: tek varyant kimliğiyle kalır (stoku onda)
            const kept = current.variants[0];
            input.optionNames = [];
            input.variants = [{ ...(kept ? { id: kept.id } : {}), options: {}, ...single, image: null }];
            for (const [api, name] of [
                ["priceMinor", P.price],
                ["salePriceMinor", P.sale],
                ["sku", P.sku],
                ["gtin", P.gtin],
                ["mpn", P.mpn],
                ["weightGrams", P.weight],
                ["dimensions", P.length],
                ["dimensions.lengthMm", P.length],
                ["dimensions.widthMm", P.width],
                ["dimensions.heightMm", P.height],
            ] as const) {
                fields[`variants[0].${api}`] = name;
            }
        } else {
            Object.assign(input, single);
            if (create) {
                if (checked(form, P.unlimited)) input.stock = null;
                else {
                    const stock = integerFrom(form.get(P.stock), 0);
                    if (stock === undefined) return { problem: { field: P.stock, kind: "integer" } };
                    input.stock = stock ?? 0;
                }
            }
        }
    }

    // Düzen
    input.tags = tagsFrom(form.get(P.tags));
    input.categoryIds = idsFrom(form.getAll(P.category), MAX_CATEGORIES);
    input.featured = checked(form, P.featured);

    // Adet sınırı: API'nin sınırı her biri 1–99 (backend app/src/store/pricing.ts `MAX_QUANTITY`)
    if (checked(form, P.quantityLimit)) {
        const min = integerFrom(form.get(P.quantityMin), 1, MAX_QUANTITY);
        if (min === undefined) return { problem: { field: P.quantityMin, kind: "quantityRange" } };
        const max = integerFrom(form.get(P.quantityMax), 1, MAX_QUANTITY);
        if (max === undefined) return { problem: { field: P.quantityMax, kind: "quantityRange" } };
        if (min !== null && max !== null && min > max) return { problem: { field: P.quantityMax, kind: "quantity" } };
        input.quantityLimit = min === null && max === null ? null : { min, max };
    } else {
        input.quantityLimit = null;
    }

    // Vergi: boş, mağazanın varsayılanıdır
    const tax = bpsFromPercent(form.get(P.tax));
    if (tax === undefined) return { problem: { field: P.tax, kind: "percent" } };
    input.taxRateBps = tax;

    input.relatedIds = idsFrom(form.getAll(P.related), MAX_RELATED).filter((id) => id !== current?.id);
    input.seo = { title: nullable(form.get(P.seoTitle)), description: nullable(form.get(P.seoDescription)) };

    return { input, fields };
};
