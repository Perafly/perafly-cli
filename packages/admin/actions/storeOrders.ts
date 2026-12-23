"use server";

/*
 * Siparişler ve müşteriler: Siparişler ekranlarının işlemleri (../next/store/orders/*, ../next/store/customers/*,
 * ../panel/store/orders/*). Kalıp ve ortak parçalar ./storeShared.ts'dedir. İade ve ödenmiş siparişin iptali işlem
 * anahtarı ister (`idempotencyKey(form)`; sayfa gizli girdiye `newIdempotencyKey()` koyar). İzinlere API karar verir
 * (`store.orders`, `store.customers`, `store.refunds`).
 *
 * Kargo, iptal ve iade yan panelden gönderilir (siparişin sayfası `?act=ship|cancel|refund`): başarıda siparişin
 * sayfasına `?done=…` ile dönülür, panel kapanır, sayfa iletiyi gösterir. Hata panelde, formun başında görünür.
 */
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { isPeraflyError } from "@perafly/site";
import { texts } from "../i18n";
import { requireSession } from "../panel/lib/session";
import type { FormState } from "../panel/lib/state";
import { storeItemHref } from "../panel/shell/model";
import { CARRIER_MAX, TRACKING_NUMBER_MAX, isTrackingUrl, lineLimits, lineQuantities } from "../panel/store/orders/rules";
import { STORE_FORM, afterStoreWrite, checked, fail, idempotencyKey, moneyField, tagsField, text, typed } from "./storeShared";

const T = texts({
    tr: {
        noteMissing: "Notu yazın.",
        noteLong: "Not en çok 2000 karakter olabilir.",
        noted: "Not eklendi.",
        quantity: "Adedi 0 ile satırda kalan adet arasında bir tamsayı olarak yazın.",
        restockQuantity: "Stoğa dönecek adedi 0 ile satırın adedi arasında bir tamsayı olarak yazın.",
        nothingToShip: "Kargoya verilecek en az bir ürün seçin.",
        trackingUrl: "Takip adresini http:// ya da https:// ile başlayan tam bir adres olarak yazın.",
        refundPending: "Bekleyen iade sonuçlanmadan sipariş kargoya verilemez.",
        long: (max: number) => `En çok ${max} karakter yazılabilir.`,
        refundAmount: "İade tutarı sıfırdan büyük olmalıdır.",
        customerSaved: "Müşteri kaydedildi.",
    },
    en: {
        noteMissing: "Write the note.",
        noteLong: "The note can be at most 2,000 characters.",
        noted: "Note added.",
        quantity: "Enter a whole number between 0 and the quantity left on the line.",
        restockQuantity: "Enter a whole number between 0 and the line's quantity to put back in stock.",
        nothingToShip: "Choose at least one item to ship.",
        trackingUrl: "Write the tracking URL as a full address starting with http:// or https://.",
        refundPending: "The order can't ship until the pending refund is settled.",
        long: (max: number) => `At most ${max} characters.`,
        refundAmount: "The refund amount must be more than zero.",
        customerSaved: "Customer saved.",
    },
});

const MAX_NOTE = 2000;
const MAX_REASON = 500;

/** Siparişin sayfası, işlem bitince (`done`: sayfanın göstereceği ileti) */
const orderPage = (id: string, done: "shipped" | "cancelled" | "refunded"): string => `${storeItemHref("order", id)}?done=${done}`;

/** Siparişin zaman çizelgesine iç not ekler (`order`, `text`); müşteri görmez */
export async function addOrderNote(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const id = text(form, "order");
    const note = text(form, "text");
    if (!id) return { error: STORE_FORM.missing };
    if (!note) return { error: T.noteMissing, field: "text", values };
    if (note.length > MAX_NOTE) return { error: T.noteLong, field: "text", values };
    try {
        await perafly.store.admin.orders.note(id, note);
    } catch (error) {
        return fail(error, values, {}, { text: "text" });
    }
    // Sipariş vitrinin önbelleğinde değildir: yalnız sayfa tazelenir
    refresh();
    return { notice: T.noted };
}

/**
 * Siparişi (ya da bazı satırlarını) kargoya verir. Form: `order`; her satır için `left:<satır>` (kalan, gizli) ve
 * `qty:<satır>` (gönderilecek adet); `carrier`, `trackingNumber`, `trackingUrl`, `notify`. Her satırın kalanının
 * tamamı seçildiyse API'ye satır gönderilmez (kalan her şey gider).
 */
