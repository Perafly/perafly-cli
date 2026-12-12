"use server";

/*
 * Panelin yaptığı her şey, Server Action olarak.
 *
 * Her eylem sunucuda çalışır, oturum belirtecini `HttpOnly` çerezden alır (lib/admin/session.ts) ve açık API'yi o
 * kullanıcı olarak çağırır. Rolün neye izin verdiğine API karar verir; eylemler izinleri kendileri denetlemez ve
 * projenin gizli anahtarını hiçbir zaman kullanmaz. Tarayıcı yalnız formu ve cevabı görür.
 *
 * Eylem bir `FormState` ile cevap verir (gösterilecek hata ya da bildirim) ya da yönlendirir.
 */
import { randomBytes } from "node:crypto";
import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { SINGLE, canMedia, isPeraflyError, type Field, type Fields } from "@perafly/site";
import { collectionTag } from "@perafly/site/next";
import { texts } from "../i18n";
import { failure } from "../panel/lib/errors";
import { pathLabel, recordBody, submittedValues, topLevelField, type FormValues } from "../panel/lib/fields";
import { grantsFromForm } from "../panel/lib/grants";
import { isSitePath, isStoreCurrency, isWebUrl, minorFromMajor } from "../panel/lib/store";
import { ADMIN, LOGIN, endSession, getSession, requireSession, startSession, visitor } from "../panel/lib/session";
import type { FormState } from "../panel/lib/state";
import { IMAGE_EXTENSIONS, MAX_UPLOAD_BYTES, fileStem, sitePath, sniffImage } from "../panel/lib/upload";
import { validationMessage } from "../panel/lib/validation";

/* ─── Metinler ─── */

