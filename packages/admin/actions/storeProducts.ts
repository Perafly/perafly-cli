"use server";

/*
 * Ürünler, kategoriler, etiketler, stok, içe ve dışa aktarma: Ürünler ekranlarının işlemleri
 * (../next/store/products/*, ../panel/store/products/*). Kalıp ve ortak parçalar ./storeShared.ts'dedir: oturumdaki
 * kullanıcı, `FormState`, `fail()`, `afterStoreWrite()`. İzinlere API karar verir (`store.products`).
 *
 * Listedeki işlemler (satır menüsü, toplu işlem) başarıda listeye döner ve adres bildirimi taşır (`?done=…`); hatada
 * formun kendisi cevabı gösterir. Kaydetme var olan varyantın stokunu hiçbir zaman yazmaz (yalnız yeni ürünün ve yeni
 * varyantın başlangıç stokunu): stok `adjustStock` ile değişir (beklenen değerle;
 * arada değiştiyse API 409 `store_stock_conflict` döner ve sayfa yeni değerle yeniden çizilir).
 */
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { isPeraflyError, type Fields, type StoreBulkInput, type StoreCategory, type StoreCategoryInput, type StoreProduct, type StoreProductInput, type StoreSettings } from "@perafly/site";
import { formatNumber, texts } from "../i18n";
import { messageOf } from "../panel/lib/errors";
import { recordBody, submittedValues } from "../panel/lib/fields";
import { requireSession } from "../panel/lib/session";
import type { FormState } from "../panel/lib/state";
import { integerFrom } from "../panel/lib/store";
import { STORE_TIME_ZONE } from "../panel/lib/storeFormat";
import { STORE_HREF, storeItemHref } from "../panel/shell/model";
import { moveWithin, nextPosition } from "../panel/store/products/categoryTree";
import { COLUMN_COOKIE, columnsValue } from "../panel/store/products/columns";
import { MAX_IMPORT_BYTES, utf8Bytes, type ImportMode, type ImportState } from "../panel/store/products/importState";
import { safeBack, withParam, type DoneKey } from "../panel/store/products/list";
import { MAX_QUANTITY, productInputFrom, readerOf, type ProblemKind } from "../panel/store/products/productForm";
import { STORE_FORM, afterStoreWrite, fail, idsField, moneyField, tagsField, text, typed } from "./storeShared";

