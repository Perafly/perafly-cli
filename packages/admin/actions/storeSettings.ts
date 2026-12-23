"use server";

/*
 * Mağazanın kurulması ve ayarları: Ayarlar → Mağaza'nın alt sayfalarının ve mağaza ana sayfasının işlemleri
 * (../next/settings/store/*, ../next/store/home.tsx, ../panel/store/settings/*). Kalıp ve ortak parçalar
 * ./storeShared.ts'dedir. Her ayar grubu gönderildiğinde bütünüyle değişir (`updateSettings`); bir sayfa yalnız kendi
 * grubunu gönderir. İzinlere API karar verir (`store.settings`).
 *
 * Formun yazıları API'nin gruplarına ../panel/store/settings/forms.ts'de çevrilir (saf, testli). Liste düzenleyen
 * işlemler (gönderim seçeneği, ödeme adımının ek alanı, ürün alanı) önce ayarları okur, tek ögeyi değiştirir ve listenin
 * tamamını tek bir PATCH ile gönderir; pencere başarıda kapanır (`?done=` ile sayfaya dönülür).
 *
 * Ödeme anahtarı burada yoktur ve hiçbir zaman olmaz: onu takım Perafly'ın panelinden ya da komut satırından bağlar.
 */
import { redirect } from "next/navigation";
import type { StoreProductField, StoreSettings, StoreShippingOptionInput } from "@perafly/site";
import { texts } from "../i18n";
import { requireSession } from "../panel/lib/session";
import type { FormState } from "../panel/lib/state";
import { storeSettingsPage, type StoreSettingsPage } from "../panel/shell/model";
import {
    EXTRA_FIELDS_MAX,
    PRODUCT_FIELDS_MAX,
    SHIPPING_OPTIONS_MAX,
    parseCart,
    parseCheckout,
    parseExtraField,
    parseGeneral,
    parseLowStock,
    parsePickup,
    parseProductField,
    parseShippingOption,
    parseTaxes,
    removeAt,
    shippingTierRows,
    textOf,
    upsert,
    type ExtraFieldInput,
    type Parsed,
    type Problem,
    type ProductFieldInput,
} from "../panel/store/settings/forms";
import { STORE_FORM, afterStoreWrite, fail, typed } from "./storeShared";

