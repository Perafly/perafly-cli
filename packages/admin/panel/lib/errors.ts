/*
 * API "hayır" dediğinde kişiye ne söyleneceği. Hatanın kalıcı kısmı API'nin `code`'udur; cümleler bu panelindir ve
 * arayüzün dilindedir.
 */
import { isPeraflyError, type PeraflyError } from "@perafly/site";
import { UI_LANG, formatNumber, texts } from "../../i18n";
import { labelOf, storeLabels } from "./storeLabels";

const T = texts({
    tr: {
        messages: {
            invalid_credentials: "E-posta adresi ya da parola yanlış.",
            password_token_invalid: "Bu bağlantı artık geçerli değil. Yeni bir bağlantı isteyin.",
            rate_limited: "Çok fazla deneme yapıldı. Biraz bekleyip yeniden deneyin.",
            unauthorized: "Oturumunuz sona erdi. Yeniden giriş yapın.",
            forbidden: "Rolünüz bu işleme izin vermiyor.",
            grant_exceeds_own: "Yalnız kendi rolünüzde olan izinleri verebilirsiniz.",
            cannot_change_self: "Kendi rolünüzü ya da durumunuzu değiştiremez, kendinizi silemezsiniz.",
            user_exists: "Bu e-posta adresiyle bir kullanıcı zaten var.",
            user_not_found: "Bu kullanıcı artık yok.",
            plan_limit_site_users: "Projenin paketi daha fazla kullanıcıya izin vermiyor.",
            role_exists: "Bu adla bir rol zaten var.",
            role_not_found: "Bu rol artık yok.",
            role_in_use: "Bu role sahip kişiler var. Önce onlara başka bir rol verin.",
            role_system: "Yerleşik yönetici rolü değiştirilemez.",
            role_limit: "Proje, açabileceği en fazla rol sayısına ulaştı.",
            collection_not_found: "Bu içerik yok ya da rolünüz onu görmenize izin vermiyor.",
            record_not_found: "Bu kayıt artık yok.",
            relation_not_found: "Bu alanın gösterdiği kayıt bulunamadı.",
            record_too_large: "Kayıt izin verilenden büyük.",
            plan_limit_records: "Projenin paketi daha fazla kayda izin vermiyor.",
            data_quota_exceeded: "Proje bu ayki veri isteği hakkını doldurdu.",
            drafts_disabled: "Bu içerikte taslak yok: her kayıt hemen yayına girer.",
            store_not_set_up: "Bu projede mağaza henüz kurulmadı. Mağaza sayfasından kurun.",
            store_importing: "Eski mağazanın kayıtları aktarılıyor. Biraz sonra yeniden deneyin.",
            store_payments_not_configured: "Mağaza henüz ödeme alamıyor: önce ödeme almayı bağlayın.",
            store_payment_unavailable: "Ödeme hizmetine şu an ulaşılamıyor. Biraz sonra yeniden deneyin.",
            store_payment_key_invalid: "Ödeme anahtarı kabul edilmedi. Anahtarı denetleyip yeniden bağlayın.",
            store_payment_in_progress: "Müşteri şu an bu siparişi ödüyor. Ödeme bitince yeniden deneyin.",
            store_cart_invalid: "Sepetteki bazı ürünler alınamıyor.",
            store_out_of_stock: "Ürün stokta yok.",
            store_product_unavailable: "Ürün satışta değil.",
            store_discount_invalid: "İndirim kodu geçerli değil.",
            store_min_subtotal: "Sepet, siparişin en düşük tutarına ulaşmadı.",
            store_shipping_unavailable: "Bu adrese gönderim yapılmıyor.",
            store_price_changed: "Fiyatlar bu arada değişti. Toplamı yeniden denetleyin.",
            store_order_state: "Sipariş bu işlem için uygun durumda değil.",
            store_refund_exceeds: "İade tutarı, iade edilebilecek tutardan fazla.",
            store_refund_failed: "İade ödeme hizmetinde gerçekleşmedi. Yeniden deneyin ya da ödeme hesabınızı denetleyin.",
            store_slug_taken: "Bu adres (kısa ad) başka bir kayıtta kullanılıyor. Başka bir tane yazın.",
            store_code_taken: "Bu indirim kodu zaten var. Başka bir kod yazın.",
            store_stock_conflict: "Stok bu arada değişti. Sayfayı yenileyip yeniden deneyin.",
            store_conflict: "Bu kayıt aynı anda başka biri tarafından değiştirildi. Sayfayı yenileyip yeniden deneyin.",
            store_variant_in_use: "Bu seçeneğin stoku ödenmemiş bir siparişte tutuluyor; şimdi kaldırılamaz.",
            plan_limit_store_products: "Projenin paketi daha fazla ürüne izin vermiyor.",
            plan_feature_unavailable: "Bu özellik projenin paketinde yok.",
            extension_not_connected: "Bu uzantı bağlı değil. Önce bağlayın.",
            not_found: "Bu kayıt artık yok. Sayfayı yenileyin.",
            team_suspended: "Takım askıya alındı; şu an değişiklik yapılamaz.",
            payload_too_large: "Gönderilen veri izin verilenden büyük.",
            network_error: "Sunucuya ulaşılamadı. Yeniden deneyin.",
        } as Record<string, string>,
        invalid: "Bu değer kabul edilmedi.",
        retry: (minutes: number) => `Çok fazla deneme yapıldı. ${minutes} dakika sonra yeniden deneyin.`,
        unknown: "Bir sorun oluştu. Yeniden deneyin.",
        importingIn: (minutes: number) => `Eski mağazanın kayıtları aktarılıyor. ${minutes} dakika sonra yeniden deneyin.`,
        available: (count: string) => `Stokta yalnız ${count} adet var.`,
        stockNow: (count: string) => `Stok bu arada değişti: şimdi ${count} adet. Sayfayı yenileyip yeniden deneyin.`,
        stockUntracked: "Stok bu arada değişti: artık takip edilmiyor. Sayfayı yenileyip yeniden deneyin.",
        productLimit: (limit: string) => `Projenin paketi en çok ${limit} ürüne izin veriyor. Daha fazlası için paketi yükseltin.`,
        discountReason: (reason: string) => `İndirim kodu geçerli değil: ${reason}.`,
        orderState: (state: string) => `Sipariş bu işlem için uygun durumda değil (şu an: ${state}).`,
    },
    en: {
        messages: {
            invalid_credentials: "Wrong email address or password.",
            password_token_invalid: "This link is no longer valid. Request a new one.",
            rate_limited: "Too many attempts. Wait a moment and try again.",
            unauthorized: "Your session has ended. Sign in again.",
            forbidden: "Your role doesn't allow this.",
            grant_exceeds_own: "You can only grant permissions that your own role has.",
            cannot_change_self: "You can't change your own role or status, or delete yourself.",
            user_exists: "A user with this email address already exists.",
            user_not_found: "This user no longer exists.",
            plan_limit_site_users: "The project's plan doesn't allow more users.",
            role_exists: "A role with this name already exists.",
            role_not_found: "This role no longer exists.",
            role_in_use: "Some people have this role. Give them another role first.",
            role_system: "The built-in admin role can't be changed.",
            role_limit: "The project has reached its maximum number of roles.",
            collection_not_found: "This content doesn't exist, or your role doesn't let you see it.",
            record_not_found: "This record no longer exists.",
            relation_not_found: "The record this field points to wasn't found.",
            record_too_large: "The record is larger than allowed.",
            plan_limit_records: "The project's plan doesn't allow more records.",
            data_quota_exceeded: "The project has used up this month's data requests.",
            drafts_disabled: "This content has no drafts: every record goes live right away.",
            store_not_set_up: "This project's store isn't set up yet. Set it up from the Store page.",
            store_importing: "The old store's records are being imported. Try again in a moment.",
            store_payments_not_configured: "The store can't take payments yet: connect payments first.",
            store_payment_unavailable: "The payment service can't be reached right now. Try again in a moment.",
            store_payment_key_invalid: "The payment key wasn't accepted. Check the key and connect it again.",
            store_payment_in_progress: "The customer is paying for this order right now. Try again when the payment is over.",
            store_cart_invalid: "Some products in the cart can't be bought.",
            store_out_of_stock: "The product is out of stock.",
            store_product_unavailable: "The product isn't on sale.",
            store_discount_invalid: "The discount code isn't valid.",
            store_min_subtotal: "The cart hasn't reached the minimum order amount.",
            store_shipping_unavailable: "The store doesn't ship to this address.",
            store_price_changed: "Prices changed in the meantime. Check the total again.",
            store_order_state: "The order isn't in the right state for this.",
            store_refund_exceeds: "The refund is more than the amount that can be refunded.",
            store_refund_failed: "The refund didn't go through at the payment service. Try again or check your payment account.",
            store_slug_taken: "This address (slug) is used by another record. Enter a different one.",
            store_code_taken: "This discount code already exists. Enter a different code.",
            store_stock_conflict: "The stock changed in the meantime. Reload the page and try again.",
            store_conflict: "Someone else changed this record at the same time. Reload the page and try again.",
            store_variant_in_use: "This option's stock is held by an unpaid order, so it can't be removed now.",
            plan_limit_store_products: "The project's plan doesn't allow more products.",
            plan_feature_unavailable: "This feature isn't included in the project's plan.",
            extension_not_connected: "This extension isn't connected. Connect it first.",
            not_found: "This item no longer exists. Reload the page.",
            team_suspended: "The team is suspended, so changes can't be made right now.",
            payload_too_large: "What was sent is larger than allowed.",
            network_error: "Couldn't reach the server. Try again.",
        },
        invalid: "This value wasn't accepted.",
        retry: (minutes: number) => `Too many attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
        unknown: "Something went wrong. Try again.",
        importingIn: (minutes: number) => `The old store's records are being imported. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
        available: (count: string) => `Only ${count} left in stock.`,
        stockNow: (count: string) => `The stock changed in the meantime: it's now ${count}. Reload the page and try again.`,
        stockUntracked: "The stock changed in the meantime: it's no longer tracked. Reload the page and try again.",
        productLimit: (limit: string) => `The project's plan allows at most ${limit} products. Upgrade the plan for more.`,
        discountReason: (reason: string) => `The discount code isn't valid: ${reason}.`,
        orderState: (state: string) => `The order isn't in the right state for this (it's now: ${state}).`,
    },
});

