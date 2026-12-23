/*
 * Uzantıların saf yarısı (backend docs/API.md §25, app/v1/openapiStore.ts `Extension`): katalog görünümünün adresteki
 * durumu ve süzgeci, ayar formunun sunucudaki okunuşu, salt okunur bilgilerin sırası ve son teslimlerin sayfası. React, Next.js ve sitenin yapılandırması yoktur: dil parametredir. Testleri ./catalog.test.ts'tedir.
 *
 * Katalog API'den tek seferde ve bütün olarak gelir (`listExtensions` sayfalamaz, aramaz, süzmez: bir projenin
 * bağlayabileceği uzantılar birkaç tanedir). Arama ve süzgeç bu yüzden o tam listenin üstünde, sunucuda yapılır; bir
 * sayfanın üstünde değil. Adresin durumu öteki listelerinkiyle aynı biçimdedir (../../lib/listState.ts): `q` ve `view`.
 */
import type { UiLang } from "../../../core/lang";
import { MAX_OFFSET, type ListSpec, type ListState } from "../../lib/listState";

/** Sözleşmenin iki dilli metni */
export interface LocalizedText {
    tr: string;
    en: string;
}

export const EXTENSION_CATEGORIES = ["sales", "marketing", "automation", "reporting"] as const;
export type ExtensionCategoryValue = (typeof EXTENSION_CATEGORIES)[number];

/** Ayar formunun alan türleri (`settingsSchema[].type`) */
export const EXTENSION_FIELD_TYPES = ["text", "url", "email", "select", "multiselect", "checkbox"] as const;
export type ExtensionFieldType = (typeof EXTENSION_FIELD_TYPES)[number];

/** `ExtensionField`'ın bu modülün okuduğu yarısı (SDK tipiyle yapısal olarak aynı) */
export interface FieldShape {
    name: string;
    type: string;
    required?: boolean;
    options?: readonly { value: string }[];
}

/** `Extension`'ın bu modülün okuduğu yarısı */
export interface ExtensionShape {
    slug: string;
    name: LocalizedText;
    tagline: LocalizedText;
    description: LocalizedText;
    category: string;
    connected: boolean;
    settingsSchema: readonly FieldShape[];
    actions: readonly { name: string }[];
}

/** İki dilli metnin bu dildeki hâli; boşsa öteki dil */
export const localizedIn = (value: LocalizedText | null | undefined, lang: UiLang): string => {
    if (!value) return "";
    const own = value[lang];
    return typeof own === "string" && own ? own : (value.tr || value.en || "");
};

/* ─── Katalog görünümü ─── */

/** Kataloğun sekmesi: bağlı olanlar ya da bir kategori; yoksa hepsi */
export const EXTENSION_VIEWS = ["connected", ...EXTENSION_CATEGORIES] as const;
export type ExtensionView = (typeof EXTENSION_VIEWS)[number];

/** Kataloğun adresteki durumu: arama ve sekme. Sıra ve sayfa yoktur (liste birkaç uzantıdır) */
export const EXTENSION_LIST: ListSpec = {
    sorts: [],
    filters: { view: { values: EXTENSION_VIEWS } },
    sizes: [100],
    defaultSize: 100,
    maxQuery: 100,
};

/** Durumdaki sekme; yoksa `null` (hepsi) */
export const viewOf = (state: ListState): ExtensionView | null => {
    const value = state.filters.view?.[0];
    return value && (EXTENSION_VIEWS as readonly string[]).includes(value) ? (value as ExtensionView) : null;
};

/** Aramanın karşılaştırma biçimi: Türkçe harfler katlanır, büyük–küçük ve aksan farkı yok sayılır */
export const fold = (text: string): string =>
    text
        .toLocaleLowerCase("tr")
        .replace(/ı/g, "i")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim();

/** Uzantı aramaya uyuyor mu: adı, kısa açıklaması, açıklaması (iki dilde de) ve kısa adı; her sözcük bir yerde geçmeli */
export const matchesQuery = (extension: ExtensionShape, q: string): boolean => {
    const words = fold(q).split(" ").filter(Boolean);
    if (!words.length) return true;
    const haystack = fold(
        [extension.slug, extension.name.tr, extension.name.en, extension.tagline.tr, extension.tagline.en, extension.description.tr, extension.description.en].join(" ")
    );
    return words.every((word) => haystack.includes(word));
};

/** Bir sekmenin uzantıları (`null`: hepsi), aramaya uyanlar, gelen sırayla */
export const inView = <E extends ExtensionShape>(extensions: readonly E[], view: ExtensionView | null, q = ""): E[] =>
    extensions.filter(
        (extension) =>
            (view === null || (view === "connected" ? extension.connected : extension.category === view)) && matchesQuery(extension, q)
    );