const T = texts({
    tr: {
        deleted: "Ürün silindi.",
        required: "Bu alanı doldurun.",
        sale: "İndirimli fiyat, fiyattan düşük olmalı.",
        date: "Tarihi ve saati seçin.",
        quantity: "En çok adet, en az adetten küçük olamaz.",
        optionValues: "Bu seçeneğin değerlerini virgülle ayırarak yazın (ör. Kırmızı, Mavi).",
        optionName: "Her seçeneğe ayrı bir ad verin (ör. Renk, Beden).",
        tooMany: "Seçeneklerin birleşimleri en çok 100 varyant olabilir. Değerleri azaltın.",
        priceOne: "Bu ürünün varyantları var: fiyatları ürünün sayfasında değişir.",
        stockOne: "Bu ürünün varyantları var: stokları ürünün sayfasında değişir.",
        priceSaved: "Fiyat kaydedildi.",
        stockSaved: "Stok kaydedildi.",
        bulkPartial: (done: number, failed: number, reason: string) => `${done} ürün güncellendi, ${failed} ürün güncellenemedi: ${reason}`,
        pickTags: "Eklenecek ya da kaldırılacak etiketleri yazın.",
        pickCategory: "Bir kategori seçin.",
        pickFile: "Bir CSV dosyası seçin.",
        fileTooBig: "Dosya en çok 1,5 MB olabilir. Dosyayı bölüp parça parça aktarın.",
        noCsv: "Önizlenen dosya bulunamadı. Dosyayı yeniden seçin.",
        categoryName: "Kategoriye bir ad verin.",
        delta: "Eklenecek ya da çıkarılacak adedi yazın (ör. 5 ya da -2).",
        dimension: "Ölçüyü santimetre olarak, en çok bir ondalıkla yazın (ör. 12 ya da 12,5); en çok 10 000 cm.",
        dimensions: "Uzunluk, genişlik ve yüksekliği birlikte yazın ya da üçünü de boş bırakın.",
        quantityRange: `1 ile ${MAX_QUANTITY} arasında bir tamsayı yazın.`,
        removeTooMany: (count: string) => `Stokta yalnız ${count} adet var; en çok ${count} adet çıkarılabilir.`,
    },
    en: {
        deleted: "Product deleted.",
        required: "Fill in this field.",
        sale: "The sale price must be lower than the price.",
        date: "Choose the date and time.",
        quantity: "The maximum can't be lower than the minimum.",
        optionValues: "Enter this option's values separated by commas (e.g. Red, Blue).",
        optionName: "Give each option its own name (e.g. Color, Size).",
        tooMany: "The options can make at most 100 variants. Use fewer values.",
        priceOne: "This product has variants: change their prices on the product's page.",
        stockOne: "This product has variants: change their stock on the product's page.",
        priceSaved: "Price saved.",
        stockSaved: "Stock saved.",
        bulkPartial: (done: number, failed: number, reason: string) => `${done} updated, ${failed} couldn't be updated: ${reason}`,
        pickTags: "Enter the tags to add or remove.",
        pickCategory: "Choose a category.",
        pickFile: "Choose a CSV file.",
        fileTooBig: "The file can be at most 1.5 MB. Split it and import the parts one by one.",
        noCsv: "The previewed file wasn't found. Choose the file again.",
        categoryName: "Give the category a name.",
        delta: "Enter how many to add or remove (e.g. 5 or -2).",
        dimension: "Enter the size in centimetres with at most one decimal (e.g. 12 or 12.5); at most 10,000 cm.",
        dimensions: "Fill in length, width and height together, or leave all three empty.",
        quantityRange: `Enter a whole number from 1 to ${MAX_QUANTITY}.`,
        removeTooMany: (count: string) => `Only ${count} in stock; you can remove at most ${count}.`,
    },
});

const PROBLEM: Record<ProblemKind, string> = {
    required: T.required,
    amount: STORE_FORM.amount,
    integer: STORE_FORM.integer,
    percent: STORE_FORM.percent,
    sale: T.sale,
    date: T.date,
    quantity: T.quantity,
    optionValues: T.optionValues,
    optionName: T.optionName,
    tooMany: T.tooMany,
    dimension: T.dimension,
    dimensions: T.dimensions,
    quantityRange: T.quantityRange,
};

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Formdaki kimlik (ürün, varyant, kategori); biçimi bozuksa boş */
const idOf = (form: FormData, name: string): string => {
    const value = text(form, name);
    return ID.test(value) ? value : "";
};

/** Listeye dönüş adresi (`back`), bildirimiyle */
const backTo = (form: FormData, done: DoneKey): string => withParam(safeBack(text(form, "back"), STORE_HREF.products), "done", done);

/** Mağazanın ayarları; rol okuyamıyorsa `null` (özel alanlar o zaman formda yoktur) */
const settingsOf = async (perafly: Awaited<ReturnType<typeof requireSession>>["perafly"]): Promise<StoreSettings | null> => {
    try {
        return await perafly.store.settings();
    } catch (error) {
        if (isPeraflyError(error)) return null;
        throw error;
    }
};

/* ─── Ürün ─── */

/**
 * Bir ürünü siler (`product`: `prd_…`). Düzenleyiciden gelirse (`then=list`) ürün listesine döner; listenin satır
 * menüsünden gelirse (`back`) o listeye bildirimle döner.
 */