export interface Failure {
    message: string;
    /** Bir doğrulama hatasında API'nin reddettiği alan (`title`, `cover.src`) */
    field?: string;
}

/**
 * Bir API hatasını gösterilecek bir şeye çevirir. API hatası olmayan her şey bir hatadır (ya da Next.js'in kendi
 * yönlendirme işaretidir) ve yeniden fırlatılır.
 */
export const failure = (error: unknown): Failure => {
    if (!isPeraflyError(error)) throw error;
    if (error.code === "validation_error") return { message: error.detail || T.invalid, field: error.field };
    if (error.code === "rate_limited" && error.retryAfter) return { message: T.retry(Math.ceil(error.retryAfter / 60)) };
    const detailed = details(error);
    // Mağazanın alan taşıyan çakışmaları (`store_slug_taken`, `store_code_taken`) alanın yanında gösterilir
    const field = typeof error.problem.field === "string" ? error.problem.field : undefined;
    return { message: detailed ?? T.messages[error.code] ?? T.unknown, ...(field ? { field } : {}) };
};

const count = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null);

/**
 * Hatanın ek bilgisiyle daha açık cümle (docs/API.md §24 hata kodları): kalan stok, paketin ürün sınırı, indirimin neden
 * geçmediği, siparişin şimdiki durumu, aktarmanın ne kadar süreceği. Tutar taşıyan ekler (`minSubtotalMinor`,
 * `refundableMinor`, `totalMinor`) burada yazılmaz: para birimini ekran bilir, gerekirse kendi cümlesini `fail()`'e
 * verir.
 */
