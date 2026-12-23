"use server";

/*
 * İndirimler: İndirimler ekranlarının işlemleri (../next/store/discounts/*, ../panel/store/discounts/*). Kalıp ve ortak
 * parçalar ./storeShared.ts'dedir. İzinlere API karar verir (`store.discounts`; ürün araması `store.products` okuma).
 *
 * İndirim katalogu değiştirmez (fiyatlar ürünündür, indirim sepette hesaplanır): yazmadan sonra yalnız sayfa tazelenir.
 */
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { isPeraflyError, type StoreDiscount, type StoreProduct } from "@perafly/site";
import { UI_LANG, formatNumber, texts } from "../i18n";
import { failure } from "../panel/lib/errors";
import { requireSession } from "../panel/lib/session";
import type { FormState } from "../panel/lib/state";
import { isStoreCurrency } from "../panel/lib/store";
import { STORE_TIME_ZONE, moneyRange } from "../panel/lib/storeFormat";
import { labelOf, storeLabels } from "../panel/lib/storeLabels";
import { STORE_HREF, storeItemHref } from "../panel/shell/model";
import { DISCOUNT_LIMITS, discountFieldOf, discountFromForm, type DiscountKindValue, type DiscountProblemKey } from "../panel/store/discounts/form";
import { STORE_FORM, fail, text, typed } from "./storeShared";

const T = texts({
    tr: {
        deleted: "İndirim silindi.",
        saved: "İndirim kaydedildi.",
        problems: {
            name: "İndirime bir ad verin (en çok 120 karakter).",
            code: "Müşterinin yazacağı kodu girin: boşluksuz, en çok 64 karakter.",
            percent: "Yüzdeyi 1 ile 100 arasında bir tamsayı olarak yazın (ör. 15).",
            amount: "Tutarı 49,90 gibi yazın: sıfırdan büyük, en çok iki ondalık basamak.",
            products: "Seçilen ürünlere uygulanacak indirim için en az bir ürün seçin.",
            categories: "Seçilen kategorilere uygulanacak indirim için en az bir kategori seçin.",
            tooManyProducts: `Bir indirim en çok ${DISCOUNT_LIMITS.products} ürüne uygulanabilir.`,
            tooManyCategories: `Bir indirim en çok ${DISCOUNT_LIMITS.categories} kategoriye uygulanabilir.`,
            minSubtotal: "En düşük sepet tutarını 250 ya da 99,90 gibi yazın; koşul yoksa boş bırakın.",
            usageLimit: "Kullanım sınırı 1 ya da daha büyük bir tamsayıdır; sınırsız için boş bırakın.",
            startsAt: "Başlangıç tarihini ve saatini seçin.",
            endsAt: "Bitiş tarihini ve saatini seçin.",
            endsBeforeStart: "Bitiş, başlangıçtan sonra olmalı.",
        } satisfies Record<DiscountProblemKey, string>,
        invalid: {
            name: "İndirimin adı geçerli değil.",
            code: "İndirim kodu geçerli değil: boşluksuz, en çok 64 karakter.",
            kind: "İndirimin türünü seçin.",
            value: "İndirimin değeri geçerli değil: yüzde 1–100, tutar sıfırdan büyük.",
            scope: "Kapsam geçerli değil. Seçilen ürünleri ya da kategorileri gözden geçirin.",
            productIds: "Seçilen ürünlerden biri artık yok. Listeyi gözden geçirip yeniden kaydedin.",
            categoryIds: "Seçilen kategorilerden biri artık yok. Listeyi gözden geçirip yeniden kaydedin.",
            minSubtotal: "En düşük sepet tutarı geçerli değil.",
            usageLimit: "Kullanım sınırı geçerli değil.",
            startsAt: "Başlangıç tarihi geçerli değil.",
            endsAt: "Bitiş tarihi başlangıçtan sonra olmalı.",
            discounts: "Bu projede en çok 1.000 indirim olabilir. Kullanılmayanları silin.",
        } as Record<string, string>,
        searchFailed: "Ürünler şu an aranamadı. Biraz sonra yeniden deneyin.",
        variants: (count: number) => `${formatNumber(count)} çeşit`,
    },
    en: {
        deleted: "Discount deleted.",
        saved: "Discount saved.",
        problems: {
            name: "Give the discount a name (up to 120 characters).",
            code: "Enter the code customers type: no spaces, up to 64 characters.",
            percent: "Write the percentage as a whole number from 1 to 100 (e.g. 15).",
            amount: "Write the amount like 49.90: more than zero, at most two decimals.",
            products: "Select at least one product for a discount on selected products.",
            categories: "Select at least one category for a discount on selected categories.",
            tooManyProducts: `A discount can apply to at most ${DISCOUNT_LIMITS.products} products.`,
            tooManyCategories: `A discount can apply to at most ${DISCOUNT_LIMITS.categories} categories.`,
            minSubtotal: "Write the minimum subtotal like 250 or 99.90; leave it empty for no minimum.",
            usageLimit: "The usage limit is a whole number of 1 or more; leave it empty for no limit.",
            startsAt: "Choose the start date and time.",
            endsAt: "Choose the end date and time.",
            endsBeforeStart: "The end must be after the start.",
        } satisfies Record<DiscountProblemKey, string>,
        invalid: {
            name: "The discount's name isn't valid.",
            code: "The discount code isn't valid: no spaces, up to 64 characters.",
            kind: "Choose the discount type.",
            value: "The discount's value isn't valid: percent 1–100, amount more than zero.",
            scope: "The scope isn't valid. Check the selected products or categories.",
            productIds: "One of the selected products no longer exists. Check the list and save again.",
            categoryIds: "One of the selected categories no longer exists. Check the list and save again.",
            minSubtotal: "The minimum subtotal isn't valid.",
            usageLimit: "The usage limit isn't valid.",
            startsAt: "The start date isn't valid.",
            endsAt: "The end date must be after the start.",
            discounts: "A project can have at most 1,000 discounts. Delete the ones you don't use.",
        } as Record<string, string>,
        searchFailed: "Products couldn't be searched right now. Try again in a moment.",
        variants: (count: number) => `${formatNumber(count)} variants`,
    },
});