const T = texts({
    tr: {
        signInMissing: "E-posta adresinizi ve parolanızı yazın.",
        emailMissing: "E-posta adresinizi yazın.",
        resetSent: "Bu adres bir kullanıcıya aitse, parola belirleme bağlantısı e-postayla gönderildi.",
        passwordShort: (min: number) => `Parola en az ${min} karakter olmalı.`,
        passwordMismatch: "İki parola aynı değil.",
        unpublished: "Yayından kaldırıldı. Taslak duruyor.",
        recordGone: "Bu kayıt artık yok.",
        fillOne: "En az bir alanı doldurun.",
        nothingToSave: "Kaydedilecek bir değişiklik yok.",
        published: "Yayınlandı. Site birkaç saniye içinde güncellenir.",
        draftSaved: "Taslak kaydedildi. Sitede görünmesi için yayınlayın.",
        saved: "Kaydedildi. Site birkaç saniye içinde güncellenir.",
        uploadDenied: "Rolünüz dosya yüklemeye izin vermiyor.",
        pickImage: "Bir görsel seçin.",
        imageTooBig: (limit: number) => `Görsel en çok ${limit} MB olabilir.`,
        notImage: "Bu dosya bir görsel değil. JPEG, PNG, WebP, AVIF ya da GIF yükleyin.",
        deleteDenied: "Rolünüz dosya silmeye izin vermiyor.",
        badPath: "Dosya yolu geçersiz.",
        refreshed: "Site tazelendi. Sayfalar bir sonraki açılışta güncel içerikle gelir.",
        inviteMissing: "Bir e-posta adresi yazın ve bir rol seçin.",
        invited: (email: string) => `Davet ${email} adresine gönderildi.`,
        userDeleted: "Kullanıcı silindi.",
        userDisabled: "Bu kişi artık oturum açamaz.",
        userEnabled: "Bu kişi yeniden oturum açabilir.",
        pickRole: "Bir rol seçin.",
        roleChanged: "Rol değiştirildi.",
        roleGone: "Bu rol artık yok.",
        nameMissing: "Adınızı yazın.",
        accountSaved: "Kaydedildi.",
        wrongPassword: "Şimdiki parola doğru değil.",
        passwordChanged: "Parola değiştirildi. Diğer oturumlarınız kapatıldı.",
        storeCurrency: "Bir para birimi seçin.",
        storeAmount: "Tutarı 49,90 gibi yazın: en çok iki ondalık basamak, binlik ayırıcı olmadan.",
        storePath: "Sitede bir yol yazın: / ile başlar, boşluk içermez (ör. /siparis).",
        storeSaved: "Mağaza ayarları kaydedildi.",
        trackingUrl: "Takip adresi http:// ya da https:// ile başlamalı.",
        shipped: "Sipariş kargoya verildi.",
        shippedNotified: "Sipariş kargoya verildi ve müşteriye e-posta gönderildi.",
        orderMissing: "Bu sipariş mağazanın siparişleri arasında bulunamadı; kargoya verilemedi.",
    },
    en: {
        signInMissing: "Enter your email address and password.",
        emailMissing: "Enter your email address.",
        resetSent: "If this address belongs to a user, a link to set a password has been emailed.",
        passwordShort: (min: number) => `The password must be at least ${min} characters.`,
        passwordMismatch: "The two passwords don't match.",
        unpublished: "Unpublished. The draft is kept.",
        recordGone: "This record no longer exists.",
        fillOne: "Fill in at least one field.",
        nothingToSave: "There are no changes to save.",
        published: "Published. The site updates within a few seconds.",
        draftSaved: "Draft saved. Publish it to show it on the site.",
        saved: "Saved. The site updates within a few seconds.",
        uploadDenied: "Your role doesn't allow uploading files.",
        pickImage: "Choose an image.",
        imageTooBig: (limit: number) => `Images can be at most ${limit} MB.`,
        notImage: "This file isn't an image. Upload a JPEG, PNG, WebP, AVIF or GIF.",
        deleteDenied: "Your role doesn't allow deleting files.",
        badPath: "The file path isn't valid.",
        refreshed: "Site refreshed. Pages show the latest content the next time they're opened.",
        inviteMissing: "Enter an email address and choose a role.",
        invited: (email: string) => `Invitation sent to ${email}.`,
        userDeleted: "User deleted.",
        userDisabled: "This person can no longer sign in.",
        userEnabled: "This person can sign in again.",
        pickRole: "Choose a role.",
        roleChanged: "Role changed.",
        roleGone: "This role no longer exists.",
        nameMissing: "Enter your name.",
        accountSaved: "Saved.",
        wrongPassword: "The current password isn't correct.",
        passwordChanged: "Password changed. Your other sessions were signed out.",
        storeCurrency: "Choose a currency.",
        storeAmount: "Enter the amount like 49.90: at most two decimal places, no thousands separator.",
        storePath: "Enter a path on the site: it starts with / and has no spaces (e.g. /order).",
        storeSaved: "Store settings saved.",
        trackingUrl: "The tracking URL must start with http:// or https://.",
        shipped: "Order marked as shipped.",
        shippedNotified: "Order marked as shipped. The customer was emailed.",
        orderMissing: "This order wasn't found among the store's orders, so it couldn't be marked as shipped.",
    },
});

/* ─── Yardımcılar ─── */

const text = (form: FormData, name: string): string => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
};

/** Parola, yazıldığı gibi: baştaki ve sondaki boşluk da parolanın parçasıdır */
const password = (form: FormData, name: string): string => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
};

/** Sayfaya hiçbir zaman geri gönderilmeyen alanlar */
const PRIVATE = new Set(["password", "confirm", "currentPassword", "newPassword", "token"]);

/** Kişinin yazdıkları: hatadan sonra formu yeniden göstermek için */
const typed = (form: FormData): FormValues => {
    const out: FormValues = {};
    for (const [name, value] of form.entries()) {
        if (typeof value === "string" && !name.startsWith("$") && !PRIVATE.has(name)) out[name] = value;
    }
    return out;
};

/** API hatası, form cevabı olarak. Başka her şeyi (hata, yönlendirme) `failure` yeniden fırlatır */
const fail = (error: unknown, values?: FormValues, overrides: Record<string, string> = {}): FormState => {
    const { message, field } = failure(error);
    const code = (error as { code?: string }).code;
    // Alan hatasının açıklaması API'den İngilizce gelir (lib/admin/validation.ts)
    const shown = isPeraflyError(error, "validation_error") ? validationMessage(error.detail) : message;
    return { error: (code && overrides[code]) || shown, field: topLevelField(field), path: field, values };
};