const T = texts({
    tr: {
        ready: "Mağaza kuruldu. Şimdi ilk ürününüzü ekleyin ve ödemeleri bağlayın.",
        already: "Mağaza zaten kurulu.",
        added: { "role:store-manager": "Mağaza yöneticisi rolü eklendi.", "key:publishable": "Vitrinin veri anahtarı oluşturuldu." } as Record<string, string>,
        problem: {
            currency: "Listeden bir para birimi seçin.",
            email: "Geçerli bir e-posta adresi yazın (ör. siparis@ornek.com).",
            integer: "Bir tamsayı yazın (ör. 5).",
            orderNumber: "Sonraki sipariş numarası yalnız artabilir: şimdikinden küçük olamaz.",
            amount: "Tutarı 49,90 gibi yazın: en çok iki ondalık basamak, binlik ayırıcı olmadan.",
            percent: "Yüzdeyi 18 ya da 7,5 gibi yazın (0–100).",
            path: "Sitenin bir sayfasını / ile başlayarak yazın (ör. /sepet).",
            pathTemplate: "Yolu / ile başlatın ve içine bir kez {slug} yazın (ör. /urun/{slug}).",
            link: "Sitenin bir sayfasını (/iade) ya da https:// ile başlayan bir adres yazın.",
            country: "Ülkeyi listeden seçin ya da iki harfli koduyla yazın (ör. TR, DE).",
            required: "Bu alan gerekli.",
            fieldName: "Alan adı küçük harfle başlar; yalnız İngilizce harf, rakam ve _ taşır (ör. hediyeNotu).",
            nameTaken: "Bu ad zaten kullanılıyor. Başka bir tane yazın.",
            options: "Her satıra bir seçenek yazın: en az bir seçenek, her biri en çok 100 karakter.",
            tiers: "En az bir ağırlık dilimi yazın; her dilimin sınırı farklı olmalı ve yalnız biri sınırsız olabilir.",
            reserve: "Ayırma süresi 10 ile 120 dakika arasında olmalı.",
            threshold: "Sınır 1 ya da daha büyük bir tamsayı olmalı.",
            kind: "Bir ücret kuralı seçin.",
            type: "Listeden bir alan türü seçin.",
            tooMany: "Bu listeye daha fazla öge eklenemez.",
            moneyMax: "Tutar en çok 10.000.000 olabilir.",
            missing: "Bu öge bu arada silinmiş. Sayfayı yenileyin.",
        } satisfies Record<Problem, string>,
        tooManyOptions: "En çok 20 gönderim seçeneği olabilir.",
        tooManyExtra: "En çok 10 ek alan olabilir.",
        tooManyFields: "En çok 30 ürün alanı olabilir.",
    },
    en: {
        ready: "The store is set up. Now add your first product and connect payments.",
        already: "The store is already set up.",
        added: { "role:store-manager": "The store manager role was added.", "key:publishable": "The storefront's data key was created." } as Record<string, string>,
        problem: {
            currency: "Choose a currency from the list.",
            email: "Enter a valid email address (e.g. orders@example.com).",
            integer: "Enter a whole number (e.g. 5).",
            orderNumber: "The next order number can only go up: it can't be lower than the current one.",
            amount: "Write the amount like 49.90: at most two decimals, no thousands separator.",
            percent: "Write the percentage like 18 or 7.5 (0–100).",
            path: "Enter a page on your site, starting with / (e.g. /cart).",
            pathTemplate: "Start the path with / and put {slug} in it once (e.g. /product/{slug}).",
            link: "Enter a page on your site (/returns) or an address starting with https://.",
            country: "Choose the country from the list or enter its two-letter code (e.g. TR, DE).",
            required: "This field is required.",
            fieldName: "A field name starts with a lowercase letter and has only English letters, digits and _ (e.g. giftNote).",
            nameTaken: "This name is already used. Enter a different one.",
            options: "Write one option per line: at least one, each up to 100 characters.",
            tiers: "Enter at least one weight tier; each tier needs a different limit and only one can be open-ended.",
            reserve: "The hold time must be between 10 and 120 minutes.",
            threshold: "The threshold must be a whole number of 1 or more.",
            kind: "Choose a rate rule.",
            type: "Choose a field type from the list.",
            tooMany: "No more items can be added to this list.",
            moneyMax: "The amount can be at most 10,000,000.",
            missing: "This item was deleted in the meantime. Reload the page.",
        } satisfies Record<Problem, string>,
        tooManyOptions: "There can be at most 20 shipping options.",
        tooManyExtra: "There can be at most 10 extra fields.",
        tooManyFields: "There can be at most 30 product fields.",
    },
});

/** Formun kendi denetiminin cevabı */
const refused = (parsed: Extract<Parsed<unknown>, { ok: false }>, values: FormState["values"]): FormState => ({ error: T.problem[parsed.problem], field: parsed.field, values });

/** Aynı adlı girdiler: API'nin yolu formdaki girdinin adıdır */
const same = (...names: string[]): Record<string, string> => Object.fromEntries(names.map((name) => [name, name]));

/** Bir listenin `index`'inci ögesinin alanları → pencerenin girdileri */
const itemFields = (prefix: string, index: number, map: Record<string, string>): Record<string, string> =>
    Object.fromEntries(Object.entries(map).map(([api, input]) => [`${prefix}[${index}]${api ? `.${api}` : ""}`, input]));