const reader = (form: FormData) => ({
    get: (name: string) => text(form, name),
    all: (name: string) => form.getAll(name).filter((value): value is string => typeof value === "string"),
});

/**
 * İndirimi kaydeder: `discount` (kimlik) varsa değiştirir, yoksa oluşturur. Formun bütün alanları gönderilir; API yalnız
 * gönderilenleri yazar. Yeni indirim kaydedilince düzenleyicisi açılır (`?created=1`).
 */
export async function saveDiscount(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const id = text(form, "discount");
    const parsed = discountFromForm(reader(form), STORE_TIME_ZONE);
    if (!parsed.ok) return { error: T.problems[parsed.problem], field: parsed.field, values };
    const kind: DiscountKindValue = parsed.body.kind;
    let saved: StoreDiscount;
    try {
        saved = id ? await perafly.store.admin.discounts.update(id, parsed.body) : await perafly.store.admin.discounts.create(parsed.body);
    } catch (error) {
        const answer = fail(error, values);
        const path = answer.path ?? "";
        const field = discountFieldOf(path, kind) ?? (path === "discounts" ? undefined : answer.field);
        if (isPeraflyError(error, "validation_error")) {
            const message = T.invalid[field ?? ""] ?? T.invalid[path];
            return { ...answer, field, error: message ?? answer.error };
        }
        return { ...answer, field };
    }
    refresh();
    if (!id) redirect(`${storeItemHref("discount", saved.id)}?created=1`);
    return { notice: T.saved };
}

/** Bir indirimi siler (`discount`). Düzenleyiciden gelirse (`then=list`) indirim listesine döner */
export async function deleteDiscount(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const id = text(form, "discount");
    if (!id) return { error: STORE_FORM.missing };
    try {
        await perafly.store.admin.discounts.delete(id);
    } catch (error) {
        return fail(error, values);
    }
    refresh();
    if (text(form, "then") === "list") redirect(STORE_HREF.discounts);
    return { notice: T.deleted };
}

/** Ürün seçicisinin bir satırı */
export interface DiscountProductHit {
    id: string;
    name: string;
    /** Fiyat, SKU ya da çeşit sayısı, gizliyse görünürlüğü */
    note: string;
}

const noteOf = (product: StoreProduct, currency: string | null): string => {
    const labels = storeLabels(UI_LANG);
    const parts: string[] = [];
    if (currency) parts.push(moneyRange(product.price.minMinor, product.price.maxMinor, currency));
    if (product.variants.length > 1) parts.push(T.variants(product.variants.length));
    else if (product.variants[0]?.sku) parts.push(product.variants[0].sku);
    if (product.visibility !== "public") parts.push(labelOf(labels.visibility, product.visibility));
    return parts.join(" · ");
};

/**
 * İndirimin ürün seçicisinin araması: ürün listesi ucu (`listStoreProducts`), sunucuda arama, 20'lik sayfalar. Rol ürünleri
 * okuyamıyorsa ya da arama geçmezse panelin dilinde bir cümle döner.
 */
export async function searchDiscountProducts(query: string, offset: number, currency?: string): Promise<{ items: DiscountProductHit[]; total: number } | { error: string }> {
    const { perafly } = await requireSession();
    const q = typeof query === "string" ? query.trim().replace(/\s+/g, " ").slice(0, 100) : "";
    const start = Number.isInteger(offset) && offset > 0 ? Math.min(offset, 5000) : 0;
    const money = isStoreCurrency(currency) ? currency : null;
    try {
        const page = await perafly.store.admin.products.list({ ...(q ? { q } : {}), sort: "name", limit: 20, offset: start });
        return { items: page.data.map((product) => ({ id: product.id, name: product.name, note: noteOf(product, money) })), total: page.total };
    } catch (error) {
        if (!isPeraflyError(error)) throw error;
        return { error: failure(error).message || T.searchFailed };
    }
}