export async function deleteProduct(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const id = idOf(form, "product");
    if (!id) return { error: STORE_FORM.missing };
    try {
        await perafly.store.admin.products.delete(id);
    } catch (error) {
        return fail(error, values);
    }
    afterStoreWrite();
    if (text(form, "then") === "list" || text(form, "back")) redirect(backTo(form, "deleted"));
    return { notice: T.deleted };
}

/**
 * Ürün düzenleyicisinin "Kaydet"i: yeni ürünü ekler (sonra onun sayfasına gider) ya da ürünü değiştirir. Gövde
 * ../panel/store/products/productForm.ts'ten gelir; özel alanlar mağazanın ayarlarındaki şemayla okunur. Stok
 * yazılmaz (yeni ürünün ve yeni varyantın başlangıç stoku dışında).
 */
export async function saveProduct(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const id = idOf(form, "product");
    let current: StoreProduct | null = null;
    if (id) {
        try {
            current = await perafly.store.admin.products.get(id);
        } catch (error) {
            return fail(error, values);
        }
    }
    const read = productInputFrom(readerOf(form), { current, timeZone: STORE_TIME_ZONE });
    if ("problem" in read) return { error: PROBLEM[read.problem.kind], field: read.problem.field, values };
    const input: StoreProductInput = read.input;

    // Özel alanlar: yalnız formda olan ve değişenler; boşaltılan `null` gider
    const settings = await settingsOf(perafly);
    const schema = settings?.productFields ?? [];
    if (schema.length) {
        const typedFields = submittedValues(schema, form);
        const body = recordBody(schema, typedFields, current?.fields ?? null);
        if ("error" in body) return { error: body.error.message, field: body.error.field, values };
        // Yalnız değişen anahtarlar gider: API onları kayıtlı değerlerle birleştirir (docs/API.md §24.6). Bütün nesneyi
        // geri göndermek, şemadan çıkarılmış bir alanın artık değerini de gönderir ve API onu bilinmeyen alan diye reddeder
        if (Object.keys(body.body).length) input.fields = body.body as Fields;
    }

    let saved: StoreProduct;
    try {
        saved = current ? await perafly.store.admin.products.update(current.id, input) : await perafly.store.admin.products.create(input);
    } catch (error) {
        return fail(error, values, {}, read.fields);
    }
    afterStoreWrite();
    if (!current) redirect(withParam(storeItemHref("product", saved.id), "done", "created"));
    return { notice: STORE_FORM.saved };
}

/** Ürünü gizli bir kopya olarak çoğaltır ve kopyanın sayfasını açar */
export async function duplicateProduct(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const id = idOf(form, "product");
    if (!id) return { error: STORE_FORM.missing };
    let copy: StoreProduct;
    try {
        copy = await perafly.store.admin.products.duplicate(id);
    } catch (error) {
        return fail(error, typed(form));
    }
    afterStoreWrite();
    redirect(withParam(storeItemHref("product", copy.id), "done", "duplicated"));
}

/** Satır menüsünün "Gizle" / "Yayınla"sı: görünürlüğü herkese açık ya da gizli yapar */
export async function setProductVisibility(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const id = idOf(form, "product");
    const visibility = text(form, "visibility");
    if (!id || (visibility !== "public" && visibility !== "hidden")) return { error: STORE_FORM.missing };
    try {
        await perafly.store.admin.products.update(id, { visibility, publishAt: null });
    } catch (error) {
        return fail(error, typed(form));
    }
    afterStoreWrite();
    redirect(backTo(form, "updated"));
}

/** Listede satır içi fiyat: tek varyantlı ürünün fiyatı (`price`, ana birim) */
export async function setProductPrice(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const id = idOf(form, "product");
    if (!id) return { error: STORE_FORM.missing };
    const price = moneyField(form, "price");
    if (price === undefined) return { error: STORE_FORM.amount, field: "price", values };
    if (price === null) return { error: T.required, field: "price", values };
    try {
        await perafly.store.admin.products.update(id, { priceMinor: price });
    } catch (error) {
        return fail(error, values, {}, { priceMinor: "price", salePriceMinor: "price", "variants[0].priceMinor": "price" });
    }
    afterStoreWrite();
    return { notice: T.priceSaved };
}

