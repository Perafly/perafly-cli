/*
 * API "hayır" dediğinde kişiye ne söyleneceği. Hatanın kalıcı kısmı API'nin `code`'udur; cümleler bu panelindir.
 */
import { isPeraflyError } from "@perafly/site";

const MESSAGES: Record<string, string> = {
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
    network_error: "Sunucuya ulaşılamadı. Yeniden deneyin."
};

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
    if (error.code === "validation_error") return { message: error.detail || "Bu değer kabul edilmedi.", field: error.field };
    if (error.code === "rate_limited" && error.retryAfter) return { message: `Çok fazla deneme yapıldı. ${Math.ceil(error.retryAfter / 60)} dakika sonra yeniden deneyin.` };
    return { message: MESSAGES[error.code] ?? "Bir sorun oluştu. Yeniden deneyin." };
};