/** Sekmelerin sayıları (aramaya uyanlardan) */
export const viewCounts = (extensions: readonly ExtensionShape[], q = ""): Record<ExtensionView | "all", number> => {
    const shown = inView(extensions, null, q);
    const counts = { all: shown.length } as Record<ExtensionView | "all", number>;
    for (const view of EXTENSION_VIEWS) counts[view] = inView(shown, view).length;
    return counts;
};

/** Kategorilere bölünmüş uzantılar, kategori sırasıyla; boş kategori yazılmaz. Tanınmayan kategori sona `other` olarak */
export const byCategory = <E extends ExtensionShape>(extensions: readonly E[]): { category: ExtensionCategoryValue | "other"; items: E[] }[] => {
    const groups: { category: ExtensionCategoryValue | "other"; items: E[] }[] = EXTENSION_CATEGORIES.map((category) => ({
        category,
        items: extensions.filter((extension) => extension.category === category),
    }));
    groups.push({ category: "other", items: extensions.filter((extension) => !(EXTENSION_CATEGORIES as readonly string[]).includes(extension.category)) });
    return groups.filter((group) => group.items.length > 0);
};

/** Aynı kategorideki öteki uzantılar ("İlgili uzantılar"), en çok `max` */
export const relatedTo = <E extends ExtensionShape>(extensions: readonly E[], extension: ExtensionShape, max = 3): E[] =>
    extensions.filter((other) => other.slug !== extension.slug && other.category === extension.category).slice(0, max);

/* ─── Ayar formu ─── */

/** Ayar alanının formdaki adı: formun öteki girdileriyle (`extension`) çakışmasın diye önekli */
export const settingInput = (name: string): string => `setting.${name}`;

/** Alan adı güvenli mi (formun adı olarak yazılır; API'nin şeması verir ama sınırlı kalsın) */
const isFieldName = (name: string): boolean => /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name);

/** Formun çizebildiği alanlar: türü tanınan ve adı güvenli olanlar */
export const formFields = <F extends FieldShape>(schema: readonly F[]): F[] =>
    schema.filter((field) => isFieldName(field.name) && (EXTENSION_FIELD_TYPES as readonly string[]).includes(field.type));

/** Formun okuma yüzü: `FormData` ya da `URLSearchParams` */
export interface FormReader {
    get(name: string): unknown;
    getAll(name: string): unknown[];
}

export type SettingsParse =
    | { ok: true; settings: Record<string, unknown> }
    /** `field`: formdaki girdinin adı (`setting.url`); `reason`: boş zorunlu alan ya da listede olmayan seçenek */
    | { ok: false; field: string; reason: "required" | "invalid" };

const stringOf = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/**
 * Gönderilen formdan uzantının ayarları, şemanın sırasıyla. Yazı alanları kırpılır (boşsa `null`); seçim yalnız şemanın
 * seçeneklerinden biridir; çoklu seçim seçeneklerin sırasıyla, tekrarsızdır; onay kutusu işaretliyse `true`. Zorunlu
 * alan boşsa ilk boş alan döner (API de denetler; burada kişi boş formla bir istek harcamasın diye). Değerlerin biçimini
 * (adres, e-posta) API denetler.
 */
export const settingsFrom = (schema: readonly FieldShape[], form: FormReader): SettingsParse => {
    const settings: Record<string, unknown> = {};
    for (const field of formFields(schema)) {
        const input = settingInput(field.name);
        const options = (field.options ?? []).map((option) => option.value);
        switch (field.type) {
            case "checkbox": {
                const value = stringOf(form.get(input));
                settings[field.name] = value !== "" && value !== "off" && value !== "false";
                break;
            }
            case "multiselect": {
                const picked = new Set(form.getAll(input).map(stringOf).filter(Boolean));
                if ([...picked].some((value) => !options.includes(value))) return { ok: false, field: input, reason: "invalid" };
                const values = options.filter((value) => picked.has(value));
                if (field.required && !values.length) return { ok: false, field: input, reason: "required" };
                settings[field.name] = values;
                break;
            }
            case "select": {
                const value = stringOf(form.get(input));
                if (value && !options.includes(value)) return { ok: false, field: input, reason: "invalid" };
                if (field.required && !value) return { ok: false, field: input, reason: "required" };
                settings[field.name] = value || null;
                break;
            }
            default: {
                const value = stringOf(form.get(input));
                if (field.required && !value) return { ok: false, field: input, reason: "required" };
                settings[field.name] = value || null;
            }
        }
    }
    return { ok: true, settings };
};

