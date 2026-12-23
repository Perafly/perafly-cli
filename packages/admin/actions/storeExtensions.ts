"use server";

/*
 * Uzantılar ve yapay zekâ asistanı: Ayarlar → Uzantılar'ın, Ayarlar → Yapay zekâ asistanı'nın ve Satış araçları'nın
 * işlemleri (../next/settings/extensions/*, ../next/settings/assistant.tsx, ../next/store/selling-tools.tsx,
 * ../panel/store/extensions/*). Kalıp ve ortak parçalar ./storeShared.ts'dedir.
 *
 * Bağlama, ayar değiştirme, ayırma ve uzantı işlemleri `users` iznini ve uzantının dışarı gönderdiği verinin mağaza
 * izinlerini ister (backend docs/API.md §25.6; uzantının `manageable` alanı); asistan bağlantısını kişi kendisininkini,
 * kullanıcıları yöneten herkesinkini kaldırabilir. Bunlara API karar verir: işlemler rolü denetlemez.
 *
 * Sır: bağlanınca (`connectExtension`) ya da yenilenince (`rotate-secret`) API imza sırrını yalnız o cevapta, bir kez
 * verir. Sır cevabın `secret` alanında sayfaya bir kez gider (../panel/store/extensions/SecretPanel.tsx gösterir); formun
 * yazılanlarına (`values`), adrese ve günlüğe hiçbir zaman girmez.
 */
import { refresh } from "next/cache";
import { isPeraflyError } from "@perafly/site";
import { UI_LANG, texts } from "../i18n";
import { requireSession } from "../panel/lib/session";
import type { FormState } from "../panel/lib/state";
import { actionSuccessText, isActionName, isExtensionSlug, resultErrorText, settingsFieldMap, settingsFrom, testLimitText, typedSettings } from "../panel/store/extensions/catalog";
import { STORE_FORM, fail, text } from "./storeShared";

const T = texts({
    tr: {
        connected: "Uzantı bağlandı.",
        assistantOn: "Asistan bağlantıları açıldı. Aşağıdaki adresle asistanınızı bağlayabilirsiniz.",
        saved: "Ayarlar kaydedildi.",
        disconnected: "Uzantı ayrıldı.",
        revoked: "Bağlantı kaldırıldı. Asistan artık siteye erişemez.",
        done: "İşlem tamamlandı.",
        actionFailed: "İşlem tamamlanamadı. Ayarları denetleyip yeniden deneyin.",
        required: "Bu alanı doldurun.",
        invalid: "Listedeki seçeneklerden birini seçin.",
        unknown: "Bu uzantı bulunamadı. Sayfayı yenileyip yeniden deneyin.",
    },
    en: {
        connected: "Extension connected.",
        assistantOn: "Assistant connections are on. Use the address below to connect your assistant.",
        saved: "Settings saved.",
        disconnected: "Extension disconnected.",
        revoked: "Connection removed. The assistant can no longer reach the site.",
        done: "Done.",
        actionFailed: "That didn't work. Check the settings and try again.",
        required: "Fill in this field.",
        invalid: "Pick one of the options in the list.",
        unknown: "This extension wasn't found. Reload the page and try again.",
    },
});

const slugOf = (form: FormData): string => {
    const slug = text(form, "extension");
    return isExtensionSlug(slug) ? slug : "";
};

/**
 * Bir uzantıyı bağlar ya da bağlı uzantının ayarlarını kaydeder (`extension`: kısa adı; ayarlar `setting.<ad>`
 * girdilerinden, uzantının şemasıyla okunur). Şema API'den okunur: tarayıcının gönderdiğine güvenilmez.
 */
export async function connectExtension(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const slug = slugOf(form);
    if (!slug) return { error: T.unknown };
    let notice: string;
    let secret: string | undefined;
    try {
        const extension = await perafly.extensions.get(slug);
        const schema = extension.settingsSchema ?? [];
        const values = typedSettings(schema, form);
        const parsed = settingsFrom(schema, form);
        if (!parsed.ok) return { error: parsed.reason === "required" ? T.required : T.invalid, field: parsed.field, values };
        try {
            const answer = await perafly.extensions.connect(slug, schema.length ? parsed.settings : undefined);
            secret = typeof answer.secret === "string" && answer.secret ? answer.secret : undefined;
        } catch (error) {
            return fail(error, values, {}, settingsFieldMap(schema));
        }
        notice = extension.connected ? T.saved : slug === "assistant" ? T.assistantOn : T.connected;
    } catch (error) {
        if (isPeraflyError(error) && (error.status === 404 || error.status === 400)) return { error: T.unknown };
        return fail(error);
    }
    refresh();
    return secret ? { notice, secret } : { notice };
}

/** Bir uzantıyı ayırır (`extension`): hemen durur, sırrı ve bağlantıları silinir */
export async function disconnectExtension(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const slug = slugOf(form);
    if (!slug) return { error: STORE_FORM.missing };
    try {
        await perafly.extensions.disconnect(slug);
    } catch (error) {
        return fail(error);
    }
    refresh();
    return { notice: T.disconnected };
}

/**
 * Bağlı uzantının bir işlemi (`extension`, basılan düğmenin `action`'ı): deneme teslimi (`test`) ya da imza sırrını
 * yenilemek (`rotate-secret`; yenisi bir kez döner). API'nin `ok: false` cevabı hatadır; iletisi bir makine kodudur ve
 * cümlesiyle gösterilir (../panel/store/extensions/catalog.ts `resultErrorText`). Deneme sınırında (429) bekleme süresi ve
 * hangi sınır olduğu söylenir (`testLimitText`).
 */
export async function runExtensionAction(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const slug = slugOf(form);
    const action = text(form, "action");
    if (!slug || !isActionName(action)) return { error: STORE_FORM.missing };
    let answer: FormState;
    try {
        const result = await perafly.extensions.action(slug, action);
        const message = typeof result.message === "string" && result.message.trim() ? result.message.trim() : null;
        // Başarısız denemenin iletisi bir makine kodudur (`http_500`, `mail_unavailable`): cümlesi gösterilir
        if (!result.ok) answer = { error: message ? resultErrorText(message, UI_LANG) : T.actionFailed };
        else {
            const notice = actionSuccessText(slug, action, message, UI_LANG) ?? T.done;
            answer = typeof result.secret === "string" && result.secret ? { notice, secret: result.secret } : { notice };
        }
    } catch (error) {
        // Deneme sınırı (10 dakikada 10; deneme raporu günde 5): genel "dakika sonra" cümlesi günlük hakkı anlatmaz
        if (isPeraflyError(error, "rate_limited")) {
            const extra = error.problem.retryAfterSeconds;
            return { error: testLimitText(slug, error.retryAfter ?? (typeof extra === "number" ? extra : null), UI_LANG) };
        }
        return fail(error);
    }
    refresh();
    return answer;
}

/** Bir yapay zekâ asistanı bağlantısını kaldırır (basılan düğmenin `connection`'ı): belirteçleri hemen durur */
export async function revokeAssistantConnection(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const id = text(form, "connection");
    if (!id || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return { error: STORE_FORM.missing };
    try {
        await perafly.assistant.revoke(id);
    } catch (error) {
        return fail(error);
    }
    refresh();
    return { notice: T.revoked };
}