const MIN_PASSWORD = 8;

/* ─── Oturum açma ve kapama ─── */

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
    const email = text(form, "email");
    const secret = password(form, "password");
    if (!email || !secret) return { error: T.signInMissing, values: { email } };
    let session;
    try {
        session = await visitor().auth.login(email, secret);
    } catch (error) {
        return fail(error, { email });
    }
    await startSession(session);
    redirect(ADMIN);
}

export async function signOut(): Promise<void> {
    const current = await getSession();
    // Oturumu API'de de bitirir: çerezin bir kopyası bir yerde kalmış olsa bile belirteç artık geçersizdir
    await current?.perafly.auth.logout().catch(() => undefined);
    await endSession();
    redirect(LOGIN);
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
    const email = text(form, "email");
    if (!email) return { error: T.emailMissing };
    try {
        await visitor().auth.forgotPassword(email);
    } catch (error) {
        return fail(error, { email });
    }
    // Adres bir kullanıcıya ait olsa da olmasa da aynı cevap: sayfa kimin hesabı olduğunu belli etmemelidir
    return { notice: T.resetSent };
}

/** Daveti ya da parola sıfırlamayı tamamlar: bağlantıdaki belirteç (`pfi_…`) ve yeni parola bir oturum açar */
export async function setPassword(_: FormState, form: FormData): Promise<FormState> {
    const name = text(form, "name");
    const secret = password(form, "password");
    if (secret.length < MIN_PASSWORD) return { error: T.passwordShort(MIN_PASSWORD), field: "password", values: { name } };
    if (secret !== password(form, "confirm")) return { error: T.passwordMismatch, field: "confirm", values: { name } };
    let session;
    try {
        session = await visitor().auth.setPassword({ token: text(form, "token"), password: secret, ...(name ? { name } : {}) });
    } catch (error) {
        return fail(error, { name });
    }
    await startSession(session);
    redirect(ADMIN);
}

/* ─── İçerik ─── */

/**
 * Kayıt formu. `record` bir kayıt kimliği, `single` ya da `new`'dur; `intent` basılan düğmedir:
 *
 *   save       alanları kaydeder. Taslaklı koleksiyonda bu taslaktır ve ziyaretçi yeni bir şey görmez; taslaksızda
 *              hemen yayındadır
 *   publish    alanları kaydeder ve kaydı yayına alır (yayınlayabilen ama düzenleyemeyen rolde formda alan yoktur;
 *              kayıtlı taslak olduğu gibi yayına girer)
 *   unpublish  kaydı siteden kaldırır, taslak olarak saklar
 *   delete     kaydı siler
 *
 * Tek form ve tek eylem: sayfanın göstereceği tek bir cevap olur, o da son yapılan işle ilgilidir.
 */