/**
 * Hatadan sonra formu yeniden göstermek için kişinin seçtikleri: çoklu seçimin bütün değerleri virgülle birleşir (formun
 * düz `values` haritası her adın yalnız son değerini tutar).
 */
export const typedSettings = (schema: readonly FieldShape[], form: FormReader): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const field of formFields(schema)) {
        const input = settingInput(field.name);
        if (field.type === "multiselect") out[input] = form.getAll(input).map(stringOf).filter(Boolean).join(",");
        else if (field.type === "checkbox") out[input] = stringOf(form.get(input)) ? "on" : "";
        else out[input] = stringOf(form.get(input));
    }
    return out;
};

/** API'nin alan yolu (`settings.url`, `url`) → formdaki girdinin adı (`fail`'in alan haritası) */
export const settingsFieldMap = (schema: readonly FieldShape[]): Record<string, string> => {
    const map: Record<string, string> = {};
    for (const field of formFields(schema)) {
        map[`settings.${field.name}`] = settingInput(field.name);
        map[field.name] = settingInput(field.name);
    }
    return map;
};

/**
 * Sözleşmenin belgelediği varsayılanlar (backend docs/API.md §25.1 tablosu). API şemada varsayılanı vermez ve bağlanmamış
 * uzantının `settings`'i `null`'dır; onay kutusu boş çizilirse `false` gider ve belgelenen varsayılan (`true`) sessizce
 * kaybolur. Form bu yüzden ilk bağlamada belgelenen değerle açılır: kişi ne görürse o kaydedilir.
 */
const DOCUMENTED_DEFAULTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
    "product-feed": { includeOutOfStock: true },
    "order-report": { frequency: "daily" },
};

/**
 * Kayıtlı bir ayarın formdaki başlangıç değeri (yazı, seçim) ya da değerleri (çoklu seçim) ya da işareti (onay). Ayar
 * yoksa (bağlanmamış uzantı) `slug` verilmişse sözleşmede belgelenen varsayılan kullanılır.
 */
export const settingDefault = (field: FieldShape, settings: Readonly<Record<string, unknown>> | null | undefined, slug?: string): string | string[] | boolean => {
    const documented = slug && Object.prototype.hasOwnProperty.call(DOCUMENTED_DEFAULTS, slug) ? DOCUMENTED_DEFAULTS[slug] : undefined;
    const value = settings ? settings[field.name] : documented?.[field.name];
    if (field.type === "checkbox") return value === true;
    if (field.type === "multiselect") return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
    return typeof value === "string" ? value : typeof value === "number" ? String(value) : "";
};

/* ─── Salt okunur bilgiler ve teslimler ─── */

/** Bilinen bilgi anahtarlarının sırası; ötekiler alfabetik olarak sonra gelir */
const INFO_ORDER = ["mcpUrl", "feedUrl", "secretLast4", "nextRunAt", "lastRunAt"];

export type InfoKind = "url" | "secret" | "date" | "text";

export interface InfoEntry {
    key: string;
    kind: InfoKind;
    value: string;
}

/**
 * Bağlı uzantının salt okunur bilgileri (`info`), gösterilecek sırayla: adresler (kopyalanır), sırrın son dört hanesi,
 * zamanlar ve düz değerler. Boş, nesne ya da dizi olan değer atlanır.
 */
export const infoEntries = (info: Readonly<Record<string, unknown>> | null | undefined): InfoEntry[] => {
    if (!info) return [];
    const keys = Object.keys(info).sort((a, b) => {
        const ia = INFO_ORDER.indexOf(a);
        const ib = INFO_ORDER.indexOf(b);
        if (ia !== -1 || ib !== -1) return (ia === -1 ? INFO_ORDER.length : ia) - (ib === -1 ? INFO_ORDER.length : ib);
        return a < b ? -1 : a > b ? 1 : 0;
    });
    const entries: InfoEntry[] = [];
    for (const key of keys) {
        const raw = info[key];
        if (raw === null || raw === undefined || typeof raw === "object") continue;
        const value = String(raw).trim();
        if (!value) continue;
        const kind: InfoKind = /Last4$/.test(key) ? "secret" : /At$/.test(key) && !Number.isNaN(Date.parse(value)) ? "date" : /^https?:\/\//i.test(value) ? "url" : "text";
        entries.push({ key, kind, value });
    }
    return entries;
};

/**
 * Son teslimlerin adresteki sayfası (`?page=`, `?size=`): uzantının sayfasındaki tablo (`hasDeliveries`). Sıra ve süzgeç
 * yoktur (API en yeniden eskiye verir); sayfa boyu en çok 100'dür (API'nin `limit`'i).
 */