/**
 * Listede satır içi stok: yazılan değer, sayfanın çizildiği andaki değer beklenerek (`expected`) yazılır. Arada bir
 * sipariş stoku değiştirdiyse API reddeder; sayfa yeni değerle yeniden çizilir.
 */
export async function setProductStock(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const id = idOf(form, "product");
    if (!id) return { error: STORE_FORM.missing };
    const stock = integerFrom(text(form, "stock"), 0);
    if (stock === undefined || stock === null) return { error: STORE_FORM.integer, field: "stock", values };
    const expected = integerFrom(text(form, "expected"), 0);
    const variant = idOf(form, "variant");
    try {
        await perafly.store.admin.products.adjustStock(id, { ...(variant ? { variant } : {}), set: stock, expected: expected ?? null });
    } catch (error) {
        if (isPeraflyError(error, "store_stock_conflict")) refresh();
        return fail(error, values, {}, { set: "stock", stock: "stock" });
    }
    afterStoreWrite();
    return { notice: T.stockSaved };
}

/**
 * Ürünün sayfasındaki stok paneli: `mode` = `delta` (ekle ya da çıkar), `set` (yeni değer, beklenen değerle), `untrack`
 * (stok takibini kapat), `track` (takibi aç, ilk değerle). Başarıda panel kapanır.
 */
export async function adjustProductStock(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const id = idOf(form, "product");
    if (!id) return { error: STORE_FORM.missing };
    const variant = idOf(form, "variant");
    const reason = text(form, "reason").slice(0, 200);
    const expectedText = text(form, "expected");
    const expected = expectedText === "" ? null : integerFrom(expectedText, 0);
    const mode = text(form, "mode");
    const extra = { ...(variant ? { variant } : {}), ...(reason ? { reason } : {}) };
    let input: Parameters<typeof perafly.store.admin.products.adjustStock>[1];
    if (mode === "delta") {
        const delta = integerFrom(text(form, "delta"), -1_000_000_000);
        if (delta === undefined || delta === null || delta === 0) return { error: T.delta, field: "delta", values };
        input = { ...extra, delta };
    } else if (mode === "untrack") {
        input = { ...extra, set: null, expected: expected ?? null };
    } else {
        const set = integerFrom(text(form, "set"), 0);
        if (set === undefined) return { error: STORE_FORM.integer, field: "set", values };
        if (set === null) return { error: T.required, field: "set", values };
        input = { ...extra, set, expected: expected ?? null };
    }
    try {
        await perafly.store.admin.products.adjustStock(id, input);
    } catch (error) {
        if (isPeraflyError(error, "store_stock_conflict")) refresh();
        // Çıkarmada çakışma "bu arada değişti" değil, stokta olandan fazlasını çıkarmaktır (docs/API.md §24.6)
        const available = isPeraflyError(error, "store_stock_conflict") ? error.problem.available : undefined;
        const overrides: Record<string, string> = mode === "delta" && typeof available === "number" && Number.isInteger(available) && available >= 0 ? { store_stock_conflict: T.removeTooMany(formatNumber(available)) } : {};
        return fail(error, values, overrides, { delta: "delta", set: "set" });
    }
    afterStoreWrite();
    redirect(withParam(storeItemHref("product", id), "done", "stock"));
}

