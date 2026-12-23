/*
 * Ürünün seçenekleri ve varyant tablosu (backend docs/API.md §24): bir ürün en çok üç seçenek taşır (Renk, Beden…), her
 * seçeneğin değerleri vardır, varyantlar değerlerin bütün birleşimleridir (en çok 100). Seçeneksiz ürün tek varyantlıdır.
 *
 * Tablo formda satır satır taşınır: `var.<sıra>.<parça>` adlı girdiler (fiyat, indirimli fiyat, SKU, barkod, stok,
 * ağırlık, görsel) ve satırın anahtarı (`var.<sıra>.key`: seçenek değerlerinin JSON'u). Seçenekler değişince tablo
 * yeniden kurulur: aynı değerlerin satırı yazılanlarıyla ve kimliğiyle kalır, yeni birleşim boş satır olur, artık
 * olmayan birleşim düşer. Aynı hesap tarayıcıda (yazdıkça, ./VariantsEditor.tsx) ve sunucuda (JavaScript'siz gönderilen
 * formda, ../../../actions/storeProducts.ts) yapılır.
 *
 * Saf modüldür; testleri ./variants.test.ts'tedir.
 */
import type { UiLang } from "../../../core/lang";
import { majorFromMinor } from "../../lib/store";

export const MAX_OPTIONS = 3;
export const MAX_VARIANTS = 100;
export const MAX_OPTION_VALUES = 50;

export interface ProductOption {
    name: string;
    values: string[];
}

/** Satırın formdaki parçaları */
export const VARIANT_PARTS = ["key", "id", "price", "sale", "sku", "gtin", "mpn", "weight", "image", "stock"] as const;
export type VariantPart = (typeof VARIANT_PARTS)[number];

/** Satırın formdaki değerleri: hepsi metin, yazıldığı gibi */
export type VariantRow = Record<VariantPart, string>;

export const variantInput = (index: number, part: VariantPart): string => `var.${index}.${part}`;
export const optionInput = (index: number, part: "name" | "values"): string => `opt.${index}.${part}`;
/** Formdaki satır sayısı */
export const VARIANT_COUNT = "var.count";

/** Bir varyantın burada bilinen kadarı (SDK `StoreVariant` buna uyar) */
export interface VariantLike {
    id: string;
    options: Record<string, string>;
    priceMinor: number;
    salePriceMinor: number | null;
    sku: string | null;
    gtin: string | null;
    mpn: string | null;
    weightGrams: number | null;
    image: string | null;
    stock: number | null;
}

const fold = (value: string): string => value.toLocaleLowerCase("tr");

/** Seçeneğin değerleri, virgülle ya da satırla ayrılmış yazıdan: kırpılır, büyük-küçük harf farkıyla tekrar eden bir kez */
export const optionValuesFrom = (text: string): string[] => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const part of text.split(/[,\n]/)) {
        const value = part.trim().replace(/\s+/g, " ");
        if (!value || seen.has(fold(value))) continue;
        seen.add(fold(value));
        out.push(value);
        if (out.length === MAX_OPTION_VALUES) break;
    }
    return out;
};

/** Seçenek değerlerinin anahtarı: satır yeniden kurulunca aynı birleşimi bulmak için */
export const variantKey = (values: readonly string[]): string => JSON.stringify(values);

export interface Combination {
    key: string;
    /** Seçenek adı → değer (API'nin `options`'ı) */
    options: Record<string, string>;
    /** "Kırmızı / M" */
    label: string;
}

/** Birleşimlerin sayısı (çarpım); seçenek yoksa 0 */
export const combinationCount = (options: readonly ProductOption[]): number => (options.length ? options.reduce((total, option) => total * option.values.length, 1) : 0);

/** Bütün birleşimler, seçeneklerin sırasıyla (ilk seçenek en dışta). Seçenek yoksa ya da biri değersizse boş */
export const combinations = (options: readonly ProductOption[]): Combination[] => {
    if (!options.length || options.some((option) => !option.values.length)) return [];
    let rows: string[][] = [[]];
    for (const option of options) rows = rows.flatMap((row) => option.values.map((value) => [...row, value]));
    return rows.map((values) => ({
        key: variantKey(values),
        options: Object.fromEntries(options.map((option, index) => [option.name, values[index]])),
        label: values.join(" / "),
    }));
};