export async function submitRecord(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const name = text(form, "collection");
    const ref = text(form, "record");
    const intent = text(form, "intent");
    const list = `${ADMIN}/content/${encodeURIComponent(name)}`;
    const records = perafly.collection<Fields>(name);
    let values: FormValues | undefined;
    // Form uzun olabilir: hata hangi alanla (iç içe değerde hangi ögeyle, hangi alt alanla) ilgili olduğunu söyler
    let fields: Field[] = [];
    const named = (answer: FormState): FormState => {
        const label = pathLabel(fields, answer.path ?? answer.field);
        return label ? { ...answer, fieldLabel: label } : answer;
    };
    let answer: FormState = {};
    let next: string | undefined;
    try {
        if (intent === "delete") {
            await records.delete(ref);
            updateTag(collectionTag(name));
            next = list;
        } else {
            const collection = await perafly.collections.get(name);
            fields = collection.fields;
            values = submittedValues(collection.fields, form);
            if (intent === "unpublish") {
                await records.unpublish(ref);
                updateTag(collectionTag(name));
                // Yayından kaldırmak hiçbir şey kaydetmez; form bırakıldığı gibi döner, yazılanlar kaybolmaz
                answer = { notice: T.unpublished, values };
            } else {
                const current = ref === "new" ? null : await records.get(ref, { draft: collection.drafts });
                if (!current && ref !== "new" && ref !== SINGLE) return { error: T.recordGone, values };
                const result = recordBody(collection.fields, values, current);
                if ("error" in result) return named({ error: result.error.message, field: topLevelField(result.error.field), path: result.error.field, values });
                const changed = Object.keys(result.body).length > 0;
                const goLive = collection.drafts && intent === "publish";
                if (ref === "new") {
                    if (!changed) return { error: T.fillOne, values };
                    next = `${list}/${encodeURIComponent((await records.create(result.body, { publish: goLive })).id)}`;
                } else if (changed) {
                    await records.update(ref, result.body, { publish: goLive });
                } else if (goLive && current) {
                    await records.publish(ref);
                } else {
                    return { notice: T.nothingToSave };
                }
                // Ziyaretçinin gördüğü değişti: sitenin önbellekteki kopyası hemen düşer
                if (!collection.drafts || goLive) updateTag(collectionTag(name));
                answer = { notice: goLive ? T.published : collection.drafts ? T.draftSaved : T.saved };
            }
        }
    } catch (error) {
        return named(fail(error, values));
    }
    if (next) redirect(next);
    refresh();
    return answer;
}

export interface UploadAnswer {
    /** Yüklenen görselin sitedeki adresi (`/_files/…`) */
    src?: string;
    error?: string;
}

/**
 * Görsel alanındaki "Görsel yükle": dosyayı projenin depolamasına, `public/uploads/` altına koyar ve sitedeki adresini
 * döner. Kaydı değiştirmez. Dosya oturumun kullanıcısı olarak yüklenir: rolü depolamaya yazamıyorsa API reddeder.
 * Türü tarayıcının söylediğinden değil dosyanın ilk baytlarından okunur.
 */
export async function uploadImage(form: FormData): Promise<UploadAnswer> {
    const { perafly, session } = await requireSession();
    if (!canMedia(session.grants, true)) return { error: T.uploadDenied };
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: T.pickImage };
    if (file.size > MAX_UPLOAD_BYTES) return { error: T.imageTooBig(MAX_UPLOAD_BYTES / (1024 * 1024)) };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniffImage(bytes);
    if (!type) return { error: T.notImage };
    // Ad tahmin edilemez bir parça taşır: aynı adlı iki dosya birbirinin üzerine yazılmaz
    const path = `public/uploads/${new Date().getUTCFullYear()}/${fileStem(file.name)}-${randomBytes(4).toString("hex")}.${IMAGE_EXTENSIONS[type]}`;
    try {
        const stored = await perafly.media.upload(path, bytes, { contentType: type });
        return { src: sitePath(stored.path) };
    } catch (error) {
        return { error: failure(error).message };
    }
}

export interface FileAnswer {
    ok?: true;
    error?: string;
}

/**
 * Sitenin herkese açık bir dosyasının yolu: `public/` altında, bir klasörü değil bir dosyayı gösterir; `..` parçası,
 * ters bölü ve denetim karakteri taşımaz.
 */
const isPublicFile = (path: unknown): path is string =>
    typeof path === "string" &&
    path.length <= 400 &&
    path.startsWith("public/") &&
    !path.endsWith("/") &&
    !path.split("/").some((part) => part === "" || part === "." || part === "..") &&
    [...path].every((letter) => letter !== "\\" && letter.charCodeAt(0) >= 32);

/**
 * Dosyalar ekranındaki "Sil": projenin depolamasından tek bir dosyayı kaldırır. Yalnız sitenin herkese açık dosyaları
 * (`public/…`) silinebilir; yol bir klasörü değil bir dosyayı göstermelidir. Dosya oturumun kullanıcısı olarak silinir:
 * rolü depolamaya yazamıyorsa API reddeder. Dosyayı kullanan sayfa ya da kayıt varsa görseli kırık kalır: ekran bunu
 * silmeden önce söyler.
 */