/** Toplu işlem çubuğu: seçili ürünlere tek bir değişiklik (`op`) */
export async function bulkProducts(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const ids = idsField(form, "ids");
    if (!ids.length) return { error: STORE_FORM.pickSome };
    const op = text(form, "op");
    let input: StoreBulkInput;
    switch (op) {
        case "delete":
            input = { action: "delete", ids };
            break;
        case "public":
        case "hidden":
            input = { action: "set_visibility", ids, visibility: op };
            break;
        case "feature":
        case "unfeature":
            input = { action: "set_featured", ids, featured: op === "feature" };
            break;
        case "add_tags":
        case "remove_tags": {
            const tags = tagsField(form, "bulkTags");
            if (!tags.length) return { error: T.pickTags, field: "bulkTags", values };
            input = { action: op, ids, tags };
            break;
        }
        case "add_categories":
        case "remove_categories": {
            const category = idOf(form, "bulkCategory");
            if (!category) return { error: T.pickCategory, field: "bulkCategory", values };
            input = { action: op, ids, categoryIds: [category] };
            break;
        }
        default:
            return { error: STORE_FORM.missing };
    }
    let result: Awaited<ReturnType<typeof perafly.store.admin.products.bulk>>;
    try {
        result = await perafly.store.admin.products.bulk(input);
    } catch (error) {
        return fail(error, values);
    }
    const failed = result.results.filter((entry) => !entry.ok);
    if (result.updated > 0) afterStoreWrite();
    if (failed.length) return { error: T.bulkPartial(result.updated, failed.length, messageOf(failed[0].code)), values };
    redirect(backTo(form, op === "delete" ? "deleted" : "updated"));
}

/** "Göster": listenin sütun seçimi, bu tarayıcıda (çerez) */
export async function setProductColumns(form: FormData): Promise<void> {
    await requireSession();
    const columns = form.has("reset") ? null : form.getAll("col").filter((value): value is string => typeof value === "string");
    const jar = await cookies();
    if (columns === null) jar.delete({ name: COLUMN_COOKIE, path: "/admin" });
    else {
        const protocol = (await headers()).get("x-forwarded-proto")?.split(",")[0]?.trim();
        jar.set(COLUMN_COOKIE, columnsValue(columns), { httpOnly: true, secure: protocol !== "http", sameSite: "lax", path: "/admin", maxAge: 60 * 60 * 24 * 365 });
    }
    redirect(safeBack(text(form, "back"), STORE_HREF.products));
}

/** İlgili ürün seçicisinin araması: liste ucunun aramasıyla (`q`) en çok 10 ürün (oturumun okuyabildikleri) */
export async function findProducts(query: string, exclude: string): Promise<{ id: string; name: string; image: string | null }[]> {
    const { perafly } = await requireSession();
    const q = typeof query === "string" ? query.trim().slice(0, 100) : "";
    try {
        const page = await perafly.store.admin.products.list({ ...(q ? { q } : {}), sort: "name", limit: 10 });
        return page.data.filter((product) => product.id !== exclude).map((product) => ({ id: product.id, name: product.name, image: product.images[0]?.src ?? null }));
    } catch (error) {
        if (isPeraflyError(error)) return [];
        throw error;
    }
}

/**
 * İçe aktarma: `step=preview` dosyayı okur ve önizler (`dryRun`), `step=confirm` önizlenen metni aktarır. Önizlemenin
 * metni sayfada gizli bir alanda onaya taşınır.
 */
export async function importProducts(previous: ImportState, form: FormData): Promise<ImportState> {
    const { perafly } = await requireSession();
    const mode: ImportMode = text(form, "mode") === "create" ? "create" : "upsert";
    const step = text(form, "step");
    if (step === "restart") return { step: "upload", mode };
    if (step === "confirm") {
        const raw = form.get("csv");
        const csv = typeof raw === "string" ? raw : "";
        if (!csv.trim()) return { step: "upload", mode, error: T.noCsv };
        try {
            const report = await perafly.store.admin.products.import({ csv, dryRun: false, mode });
            afterStoreWrite();
            return { step: "done", report, mode, fileName: previous.fileName ?? text(form, "fileName") };
        } catch (error) {
            return { ...previous, step: "preview", csv, mode, error: fail(error, undefined, { payload_too_large: T.fileTooBig }).error };
        }
    }
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return { step: "upload", mode, error: T.pickFile };
    // API'nin sınırı BOM'suz metnin UTF-8 baytıdır: dosya ondan büyükse (BOM'un 3 baytı dışında) okunmaz bile
    if (file.size > MAX_IMPORT_BYTES + 3) return { step: "upload", mode, error: T.fileTooBig };
    const csv = (await file.text()).replace(/^\uFEFF/, "");
    if (utf8Bytes(csv) > MAX_IMPORT_BYTES) return { step: "upload", mode, error: T.fileTooBig };
    const fileName = file.name.slice(0, 200);
    try {
        const report = await perafly.store.admin.products.import({ csv, dryRun: true, mode });
        return { step: "preview", report, csv, mode, fileName };
    } catch (error) {
        return { step: "upload", mode, fileName, error: fail(error, undefined, { payload_too_large: T.fileTooBig }).error };
    }
}