export const DELIVERY_LIST: ListSpec = {
    sorts: [],
    sizes: [25, 50, 100],
    defaultSize: 25,
};

/** Teslimler sorgusu: adresteki sayfadan `limit` ve `offset` (`offset` en çok 5000) */
export const deliveriesQuery = (state: ListState): { limit: number; offset: number } => ({
    limit: Math.min(state.size, 100),
    offset: Math.min((state.page - 1) * state.size, MAX_OFFSET),
});

/** Uzantı işleminin adı güvenli mi (adrese yazılır) */
export const isActionName = (name: string): boolean => /^[a-z][a-z0-9-]{0,39}$/.test(name);

/** Uzantının kısa adı güvenli mi */
export const isExtensionSlug = (slug: string): boolean => /^[a-z][a-z0-9-]{0,63}$/.test(slug);

/** Kişinin işlemi geri alınamaz mı (onay sorulur): sırrı yenilemek eskisini hemen geçersiz kılar */
export const confirmsAction = (name: string): boolean => name === "rotate-secret";

/* ─── Teslim ve deneme sonuçlarının cümleleri ─── */

const RESULT_TEXT = {
    tr: {
        mail_unavailable: "Rapor şu an gönderilemedi. Biraz sonra yeniden deneyin.",
        timeout: "Alıcı 10 saniye içinde cevap vermedi.",
        network_error: "Alıcıya ulaşılamadı (ağ hatası). Adresi denetleyip yeniden deneyin.",
        url_not_allowed: "Adres kabul edilmedi: özel ya da iç bir ağa çıkıyor ya da geçersiz.",
        project_not_found: "Proje bulunamadı ya da kaldırıldı.",
        extension_not_connected: "Uzantı bağlı değil.",
        plan_feature_unavailable: "Projenin paketi bu uzantıyı artık içermiyor.",
        delivery_expired: "Teslim gönderilmeden süresi doldu.",
        http: (status: string) => `Alıcı HTTP ${status} ile cevap verdi.`,
        other: (code: string) => `Teslim başarısız oldu (${code}).`,
        testSent: (status: string) => `Deneme teslimi gönderildi. Alıcı HTTP ${status} ile cevap verdi.`,
        reportSent: "Deneme raporu gönderildi.",
        dailyCap: (wait: string) => `Bir günde (UTC) en çok 5 deneme raporu gönderilebilir ve bugünkü hak doldu. Yeni bir deneme ${wait} sonra gönderilebilir.`,
        shortCap: (wait: string) => `Deneme 10 dakikada en çok 10 kez yapılabilir. ${wait} sonra yeniden deneyin.`,
        shortCapNoWait: "Deneme 10 dakikada en çok 10 kez yapılabilir. Biraz sonra yeniden deneyin.",
        hours: (count: number) => `yaklaşık ${count} saat`,
        minutes: (count: number) => `${count} dakika`,
        seconds: (count: number) => `${count} saniye`,
    },
    en: {
        mail_unavailable: "The report couldn't be sent right now. Try again in a little while.",
        timeout: "The receiver didn't answer within 10 seconds.",
        network_error: "The receiver couldn't be reached (network error). Check the address and try again.",
        url_not_allowed: "The address wasn't accepted: it points to a private or internal network, or it isn't valid.",
        project_not_found: "The project wasn't found or has been removed.",
        extension_not_connected: "The extension isn't connected.",
        plan_feature_unavailable: "The project's plan no longer includes this extension.",
        delivery_expired: "The delivery expired before it could be sent.",
        http: (status: string) => `The receiver answered HTTP ${status}.`,
        other: (code: string) => `The delivery failed (${code}).`,
        testSent: (status: string) => `Test delivery sent. The receiver answered HTTP ${status}.`,
        reportSent: "Test report sent.",
        dailyCap: (wait: string) => `At most 5 test reports can be sent per day (UTC), and today's are used up. You can send another in ${wait}.`,
        shortCap: (wait: string) => `Tests are limited to 10 every 10 minutes. Try again in ${wait}.`,
        shortCapNoWait: "Tests are limited to 10 every 10 minutes. Try again in a little while.",
        hours: (count: number) => `about ${count} ${count === 1 ? "hour" : "hours"}`,
        minutes: (count: number) => `${count} ${count === 1 ? "minute" : "minutes"}`,
        seconds: (count: number) => `${count} ${count === 1 ? "second" : "seconds"}`,
    },
} as const;

