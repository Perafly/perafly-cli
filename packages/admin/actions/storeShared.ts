import "server-only";

/*
 * Mağaza işlemlerinin ortak parçaları (storeProducts.ts, storeOrders.ts, storeDiscounts.ts, storeSettings.ts,
 * storeExtensions.ts). Bu dosya `"use server"` değildir: yalnız işlemlerin içinden çağrılır, tarayıcıdan çağrılamaz.
 *
 * Kalıp (actions.ts ile aynı):
 *
 *   export async function deleteProduct(_: FormState, form: FormData): Promise<FormState> {
 *       const { perafly } = await requireSession();          // oturumdaki kullanıcı; gizli anahtar hiçbir zaman
 *       const values = typed(form);
 *       const id = text(form, "product");
 *       if (!id) return { error: STORE_FORM.missing };
 *       try {
 *           await perafly.store.admin.products.delete(id);
 *       } catch (error) {
 *           return fail(error, values);                        // API'nin cevabı, panelin dilinde (../panel/lib/errors.ts)
 *       }
 *       afterStoreWrite();                                     // sitenin katalog önbelleği ve sayfa tazelenir
 *       return { notice: … };                                  // ya da redirect(…)
 *   }
 *
 * İzinlere API karar verir: işlemler rolü denetlemez, düğmeyi gösterip göstermemek sayfanın işidir (../panel/lib/store.ts
 * `storeAllows`). Tutarlar ana birimle gelir, kuruşa `moneyField` çevirir; kayan noktalı sayıyla hesap yapılmaz.
 */
import { randomBytes } from "node:crypto";
import { refresh, updateTag } from "next/cache";
import { isPeraflyError } from "@perafly/site";
import { STORE_TAG } from "@perafly/site/next";
import { texts } from "../i18n";
import { failure } from "../panel/lib/errors";
import { topLevelField, type FormValues } from "../panel/lib/fields";
import { bpsFromPercent, integerFrom, isIdempotencyKey, minorFromMajor, tagsFrom } from "../panel/lib/store";
import type { FormState } from "../panel/lib/state";
import { validationMessage } from "../panel/lib/validation";

/** İşlemlerin ortak cümleleri */
export const STORE_FORM = texts({
    tr: {
        missing: "Bu kayıt bulunamadı. Sayfayı yenileyip yeniden deneyin.",
        amount: "Tutarı 49,90 gibi yazın: en çok iki ondalık basamak, binlik ayırıcı olmadan.",
        integer: "Bir tamsayı yazın (ör. 5).",
        percent: "Yüzdeyi 18 ya da 7,5 gibi yazın (0–100).",
        pickSome: "Önce bir ya da daha çok satır seçin.",
        saved: "Kaydedildi.",
        deleted: "Silindi.",
    },
    en: {
        missing: "This item wasn't found. Reload the page and try again.",
        amount: "Write the amount like 49.90: at most two decimals, no thousands separator.",
        integer: "Enter a whole number (e.g. 5).",
        percent: "Write the percentage like 18 or 7.5 (0–100).",
        pickSome: "Select one or more rows first.",
        saved: "Saved.",
        deleted: "Deleted.",
    },
});

/** Formdaki yazı, kırpılmış; yoksa boş dize */
export const text = (form: FormData, name: string): string => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
};

/** Onay kutusu işaretli mi (`on` ya da verilen değer) */
export const checked = (form: FormData, name: string): boolean => {
    const value = form.get(name);
    return typeof value === "string" && value !== "" && value !== "off" && value !== "false";
};

/** Sayfaya hiçbir zaman geri gönderilmeyen alanlar */
const PRIVATE = new Set(["password", "secret", "token", "idempotencyKey"]);

/** Kişinin yazdıkları: hatadan sonra formu yeniden göstermek için */
export const typed = (form: FormData): FormValues => {
    const out: FormValues = {};
    for (const [name, value] of form.entries()) {
        if (typeof value === "string" && !name.startsWith("$") && !PRIVATE.has(name)) out[name] = value;
    }
    return out;
};

