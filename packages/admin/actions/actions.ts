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
import { failure } from "../panel/lib/errors";
import { pathLabel, recordBody, submittedValues, topLevelField, type FormValues } from "../panel/lib/fields";
import { grantsFromForm } from "../panel/lib/grants";
import { ADMIN, LOGIN, endSession, getSession, requireSession, startSession, visitor } from "../panel/lib/session";
import type { FormState } from "../panel/lib/state";
import { IMAGE_EXTENSIONS, MAX_UPLOAD_BYTES, fileStem, sitePath, sniffImage } from "../panel/lib/upload";
import { validationMessage } from "../panel/lib/validation";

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
    if (!email || !secret) return { error: "E-posta adresinizi ve parolanızı yazın.", values: { email } };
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
    if (!email) return { error: "E-posta adresinizi yazın." };
    try {
        await visitor().auth.forgotPassword(email);
    } catch (error) {
        return fail(error, { email });
    }
    // Adres bir kullanıcıya ait olsa da olmasa da aynı cevap: sayfa kimin hesabı olduğunu belli etmemelidir
    return { notice: "Bu adres bir kullanıcıya aitse, parola belirleme bağlantısı e-postayla gönderildi." };
}

/** Daveti ya da parola sıfırlamayı tamamlar: bağlantıdaki belirteç (`pfi_…`) ve yeni parola bir oturum açar */
export async function setPassword(_: FormState, form: FormData): Promise<FormState> {
    const name = text(form, "name");
    const secret = password(form, "password");
    if (secret.length < MIN_PASSWORD) return { error: `Parola en az ${MIN_PASSWORD} karakter olmalı.`, field: "password", values: { name } };
    if (secret !== password(form, "confirm")) return { error: "İki parola aynı değil.", field: "confirm", values: { name } };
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
    // Form uzun olabilir: hata hangi alanla (listede hangi ögeyle) ilgili olduğunu söyler; Stüdyo'da düzenlenen alanlar için de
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
                answer = { notice: "Yayından kaldırıldı. Taslak duruyor.", values };
            } else {
                const current = ref === "new" ? null : await records.get(ref, { draft: collection.drafts });
                if (!current && ref !== "new" && ref !== SINGLE) return { error: "Bu kayıt artık yok.", values };
                const result = recordBody(collection.fields, values, current);
                if ("error" in result) return named({ error: result.error.message, field: topLevelField(result.error.field), path: result.error.field, values });
                const changed = Object.keys(result.body).length > 0;
                const goLive = collection.drafts && intent === "publish";
                if (ref === "new") {
                    if (!changed) return { error: "En az bir alanı doldurun.", values };
                    next = `${list}/${encodeURIComponent((await records.create(result.body, { publish: goLive })).id)}`;
                } else if (changed) {
                    await records.update(ref, result.body, { publish: goLive });
                } else if (goLive && current) {
                    await records.publish(ref);
                } else {
                    return { notice: "Kaydedilecek bir değişiklik yok." };
                }
                // Ziyaretçinin gördüğü değişti: sitenin önbellekteki kopyası hemen düşer
                if (!collection.drafts || goLive) updateTag(collectionTag(name));
                answer = { notice: goLive ? "Yayınlandı. Site birkaç saniye içinde güncellenir." : collection.drafts ? "Taslak kaydedildi. Sitede görünmesi için yayınlayın." : "Kaydedildi. Site birkaç saniye içinde güncellenir." };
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
    if (!canMedia(session.grants, true)) return { error: "Rolünüz dosya yüklemeye izin vermiyor." };
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "Bir görsel seçin." };
    if (file.size > MAX_UPLOAD_BYTES) return { error: `Görsel en çok ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB olabilir.` };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniffImage(bytes);
    if (!type) return { error: "Bu dosya bir görsel değil. JPEG, PNG, WebP, AVIF ya da GIF yükleyin." };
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
    if (!canMedia(session.grants, true)) return { error: "Rolünüz dosya silmeye izin vermiyor." };
    if (!isPublicFile(path)) return { error: "Dosya yolu geçersiz." };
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
 * bir yerden (Stüdyo, `perafly data`) değiştiği durum içindir: site aksi hâlde en geç bir saat sonra güncellenir.
 */
export async function refreshSite(): Promise<FormState> {
    await requireSession();
    updateTag("perafly");
    return { notice: "Site tazelendi. Sayfalar bir sonraki açılışta güncel içerikle gelir." };
}

/* ─── Kullanıcılar ─── */

export async function inviteUser(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const email = text(form, "email");
    const name = text(form, "name");
    const role = text(form, "role");
    if (!email || !role) return { error: "Bir e-posta adresi yazın ve bir rol seçin.", values: typed(form) };
    try {
        // Parola gönderilmez: API kişiye kendi parolasını belirleyeceği bir bağlantı e-postalar. O bağlantı cevapta da
        // gelir (`setPasswordUrl`). Tek kullanımlık bir kimlik bilgisidir; panel onu ne gösterir ne de kaydeder.
        await perafly.users.create({ email, role, locale: form.get("locale") === "en" ? "en" : "tr", ...(name ? { name } : {}) });
    } catch (error) {
        return fail(error, typed(form));
    }
    refresh();
    return { notice: `Davet ${email} adresine gönderildi.` };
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
            notice = "Kullanıcı silindi.";
        } else if (intent === "disable" || intent === "enable") {
            await perafly.users.update(user, { disabled: intent === "disable" });
            notice = intent === "disable" ? "Bu kişi artık oturum açamaz." : "Bu kişi yeniden oturum açabilir.";
        } else {
            const role = text(form, "role");
            if (!role) return { error: "Bir rol seçin.", field: "role" };
            await perafly.users.update(user, { role });
            notice = "Rol değiştirildi.";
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
            if (!current) return { error: "Bu rol artık yok.", values: typed(form) };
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
    if (!name) return { error: "Adınızı yazın.", field: "name" };
    try {
        await perafly.auth.update({ name });
    } catch (error) {
        return fail(error, { name });
    }
    refresh();
    return { notice: "Kaydedildi." };
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const next = password(form, "newPassword");
    if (next.length < MIN_PASSWORD) return { error: `Parola en az ${MIN_PASSWORD} karakter olmalı.`, field: "newPassword" };
    if (next !== password(form, "confirm")) return { error: "İki parola aynı değil.", field: "confirm" };
    try {
        await perafly.auth.update({ currentPassword: password(form, "currentPassword"), newPassword: next });
    } catch (error) {
        const answer = fail(error, undefined, { invalid_credentials: "Şimdiki parola doğru değil." });
        return isPeraflyError(error, "invalid_credentials") ? { ...answer, field: "currentPassword" } : answer;
    }
    return { notice: "Parola değiştirildi. Diğer oturumlarınız kapatıldı." };
}