type ResultCode = "mail_unavailable" | "timeout" | "network_error" | "url_not_allowed" | "project_not_found" | "extension_not_connected" | "plan_feature_unavailable" | "delivery_expired";
const RESULT_CODES: readonly ResultCode[] = ["mail_unavailable", "timeout", "network_error", "url_not_allowed", "project_not_found", "extension_not_connected", "plan_feature_unavailable", "delivery_expired"];

/**
 * Teslimin, son hatanın (`lastError`) ya da başarısız denemenin (`message`) makine kodu → kişinin okuyacağı cümle
 * (backend docs/API.md §25.3: `http_<durum>`, `timeout`, `network_error`, `url_not_allowed`, …, `mail_unavailable`).
 * Tanınmayan kod genel cümlede parantez içinde kalır.
 */
export const resultErrorText = (code: string, lang: UiLang): string => {
    const t = RESULT_TEXT[lang];
    const value = code.trim();
    const http = /^http_(\d{3})$/i.exec(value);
    if (http) return t.http(http[1]);
    if ((RESULT_CODES as readonly string[]).includes(value)) return t[value as ResultCode];
    return t.other(value);
};

/**
 * Başarılı bir uzantı işleminin cümlesi: `webhooks` denemesinde API `HTTP <durum>` verir, `order-report` denemesinde
 * iletisi yoktur. Öteki işlemlerde (`rotate-secret`) `null`: çağıran kendi cümlesini kullanır.
 */
export const actionSuccessText = (slug: string, action: string, message: string | null, lang: UiLang): string | null => {
    if (action !== "test") return message;
    const http = message ? /^HTTP\s+(\d{3})$/i.exec(message) : null;
    if (http) return RESULT_TEXT[lang].testSent(http[1]);
    if (slug === "order-report" && !message) return RESULT_TEXT[lang].reportSent;
    return message;
};

/** Kısa pencerenin uzunluğu (`test`: 10 dakikada 10); bundan uzun bekleme deneme raporunun günlük hakkıdır */
const SHORT_WINDOW_SECONDS = 600;

/**
 * Deneme sınırına takılan işlemin (429 `rate_limited`) cümlesi, `Retry-After` saniyesiyle. `order-report`'ta on
 * dakikadan uzun bekleme günlük hakkın (UTC günü, 5 deneme raporu) dolduğu demektir; ötekisi 10 dakikada 10 denemedir.
 */
export const testLimitText = (slug: string, retryAfterSeconds: number | null | undefined, lang: UiLang): string => {
    const t = RESULT_TEXT[lang];
    const seconds = typeof retryAfterSeconds === "number" && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0 ? Math.ceil(retryAfterSeconds) : null;
    if (slug === "order-report" && seconds !== null && seconds > SHORT_WINDOW_SECONDS) {
        const wait = seconds >= 3600 ? t.hours(Math.ceil(seconds / 3600)) : t.minutes(Math.ceil(seconds / 60));
        return t.dailyCap(wait);
    }
    if (seconds === null) return t.shortCapNoWait;
    return t.shortCap(seconds < 60 ? t.seconds(seconds) : t.minutes(Math.ceil(seconds / 60)));
};

/* ─── Ayarlar'ın sol sütunundaki alt gezinme ─── */

/** Uzantılar alanının adresleri (../../shell/model.ts `STORE_HREF` ile aynı) */
const EXTENSIONS_HREF = "/admin/settings/extensions";
const ASSISTANT_HREF = "/admin/settings/assistant";

export type ExtensionNavKey = "all" | ExtensionView | "assistant";

export interface ExtensionNavItem {
    key: ExtensionNavKey;
    href: string;
    /** Tam o görünüm ya da sayfa */
    current: boolean;
}

/**
 * Ayarlar → Uzantılar'ın alt gezinmesi (../../settings/Categories.tsx; başvuru panelin sol sütunundaki liste): Tümü,
 * Bağlı, her kategori ve yapay zekâ asistanı. Katalogdaki sekmelerin (`view`) bağlantılarıdır; geçerli olanı adres ve
 * `view` söyler. Uzantının kendi sayfasında hiçbiri geçerli değildir.
 */
export const extensionNav = (path: string, view: string | null): ExtensionNavItem[] => {
    const onList = path === EXTENSIONS_HREF;
    const shown = view && (EXTENSION_VIEWS as readonly string[]).includes(view) ? view : null;
    return [
        { key: "all", href: EXTENSIONS_HREF, current: onList && shown === null },
        ...EXTENSION_VIEWS.map((key) => ({ key, href: `${EXTENSIONS_HREF}?view=${key}`, current: onList && shown === key })),
        { key: "assistant", href: ASSISTANT_HREF, current: path === ASSISTANT_HREF },
    ];
};