export async function shipOrder(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const id = text(form, "order");
    if (!id) return { error: STORE_FORM.missing };
    const limits = lineLimits(form.entries(), "left:");
    const picked = lineQuantities((name) => text(form, name), "qty:", limits);
    if (!picked.ok) return { error: T.quantity, field: picked.field, values };
    if (!picked.value.length) return { error: T.nothingToShip, field: limits[0] ? `qty:${limits[0].id}` : undefined, values };
    const carrier = text(form, "carrier");
    const trackingNumber = text(form, "trackingNumber");
    const trackingUrl = text(form, "trackingUrl");
    if (carrier.length > CARRIER_MAX) return { error: T.long(CARRIER_MAX), field: "carrier", values };
    if (trackingNumber.length > TRACKING_NUMBER_MAX) return { error: T.long(TRACKING_NUMBER_MAX), field: "trackingNumber", values };
    if (trackingUrl && !isTrackingUrl(trackingUrl)) return { error: T.trackingUrl, field: "trackingUrl", values };
    // API'nin alan yolu (`lines[1].quantity`) formdaki girdiye çevrilir
    const fields: Record<string, string> = { carrier: "carrier", trackingNumber: "trackingNumber", trackingUrl: "trackingUrl" };
    picked.value.forEach((entry, index) => {
        fields[`lines[${index}].quantity`] = `qty:${entry.line}`;
        fields[`lines[${index}].line`] = `qty:${entry.line}`;
    });
    try {
        await perafly.store.admin.orders.fulfill(id, {
            ...(picked.all ? {} : { lines: picked.value }),
            ...(carrier ? { carrier } : {}),
            ...(trackingNumber ? { trackingNumber } : {}),
            ...(trackingUrl ? { trackingUrl } : {}),
            notify: checked(form, "notify"),
        });
    } catch (error) {
        // Sayfa açıldıktan sonra başlayan bir iade: ham durum kodu yerine nedeni söylenir
        if (isPeraflyError(error, "store_order_state") && error.problem.state === "refund_pending") return { error: T.refundPending, values };
        return fail(error, values, {}, fields);
    }
    redirect(orderPage(id, "shipped"));
}

/**
 * Siparişi iptal eder. Ödenmemiş siparişte ödeme oturumu kapanır; ödenmiş ve gönderilmemiş siparişte önce kalan tutar
 * iade edilir (API iade iznini ve işlem anahtarını ister). Form: `order`, `reason`, `restock`, `notify`,
 * `idempotencyKey`. Stok dönebileceği için vitrinin katalog önbelleği de tazelenir.
 */
export async function cancelOrder(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const id = text(form, "order");
    if (!id) return { error: STORE_FORM.missing };
    const reason = text(form, "reason");
    if (reason.length > MAX_REASON) return { error: T.long(MAX_REASON), field: "reason", values };
    try {
        await perafly.store.admin.orders.cancel(
            id,
            { ...(reason ? { reason } : {}), restock: checked(form, "restock"), notify: checked(form, "notify") },
            { idempotencyKey: idempotencyKey(form) }
        );
    } catch (error) {
        return fail(error, values, {}, { reason: "reason" });
    }
    afterStoreWrite();
    redirect(orderPage(id, "cancelled"));
}

/**
 * Siparişin tamamını ya da bir kısmını iade eder. Form: `order`, `amount` (ana birim; boşsa kalan her şey), `reason`,
 * her satır için `restockMax:<satır>` (gizli) ve `restock:<satır>` (stoğa dönecek adet), `notify`, `idempotencyKey`.
 * İade ödeme sağlayıcısı onaylayana dek bekler; sayfa bunu gösterir.
 */
export async function refundOrder(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const id = text(form, "order");
    if (!id) return { error: STORE_FORM.missing };
    const amount = moneyField(form, "amount");
    if (amount === undefined) return { error: STORE_FORM.amount, field: "amount", values };
    if (amount === 0) return { error: T.refundAmount, field: "amount", values };
    const reason = text(form, "reason");
    if (reason.length > MAX_REASON) return { error: T.long(MAX_REASON), field: "reason", values };
    const restock = lineQuantities((name) => text(form, name), "restock:", lineLimits(form.entries(), "restockMax:"));
    if (!restock.ok) return { error: T.restockQuantity, field: restock.field, values };
    const fields: Record<string, string> = { amountMinor: "amount", reason: "reason" };
    restock.value.forEach((entry, index) => {
        fields[`restock[${index}].quantity`] = `restock:${entry.line}`;
        fields[`restock[${index}].line`] = `restock:${entry.line}`;
    });
    try {
        await perafly.store.admin.orders.refund(
            id,
            { ...(amount !== null ? { amountMinor: amount } : {}), ...(reason ? { reason } : {}), ...(restock.value.length ? { restock: restock.value } : {}), notify: checked(form, "notify") },
            { idempotencyKey: idempotencyKey(form) }
        );
    } catch (error) {
        return fail(error, values, {}, fields);
    }
    afterStoreWrite();
    redirect(orderPage(id, "refunded"));
}

/**
 * Müşterinin adını, telefonunu, notunu, etiketlerini ve e-posta iznini değiştirir. Sipariş sayısı ve harcama salt
 * okunurdur. Boş ad gönderilmez (ad silinemez); boş telefon ve not silinir.
 */
export async function updateCustomer(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const id = text(form, "customer");
    if (!id) return { error: STORE_FORM.missing };
    const name = text(form, "name");
    const phone = text(form, "phone");
    const note = text(form, "note");
    if (name.length > 200) return { error: T.long(200), field: "name", values };
    if (phone.length > 40) return { error: T.long(40), field: "phone", values };
    if (note.length > MAX_NOTE) return { error: T.noteLong, field: "note", values };
    try {
        await perafly.store.admin.customers.update(id, {
            ...(name ? { name } : {}),
            phone: phone || null,
            note: note || null,
            tags: tagsField(form, "tags"),
            acceptsMarketing: checked(form, "acceptsMarketing"),
        });
    } catch (error) {
        return fail(error, values, {}, { name: "name", phone: "phone", note: "note", tags: "tags", acceptsMarketing: "acceptsMarketing" });
    }
    // Müşteri vitrinin önbelleğinde değildir: yalnız sayfa tazelenir
    refresh();
    return { notice: T.customerSaved };
}