const details = (error: PeraflyError): string | null => {
    const extra = error.problem;
    const labels = storeLabels(UI_LANG);
    switch (error.code) {
        case "store_importing": {
            const seconds = count(extra.retryAfterSeconds) ?? count(error.retryAfter);
            return seconds ? T.importingIn(Math.max(1, Math.ceil(seconds / 60))) : null;
        }
        case "store_out_of_stock": {
            const available = count(extra.available);
            return available ? T.available(formatNumber(available)) : null;
        }
        case "store_stock_conflict":
            return extra.available === null ? T.stockUntracked : count(extra.available) !== null ? T.stockNow(formatNumber(count(extra.available) as number)) : null;
        case "plan_limit_store_products": {
            const limit = count(extra.limit);
            return limit !== null ? T.productLimit(formatNumber(limit)) : null;
        }
        case "store_discount_invalid":
            return typeof extra.reason === "string" && extra.reason ? T.discountReason(labelOf(labels.discountProblem, extra.reason).toLocaleLowerCase(UI_LANG)) : null;
        case "store_order_state":
            return typeof extra.state === "string" && extra.state ? T.orderState(labelOf(labels.orderStatus, extra.state)) : null;
        default:
            return null;
    }
};

/**
 * Bir hata kodunun cümlesi; kod tanınmıyorsa genel cümle. Hatanın kendisi elde olmayan yer içindir: bir indirme
 * rotasının (../../next/store/products/export.ts) listeye `?error=<kod>` ile dönmesi gibi.
 */
export const messageOf = (code: string | null | undefined): string => (code && Object.prototype.hasOwnProperty.call(T.messages, code) ? T.messages[code] : T.unknown);