/** Pencereli işlemlerin dönüşü: sayfanın kendisi, ne olduğunu söyleyen iletiyle */
const back = (page: StoreSettingsPage, done: "saved" | "deleted"): never => redirect(`${storeSettingsPage(page).href}?done=${done}`);

/* ─── Kurulum ─── */

/**
 * Mağazayı kurar: varsayılan ayarlar, `store-manager` rolü ve vitrinin yayınlanabilir veri anahtarı. Tekrarlanması
 * zararsızdır; "kuruldu" yalnız ayarlar yeni açıldıysa denir, kurulu mağazada eksik olup eklenen ayrıca söylenir.
 */
export async function setupStore(_: FormState, _form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    let created: string[];
    try {
        ({ created } = await perafly.store.setup());
    } catch (error) {
        return fail(error);
    }
    afterStoreWrite();
    if (created.includes("settings")) return { notice: T.ready };
    const added = created.map((item) => T.added[item]).filter(Boolean);
    return { notice: [T.already, ...added].join(" ") };
}

/* ─── Tek formlu sayfalar ─── */

/** İşletme bilgileri: işletme, para birimi, sipariş bildirimi ve numarası, ürün ve kategori yolları, dönüş sayfaları */
export async function saveStoreGeneral(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const current = Number(textOf(form, "$current"));
    const parsed = parseGeneral(form, { nextOrderNumber: Number.isInteger(current) && current > 0 ? current : 1 });
    if (!parsed.ok) return refused(parsed, values);
    try {
        await perafly.store.updateSettings(parsed.value);
    } catch (error) {
        return fail(error, values, {}, same("currency", "business.name", "business.email", "business.phone", "business.address", "business.taxId", "orderEmail", "nextOrderNumber", "paths.product", "paths.category", "successPath", "cancelPath"));
    }
    afterStoreWrite();
    return { notice: STORE_FORM.saved };
}

/** Ödeme adımının ana formu; ek alanlar okunan ayarlardan olduğu gibi geri gider (grup bütünüyle değişir) */
export async function saveStoreCheckout(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    try {
        const settings = await perafly.store.settings();
        const parsed = parseCheckout(form, settings.checkout.extraFields as ExtraFieldInput[]);
        if (!parsed.ok) return refused(parsed, values);
        await perafly.store.updateSettings({ checkout: parsed.value });
    } catch (error) {
        return fail(error, values, {}, {
            "checkout.minSubtotalMinor": "minSubtotal",
            "checkout.defaultCountry": "defaultCountry",
            ...Object.fromEntries(["returns", "terms", "privacy"].map((key) => [`checkout.policies.${key}`, `policies.${key}`])),
            "checkout.newsletter.label": "newsletter.label",
        });
    }
    afterStoreWrite();
    return { notice: STORE_FORM.saved };
}

/** Mağazadan teslim alma */
export async function saveStorePickup(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const parsed = parsePickup(form);
    if (!parsed.ok) return refused(parsed, values);
    try {
        await perafly.store.updateSettings({ pickup: parsed.value });
    } catch (error) {
        return fail(error, values, {}, same("pickup.name", "pickup.instructions"));
    }
    afterStoreWrite();
    return { notice: STORE_FORM.saved };
}

/** Vergiler: fiyatlar vergili mi, varsayılan oran, ülke oranları, gönderim vergisi */
export async function saveStoreTaxes(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const parsed = parseTaxes(form);
    if (!parsed.ok) return refused(parsed, values);
    const { rows, ...tax } = parsed.value;
    try {
        await perafly.store.updateSettings({ tax });
    } catch (error) {
        const fields: Record<string, string> = { "tax.defaultRateBps": "defaultRate", "tax.rates": rows.length ? `rateCountry.${rows[0]}` : "rateCountry.0" };
        rows.forEach((row, index) => {
            fields[`tax.rates[${index}]`] = `rateCountry.${row}`;
            fields[`tax.rates[${index}].country`] = `rateCountry.${row}`;
            fields[`tax.rates[${index}].rateBps`] = `ratePercent.${row}`;
            fields[`tax.rates[${index}].name`] = `rateName.${row}`;
        });
        return fail(error, values, {}, fields);
    }
    afterStoreWrite();
    return { notice: STORE_FORM.saved };
}