export const blankRow = (key: string): VariantRow => ({ key, id: "", price: "", sale: "", sku: "", gtin: "", mpn: "", weight: "", image: "", stock: "" });

/** Bir varyantın satırı: tutarlar ana birimle, girdide gösterildiği gibi */
export const rowOfVariant = (variant: VariantLike, optionNames: readonly string[], lang: UiLang): VariantRow => ({
    key: variantKey(optionNames.map((name) => variant.options[name] ?? "")),
    id: variant.id,
    price: majorFromMinor(variant.priceMinor, lang),
    sale: variant.salePriceMinor === null ? "" : majorFromMinor(variant.salePriceMinor, lang),
    sku: variant.sku ?? "",
    gtin: variant.gtin ?? "",
    mpn: variant.mpn ?? "",
    weight: variant.weightGrams === null ? "" : String(variant.weightGrams),
    image: variant.image ?? "",
    stock: variant.stock === null ? "" : String(variant.stock),
});

/** Ürünün seçenekleri, varyantlarından: her seçeneğin değerleri ilk göründükleri sırayla */
export const optionsOfProduct = (optionNames: readonly string[], variants: readonly VariantLike[]): ProductOption[] =>
    optionNames.map((name) => ({ name, values: optionValuesFrom(variants.map((variant) => variant.options[name] ?? "").join(",")) }));

/**
 * Seçeneklerin tablosu: her birleşimin satırı. Aynı anahtarın satırı olduğu gibi kalır; yeni birleşim boş satırdır ve
 * fiyatı `fallback.price`'tır. Hiçbir satırın kimliği yoksa (seçeneksiz üründen seçenekliye geçiş) ilk satır o tek
 * varyantın kimliğini (`fallback.id`) alır: stoku ve geçmişi onda kalır.
 */
export const matrixRows = (options: readonly ProductOption[], rows: readonly VariantRow[], fallback: { price?: string; id?: string } = {}): VariantRow[] => {
    const byKey = new Map(rows.map((row) => [row.key, row]));
    const out = combinations(options).map((combination) => {
        const kept = byKey.get(combination.key);
        return kept ? { ...kept, key: combination.key } : { ...blankRow(combination.key), price: fallback.price ?? "" };
    });
    if (fallback.id && out.length && !out.some((row) => row.id)) out[0] = { ...out[0], id: fallback.id };
    return out;
};

/** Formun seçenek girdilerinden okunan seçenekler, ya da hangi girdinin yanlış olduğu */
export type OptionsRead = { options: ProductOption[] } | { problem: { field: string; kind: "optionValues" | "optionName" | "tooMany" } };

/**
 * Seçenek girdileri (`opt.<sıra>.name`, `opt.<sıra>.values`): adı da değeri de boş satır atlanır. Adı olup değeri
 * olmayan, değeri olup adı olmayan ya da adı tekrar eden satır yanlıştır; birleşimler 100'ü geçemez.
 */
export const optionsFrom = (get: (name: string) => string): OptionsRead => {
    const options: ProductOption[] = [];
    const names = new Set<string>();
    for (let index = 0; index < MAX_OPTIONS; index += 1) {
        const name = get(optionInput(index, "name")).trim().replace(/\s+/g, " ");
        const values = optionValuesFrom(get(optionInput(index, "values")));
        if (!name && !values.length) continue;
        if (!name || names.has(fold(name))) return { problem: { field: optionInput(index, "name"), kind: "optionName" } };
        if (!values.length) return { problem: { field: optionInput(index, "values"), kind: "optionValues" } };
        names.add(fold(name));
        options.push({ name, values });
    }
    if (combinationCount(options) > MAX_VARIANTS) return { problem: { field: optionInput(Math.max(0, options.length - 1), "values"), kind: "tooMany" } };
    return { options };
};

/** Formdaki satırlar (`var.count` kadar) */
export const rowsFrom = (get: (name: string) => string): VariantRow[] => {
    const count = Math.min(MAX_VARIANTS * 2, Math.max(0, Number.parseInt(get(VARIANT_COUNT), 10) || 0));
    return Array.from({ length: count }, (_, index) => Object.fromEntries(VARIANT_PARTS.map((part) => [part, get(variantInput(index, part)).trim()])) as VariantRow);
};