export async function deleteFile(path: string): Promise<FileAnswer> {
    const { perafly, session } = await requireSession();
    if (!canMedia(session.grants, true)) return { error: T.deleteDenied };
    if (!isPublicFile(path)) return { error: T.badPath };
    try {
        await perafly.media.delete({ path });
    } catch (error) {
        return { error: failure(error).message };
    }
    refresh();
    return { ok: true };
}

/**
 * Sitenin önbelleğe aldığı bütün içeriği düşürür. Panelden yapılan kayıt bunu kendisi yapar; bu düğme içeriğin başka
 * bir yerden (`perafly data`, açık API) değiştiği durum içindir: site aksi hâlde en geç bir saat sonra güncellenir.
 */
export async function refreshSite(): Promise<FormState> {
    await requireSession();
    updateTag("perafly");
    return { notice: T.refreshed };
}

/* ─── Kullanıcılar ─── */

export async function inviteUser(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const email = text(form, "email");
    const name = text(form, "name");
    const role = text(form, "role");
    if (!email || !role) return { error: T.inviteMissing, values: typed(form) };
    try {
        // Parola gönderilmez: API kişiye kendi parolasını belirleyeceği bir bağlantı e-postalar. O bağlantı cevapta da
        // gelir (`setPasswordUrl`). Tek kullanımlık bir kimlik bilgisidir; panel onu ne gösterir ne de kaydeder.
        await perafly.users.create({ email, role, locale: form.get("locale") === "en" ? "en" : "tr", ...(name ? { name } : {}) });
    } catch (error) {
        return fail(error, typed(form));
    }
    refresh();
    return { notice: T.invited(email) };
}

/**
 * Bir kullanıcının satırı. `intent` basılan düğmedir: `role` (satırda seçilen rolü ver), `disable` ve `enable`
 * (kişinin oturum açmasını durdur ya da yeniden aç), `delete`. Kişi başına tek form: satır tek cevap gösterir.
 */
export async function updateUser(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const user = text(form, "user");
    const intent = text(form, "intent");
    let notice: string;
    try {
        if (intent === "delete") {
            await perafly.users.delete(user);
            notice = T.userDeleted;
        } else if (intent === "disable" || intent === "enable") {
            await perafly.users.update(user, { disabled: intent === "disable" });
            notice = intent === "disable" ? T.userDisabled : T.userEnabled;
        } else {
            const role = text(form, "role");
            if (!role) return { error: T.pickRole, field: "role" };
            await perafly.users.update(user, { role });
            notice = T.roleChanged;
        }
    } catch (error) {
        return fail(error, typed(form));
    }
    refresh();
    return { notice };
}

/* ─── Roller ─── */

/** Rol oluşturur ya da `role`'de adı verileni günceller. İzinler her zaman bütün olarak gider (lib/admin/grants.ts) */
export async function saveRole(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const existing = text(form, "role");
    const label = text(form, "label");
    try {
        if (existing) {
            const current = (await perafly.roles.list()).find((role) => role.name === existing);
            if (!current) return { error: T.roleGone, values: typed(form) };
            await perafly.roles.update(current.name, { label: label || current.name, grants: grantsFromForm(form, current.grants) });
        } else {
            await perafly.roles.create({ name: text(form, "name"), ...(label ? { label } : {}), grants: grantsFromForm(form, null) });
        }
    } catch (error) {
        return fail(error, typed(form));
    }
    // Liste sayfası sonucu adresten okur: yönlendirmeden sonra gösterilecek başka bir yer yoktur
    redirect(`${ADMIN}/settings/roles?done=${existing ? "saved" : "created"}`);
}

export async function deleteRole(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    try {
        await perafly.roles.delete(text(form, "role"));
    } catch (error) {
        return fail(error);
    }
    redirect(`${ADMIN}/settings/roles?done=deleted`);
}

/* ─── Oturumdaki kullanıcının kendi hesabı ─── */