/** Sepet */
export async function saveStoreCart(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const parsed = parseCart(form);
    if (!parsed.ok) return refused(parsed, values);
    try {
        await perafly.store.updateSettings({ cart: parsed.value });
    } catch (error) {
        return fail(error, values, {}, { "cart.continuePath": "continuePath", "cart.reserveMinutes": "reserveMinutes", "cart.confirmation": "confirmation" });
    }
    afterStoreWrite();
    return { notice: STORE_FORM.saved };
}

/** Düşük stok uyarıları */
export async function saveStoreLowStock(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const parsed = parseLowStock(form);
    if (!parsed.ok) return refused(parsed, values);
    try {
        await perafly.store.updateSettings({ lowStock: parsed.value });
    } catch (error) {
        return fail(error, values, {}, { "lowStock.threshold": "threshold", "lowStock.email": "email" });
    }
    afterStoreWrite();
    return { notice: STORE_FORM.saved };
}

/* ─── Gönderim seçenekleri ─── */

const optionInputs = (settings: StoreSettings): StoreShippingOptionInput[] => settings.shippingOptions.map((option) => ({ ...option }));
const optionKey = (option: StoreShippingOptionInput): string | undefined => option.id;

const OPTION_FIELDS = {
    "": "name",
    name: "name",
    kind: "kind",
    flatMinor: "flat",
    perItemMinor: "perItem",
    weightTiers: "tierPrice.0",
    freeAboveMinor: "freeAbove",
    countries: "countries",
    enabled: "enabled",
};

/** Ağırlık dilimlerinin API yolları (`weightTiers[k].priceMinor`) → formdaki satır (`rows[k]`) */
const tierFields = (rows: readonly number[]): Record<string, string> =>
    Object.fromEntries(
        rows.flatMap((row, k) => [
            [`weightTiers[${k}]`, `tierPrice.${row}`],
            [`weightTiers[${k}].upToGrams`, `tierUpTo.${row}`],
            [`weightTiers[${k}].priceMinor`, `tierPrice.${row}`],
        ])
    );

/** Bir gönderim seçeneğini ekler ya da değiştirir (`id`); listenin tamamı gider */
export async function saveStoreShippingOption(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const parsed = parseShippingOption(form);
    if (!parsed.ok) return refused(parsed, values);
    const option = parsed.value as StoreShippingOptionInput;
    let index = -1;
    try {
        const list = optionInputs(await perafly.store.settings());
        if (!option.id && list.length >= SHIPPING_OPTIONS_MAX) return { error: T.tooManyOptions, values };
        // Yeni seçeneğin kimliği yoktur: anahtarı `undefined` olduğundan ad çakışması denetlenmez (adlar tekrar edebilir)
        const next = upsert(list, optionKey, option.id ?? null, option);
        if (!next.ok) return refused(next, values);
        index = next.value.index;
        await perafly.store.updateSettings({ shippingOptions: next.value.list });
    } catch (error) {
        return fail(error, values, {}, index >= 0 ? itemFields("shippingOptions", index, { ...OPTION_FIELDS, ...tierFields(shippingTierRows(form)) }) : {});
    }
    afterStoreWrite();
    return back("shipping", "saved");
}

/** Bir gönderim seçeneğini siler */
export async function deleteStoreShippingOption(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const id = textOf(form, "id");
    if (!id) return { error: STORE_FORM.missing };
    try {
        const next = removeAt(optionInputs(await perafly.store.settings()), optionKey, id);
        if (!next.ok) return { error: STORE_FORM.missing };
        await perafly.store.updateSettings({ shippingOptions: next.value });
    } catch (error) {
        return fail(error);
    }
    afterStoreWrite();
    return back("shipping", "deleted");
}

