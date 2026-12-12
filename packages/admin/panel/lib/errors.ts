/*
 * API "hayır" dediğinde kişiye ne söyleneceği. Hatanın kalıcı kısmı API'nin `code`'udur; cümleler bu panelindir ve
 * arayüzün dilindedir.
 */
import { isPeraflyError } from "@perafly/site";
import { texts } from "../../i18n";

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
            store_not_set_up: "Bu projede mağaza kurulu değil.",
            store_order_state: "Sipariş bu işlem için uygun durumda değil. Yalnız ödenmiş siparişler kargoya verilebilir.",
            network_error: "Sunucuya ulaşılamadı. Yeniden deneyin.",
        } as Record<string, string>,
        invalid: "Bu değer kabul edilmedi.",
        retry: (minutes: number) => `Çok fazla deneme yapıldı. ${minutes} dakika sonra yeniden deneyin.`,
        unknown: "Bir sorun oluştu. Yeniden deneyin.",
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
            store_not_set_up: "This project doesn't have a store set up.",
            store_order_state: "The order isn't in the right state for this. Only paid orders can be marked as shipped.",
            network_error: "Couldn't reach the server. Try again.",
        },
        invalid: "This value wasn't accepted.",
        retry: (minutes: number) => `Too many attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
        unknown: "Something went wrong. Try again.",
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
    return { message: T.messages[error.code] ?? T.unknown };
};