export async function updateAccount(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const name = text(form, "name");
    if (!name) return { error: T.nameMissing, field: "name" };
    try {
        await perafly.auth.update({ name });
    } catch (error) {
        return fail(error, { name });
    }
    refresh();
    return { notice: T.accountSaved };
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const next = password(form, "newPassword");
    if (next.length < MIN_PASSWORD) return { error: T.passwordShort(MIN_PASSWORD), field: "newPassword" };
    if (next !== password(form, "confirm")) return { error: T.passwordMismatch, field: "confirm" };
    try {
        await perafly.auth.update({ currentPassword: password(form, "currentPassword"), newPassword: next });
    } catch (error) {
        const answer = fail(error, undefined, { invalid_credentials: T.wrongPassword });
        return isPeraflyError(error, "invalid_credentials") ? { ...answer, field: "currentPassword" } : answer;
    }
    return { notice: T.passwordChanged };
}

/* ─── Mağaza ─── */

/** API'nin mağaza ayarlarında adlandırdığı alan → formdaki girdi */
const STORE_INPUTS: Readonly<Record<string, string>> = { "shipping.flatMinor": "shippingFlat", "shipping.freeAboveMinor": "shippingFreeAbove" };

/**
 * Ayarlar'daki "Mağaza": para birimi, kargo, sipariş bildirimi ve dönüş yolları. Tutarlar formda ana birimle yazılır
 * (49,90), API'ye kuruş gider. Ödeme anahtarı burada yoktur: onu takım Perafly'dan bağlar. Değiştirebilen rolü API
 * belirler (kullanıcıları yönetebilen site oturumu).
 */
export async function saveStoreSettings(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const currency = text(form, "currency");
    if (!isStoreCurrency(currency)) return { error: T.storeCurrency, field: "currency", values };
    const flat = minorFromMajor(text(form, "shippingFlat"));
    if (flat === undefined) return { error: T.storeAmount, field: "shippingFlat", values };
    const freeAbove = minorFromMajor(text(form, "shippingFreeAbove"));
    if (freeAbove === undefined) return { error: T.storeAmount, field: "shippingFreeAbove", values };
    const successPath = text(form, "successPath");
    if (!isSitePath(successPath)) return { error: T.storePath, field: "successPath", values };
    const cancelPath = text(form, "cancelPath");
    if (!isSitePath(cancelPath)) return { error: T.storePath, field: "cancelPath", values };
    const orderEmail = text(form, "orderEmail");
    try {
        await perafly.store.updateSettings({ currency, shipping: { flatMinor: flat ?? 0, freeAboveMinor: freeAbove }, orderEmail: orderEmail || null, successPath, cancelPath });
    } catch (error) {
        const answer = fail(error, values);
        const input = answer.path ? STORE_INPUTS[answer.path] : undefined;
        return input ? { ...answer, field: input } : answer;
    }
    refresh();
    return { notice: T.storeSaved };
}

/**
 * Siparişin "Kargoya ver"i: ödenmiş siparişi kargoya verilmiş yapar, kargo şirketini ve takip bilgisini yazar; istenirse
 * müşteriye kargo e-postası gider (`notify`). Yalnız ödenmiş sipariş kargoya verilir (409 `store_order_state`).
 */
export async function fulfillOrder(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const values = typed(form);
    const order = text(form, "order");
    const carrier = text(form, "carrier");
    const trackingNumber = text(form, "trackingNumber");
    const trackingUrl = text(form, "trackingUrl");
    const notify = form.get("notify") === "on";
    if (trackingUrl && !isWebUrl(trackingUrl)) return { error: T.trackingUrl, field: "trackingUrl", values };
    try {
        await perafly.store.fulfill(order, { ...(carrier ? { carrier } : {}), ...(trackingNumber ? { trackingNumber } : {}), ...(trackingUrl ? { trackingUrl } : {}), notify });
    } catch (error) {
        // Ödeme sayfasından gelmeyen (elle açılmış) sipariş kaydının mağazada karşılığı yoktur: API "bulunamadı" der
        return fail(error, values, { not_found: T.orderMissing });
    }
    refresh();
    return { notice: notify ? T.shippedNotified : T.shipped };
}