/* ─── Ödeme adımının ek alanları ─── */

const fieldKey = (field: { name: string }): string => field.name;
const EXTRA_FIELDS = { "": "label", name: "name", label: "label", type: "type", options: "options", required: "required" };

/** Ödeme adımının bir ek alanını ekler ya da değiştirir (`original`: düzenlenenin adı); ödeme adımı grubu bütünüyle gider */
export async function saveStoreExtraField(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const original = textOf(form, "original") || null;
    const parsed = parseExtraField(form, original);
    if (!parsed.ok) return refused(parsed, values);
    let index = -1;
    try {
        const { checkout } = await perafly.store.settings();
        const list = checkout.extraFields as ExtraFieldInput[];
        if (original === null && list.length >= EXTRA_FIELDS_MAX) return { error: T.tooManyExtra, values };
        const next = upsert(list, fieldKey, original, parsed.value);
        if (!next.ok) return refused(next, values);
        index = next.value.index;
        await perafly.store.updateSettings({ checkout: { ...checkout, extraFields: next.value.list } });
    } catch (error) {
        return fail(error, values, {}, index >= 0 ? itemFields("checkout.extraFields", index, EXTRA_FIELDS) : {});
    }
    afterStoreWrite();
    return back("checkout", "saved");
}

/** Ödeme adımının bir ek alanını siler */
export async function deleteStoreExtraField(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const name = textOf(form, "original");
    if (!name) return { error: STORE_FORM.missing };
    try {
        const { checkout } = await perafly.store.settings();
        const next = removeAt(checkout.extraFields, fieldKey, name);
        if (!next.ok) return { error: STORE_FORM.missing };
        await perafly.store.updateSettings({ checkout: { ...checkout, extraFields: next.value } });
    } catch (error) {
        return fail(error);
    }
    afterStoreWrite();
    return back("checkout", "deleted");
}

/* ─── Ürün alanları ─── */

const PRODUCT_FIELDS = { "": "label", name: "name", label: "label", help: "help", type: "type", options: "options", required: "required", public: "public" };

/** Bir ürün alanını ekler ya da değiştirir (`original`: düzenlenenin adı); ürün alanlarının listesi bütünüyle gider */
export async function saveStoreProductField(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const original = textOf(form, "original") || null;
    let index = -1;
    try {
        const list = (await perafly.store.settings()).productFields as unknown as ProductFieldInput[];
        const existing = original === null ? null : (list.find((field) => field.name === original) ?? null);
        if (original !== null && !existing) return { error: T.problem.missing, values };
        if (original === null && list.length >= PRODUCT_FIELDS_MAX) return { error: T.tooManyFields, values };
        const parsed = parseProductField(form, existing);
        if (!parsed.ok) return refused(parsed, values);
        const next = upsert(list, fieldKey, original, parsed.value);
        if (!next.ok) return refused(next, values);
        index = next.value.index;
        await perafly.store.updateSettings({ productFields: next.value.list as unknown as StoreProductField[] });
    } catch (error) {
        return fail(error, values, {}, index >= 0 ? itemFields("productFields", index, PRODUCT_FIELDS) : {});
    }
    afterStoreWrite();
    return back("product-fields", "saved");
}

/** Bir ürün alanını siler; ürünlerde o alanın değerleri artık gösterilmez */
export async function deleteStoreProductField(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const name = textOf(form, "original");
    if (!name) return { error: STORE_FORM.missing };
    try {
        const next = removeAt((await perafly.store.settings()).productFields, fieldKey, name);
        if (!next.ok) return { error: STORE_FORM.missing };
        await perafly.store.updateSettings({ productFields: next.value });
    } catch (error) {
        return fail(error);
    }
    afterStoreWrite();
    return back("product-fields", "deleted");
}