/**
 * API hatası, form cevabı olarak. API hatası olmayan her şeyi (Next.js'in yönlendirmesi dahil) `failure` yeniden
 * fırlatır. `overrides`: bu ekranın bir koda kendi cümlesi. `fields`: API'nin alan yolunu (`variants[0].priceMinor`)
 * formdaki girdinin adına çevirir.
 */
export const fail = (error: unknown, values?: FormValues, overrides: Record<string, string> = {}, fields: Record<string, string> = {}): FormState => {
    const { message, field } = failure(error);
    const code = isPeraflyError(error) ? error.code : undefined;
    const shown = isPeraflyError(error, "validation_error") ? validationMessage(error.detail) : message;
    const input = field ? (fields[field] ?? fields[topLevelField(field) ?? ""] ?? topLevelField(field)) : undefined;
    return { error: (code && overrides[code]) || shown, field: input, path: field, values };
};

/** Tutar alanı: kuruş; boşsa `null`, geçersizse `undefined` (çağıran `STORE_FORM.amount` ile döner) */
export const moneyField = (form: FormData, name: string): number | null | undefined => minorFromMajor(text(form, name));

/** Tamsayı alanı (stok, sınır); boşsa `null`, geçersizse `undefined` */
export const integerField = (form: FormData, name: string, min = 0, max = 1_000_000_000): number | null | undefined => integerFrom(text(form, name), min, max);

/**
 * Yüzde alanı → baz puan (18 → 1800); boşsa `null`, geçersizse `undefined`. Yalnız vergi oranları içindir (`*RateBps`).
 * İndirimin yüzdesi baz puan değildir, 1–100 arası tamsayıdır: `integerField(form, name, 1, 100)`
 */
export const percentField = (form: FormData, name: string): number | null | undefined => bpsFromPercent(text(form, name));

/** Etiket alanı (./../panel/components/StoreInputs.tsx `TagInput`) → liste */
export const tagsField = (form: FormData, name: string): string[] => tagsFrom(text(form, name));

/** Seçili satırların kimlikleri (`DataTable`: `name="ids"`), tekrarsız, en çok `max` */
export const idsField = (form: FormData, name = "ids", max = 100): string[] => {
    const seen = new Set<string>();
    for (const value of form.getAll(name)) {
        if (typeof value !== "string") continue;
        const id = value.trim();
        if (id && id.length <= 64 && /^[A-Za-z0-9_-]+$/.test(id)) seen.add(id);
        if (seen.size === max) break;
    }
    return [...seen];
};

/**
 * İade ve ödenmiş siparişin iptali için işlem anahtarı. Sayfa formu çizerken gizli bir girdiye (`idempotencyKey`) bir
 * anahtar koyar (`newIdempotencyKey()`): aynı form iki kez gönderilirse API ikinci kez para iade etmez. Girdi yoksa ya da
 * biçimi bozuksa yeni bir anahtar üretilir (bu durumda tekrar koruması o tek gönderimle sınırlıdır).
 */
export const idempotencyKey = (form: FormData, name = "idempotencyKey"): string => {
    const value = text(form, name);
    return isIdempotencyKey(value) ? value : newIdempotencyKey();
};

/** Yeni bir işlem anahtarı; sayfa formun gizli girdisine koyar */
export const newIdempotencyKey = (): string => randomBytes(18).toString("base64url");

/**
 * Bir mağaza yazmasından sonra: sitenin önbellekteki katalog okumaları (`STORE_TAG`) geçersiz olur ve panelin sayfası
 * yeni veriyle yeniden çizilir. Ürün, kategori, indirim ve ayar değişikliklerinin hepsinden sonra çağrılır.
 */
export const afterStoreWrite = (): void => {
    updateTag(STORE_TAG);
    refresh();
};