/* ─── Kategori ─── */

const categoriesOf = async (perafly: Awaited<ReturnType<typeof requireSession>>["perafly"]): Promise<StoreCategory[]> => perafly.store.admin.categories.list();

/**
 * Kategori ekler ya da değiştirir (`category` varsa). Yeni kategori ve üst kategorisi değişen kategori kardeşlerinin
 * sonuna konur. Görsel alanı ../panel/components/ImageInput.tsx'in girdileridir (`f.image.src`, `f.image.alt`).
 */
export async function saveCategory(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const id = idOf(form, "category");
    const name = text(form, "name").replace(/\s+/g, " ");
    if (!name) return { error: T.categoryName, field: "name", values };
    const parentText = text(form, "parentId");
    const parentId = parentText && ID.test(parentText) ? parentText : null;
    const src = text(form, "f.image.src");
    const alt = text(form, "f.image.alt");
    const input: StoreCategoryInput = {
        name,
        parentId,
        description: text(form, "description") || null,
        image: src ? { src, ...(alt ? { alt } : {}) } : null,
        seo: { title: text(form, "seoTitle") || null, description: text(form, "seoDescription") || null },
    };
    const slug = text(form, "slug").toLowerCase();
    if (slug) input.slug = slug;
    try {
        const all = await categoriesOf(perafly);
        const before = id ? all.find((category) => category.id === id) : undefined;
        if (id && !before) return { error: STORE_FORM.missing, values };
        if (!before || (before.parentId ?? null) !== parentId) input.position = nextPosition(all, parentId);
        if (id) await perafly.store.admin.categories.update(id, input);
        else await perafly.store.admin.categories.create(input);
    } catch (error) {
        return fail(error, values, {}, { "seo.title": "seoTitle", "seo.description": "seoDescription", image: "f.image.src", "image.src": "f.image.src" });
    }
    afterStoreWrite();
    redirect(withParam(STORE_HREF.categories, "done", "category"));
}

/** Kategoriyi siler: ürünler ve indirimler onu kaybeder, alt kategorileri bir düzey yukarı çıkar */
export async function deleteCategory(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const id = idOf(form, "category");
    if (!id) return { error: STORE_FORM.missing };
    try {
        await perafly.store.admin.categories.delete(id);
    } catch (error) {
        return fail(error, typed(form));
    }
    afterStoreWrite();
    redirect(withParam(STORE_HREF.categories, "done", "categoryDeleted"));
}

/** Kategoriyi kardeşleri arasında bir yukarı ya da aşağı taşır (yalnız sırası değişen kardeşler yazılır) */
export async function moveCategory(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const id = idOf(form, "category");
    const direction = text(form, "direction") === "up" ? "up" : "down";
    if (!id) return { error: STORE_FORM.missing };
    try {
        const changes = moveWithin(await categoriesOf(perafly), id, direction);
        for (const change of changes) await perafly.store.admin.categories.update(change.id, { position: change.position });
    } catch (error) {
        return fail(error, typed(form));
    }
    afterStoreWrite();
    return {};
}
