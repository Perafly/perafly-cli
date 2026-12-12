/*
 * Koleksiyonun şemasından üretilen kayıt formu.
 *
 * Panel koleksiyonları önceden bilmez: alanlarını API'den sorar (`collections.get`) ve formu ondan kurar. Böylece
 * `perafly data apply` ile eklenen bir alan kod değişmeden burada da görünür.
 *
 * Bu dosya formun mantığıdır; içinde React da Next.js de yoktur: panel hangi alanları düzenler, kayıt girdi
 * değerlerine nasıl dönüşür, gönderilen değerler istek gövdesine nasıl dönüşür. Girdilerin kendisi
 * components/admin/FieldInput.tsx'tedir.
 */
import type { Collection, Field, FieldItem, Fields } from "@perafly/site";
import { UI_LANG, dateFormat, texts } from "../../i18n";
import { pathLabel as structuredPathLabel, prune, readStructured, structuredText } from "./structured";

const T = texts({
    tr: {
        number: "Bir sayı girin.",
        json: "Geçerli bir JSON yazın.",
        list: "Liste okunamadı. Sayfayı yenileyip yeniden deneyin.",
        structured: "Alanın değeri okunamadı. Sayfayı yenileyip yeniden deneyin.",
        yes: "Evet",
        no: "Hayır",
        untitled: "Adsız",
    },
    en: {
        number: "Enter a number.",
        json: "Enter valid JSON.",
        list: "The list couldn't be read. Reload the page and try again.",
        structured: "The field's value couldn't be read. Reload the page and try again.",
        yes: "Yes",
        no: "No",
        untitled: "Untitled",
    },
});

/* ─── Panelin düzenlediği alanlar ─── */

/**
 * Tek girdiyle (ya da bir görselin, bir bağlantının parçalarıyla) düzenlenen türler. Dosya alanı depolamadaki yolu
 * (`public/…`) metin olarak tutar; JSON alanı değerini biçimlenmiş JSON metni olarak.
 */
const SIMPLE = ["text", "richtext", "number", "boolean", "date", "select", "relation", "image", "link", "file", "json"] as const;

/** Bir listenin ögesi ya da öge nesnesinin alt alanı olabilen türler: hepsi tek girdidir */
const LIST_SCALARS = ["text", "number", "boolean", "date", "select"] as const;

const isListScalar = (type: string): boolean => (LIST_SCALARS as readonly string[]).includes(type);

/** Liste ögesinin biçimi: tek değer (telefon, etiket) ya da alt alanlı nesne (soru ve cevap) */
export type ListShape = { kind: "scalar"; item: FieldItem } | { kind: "object"; fields: Field[] };

/**
 * Panelin düzenleyebildiği liste: ögeleri tek değer olan (metin, sayı, tarih, seçim) ya da alt alanlarının hepsi
 * tek değer olan nesneler. İçinde görsel, bağlantı, zengin metin ya da başka liste olanlar yapılı alandır (`isStructured`).
 */
export const listShape = (field: Field): ListShape | null => {
    if (field.type !== "list" || !field.item) return null;
    const item = field.item;
    if (item.type === "object") {
        const fields = item.fields ?? [];
        return fields.length && fields.every((sub) => isListScalar(sub.type)) ? { kind: "object", fields } : null;
    }
    return item.type !== "boolean" && isListScalar(item.type) ? { kind: "scalar", item } : null;
};

/**
 * Yapılı alan: nesne, blok listesi ve öğeleri tek değer olmayan liste (görselli kartlar, iç içe listeler). Değeri forma
 * tek bir gizli girdiyle JSON olarak gider; düzenleyicisi ../components/StructuredEditor.tsx, kuralları ./structured.ts.
 */
export const isStructured = (field: Field): boolean => field.type === "object" || field.type === "blocks" || (field.type === "list" && listShape(field) === null && Boolean(field.item));

/** Panel bu alanı düzenler mi: şemanın bütün türleri düzenlenir; yalnız tanımadığı bir tür olduğu gibi bırakılır */
export const isEditable = (field: Field): boolean => (SIMPLE as readonly string[]).includes(field.type) || listShape(field) !== null || isStructured(field);

/** Bir alanın girdisinin, ya da görselin ve bağlantının bir parçasının adı: `f.title`, `f.cover.src` */
export const inputName = (field: string, part?: string): string => (part ? `f.${field}.${part}` : `f.${field}`);

const PARTS: Partial<Record<Field["type"], readonly string[]>> = { image: ["src", "alt"], link: ["href", "label", "newTab"] };

const inputNames = (field: Field): string[] => PARTS[field.type]?.map((part) => inputName(field.name, part)) ?? [inputName(field.name)];

/**
 * Girdi adı → girdinin tuttuğu değer. İşaretli kutu `"on"`, işaretsiz `""`. Liste alanında değer JSON'dur (aşağıda).
 * Gönderilen formda olmayan girdinin (kapalı girdi gönderilmez) kaydı yoktur.
 */
export type FormValues = Record<string, string>;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const asText = (value: unknown): string => (typeof value === "string" ? value : typeof value === "number" && Number.isFinite(value) ? String(value) : "");

const MIDNIGHT = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.0+)?Z$/;

/**
 * Tarih, girdisinin gösterdiği hâliyle. API her tarihi bir an olarak döner (`2026-03-04T00:00:00.000Z`), gün
 * yazılmış olsa da (`2026-03-04`): gün, UTC gece yarısı olarak saklanır; burada yeniden gün olarak gösterilir.
 */
const dateText = (value: unknown): string => {
    const text = asText(value);
    return text.match(MIDNIGHT)?.[1] ?? text;
};

/** Tek değerin girdideki hâli: metin; kutu için `"on"` ya da `""` */
const scalarText = (type: string, value: unknown): string => (type === "boolean" ? (value === true ? "on" : "") : type === "date" ? dateText(value) : asText(value));

/* ─── Liste alanı ───
 * Liste tek bir gizli girdiyle taşınır; değeri JSON'dur: tek değerli listede `["a","b"]`, nesne listesinde her ögede
 * bütün alt alanlar, şemadaki sırayla ve metin olarak: `[{"value":"10","suffix":"m+","label":"…"}]`. Kayıttan
 * üretilen ve tarayıcıdan dönen JSON aynı kurala uyduğu için "değişmedi" iki metnin eşitliğidir.
 */

/** Liste ögesinin düzenleyicideki hâli */
export type ListItem = string | Record<string, string>;

const blankItem = (shape: ListShape): ListItem => (shape.kind === "scalar" ? "" : Object.fromEntries(shape.fields.map((sub) => [sub.name, ""])));

/** Düzenleyicinin "Ekle" düğmesi için boş öge */
export const emptyListItem = (field: Field): ListItem => {
    const shape = listShape(field);
    return shape ? blankItem(shape) : "";
};

const listText = (shape: ListShape, value: unknown): string => {
    const items = Array.isArray(value) ? value : [];
    return JSON.stringify(
        items.map((entry): ListItem =>
            shape.kind === "scalar" ? scalarText(shape.item.type, entry) : Object.fromEntries(shape.fields.map((sub) => [sub.name, scalarText(sub.type, isObject(entry) ? entry[sub.name] : undefined)]))
        )
    );
};

/** Gizli girdinin JSON'u → ögeler. Bozuk ya da beklenmeyen biçimde bir değer `null`'dır */
export const parseList = (field: Field, raw: string): ListItem[] | null => {
    const shape = listShape(field);
    if (!shape) return null;
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw || "[]");
    } catch {
        return null;
    }
    if (!Array.isArray(parsed)) return null;
    const items: ListItem[] = [];
    for (const entry of parsed) {
        if (shape.kind === "scalar") {
            if (typeof entry !== "string") return null;
            items.push(entry);
        } else {
            if (!isObject(entry)) return null;
            // Yalnız şemadaki alt alanlar, şemadaki sırayla: fazladan anahtar taşınmaz
            items.push(Object.fromEntries(shape.fields.map((sub) => [sub.name, typeof entry[sub.name] === "string" ? (entry[sub.name] as string) : ""])));
        }
    }
    return items;
};

/* ─── Kayıttan forma ─── */

/** Kaydın, formunun gösterdiği değerler olarak hâli */
export const formValues = (fields: readonly Field[], record: Fields | null | undefined): FormValues => {
    const out: FormValues = {};
    for (const field of fields.filter(isEditable)) {
        const value = record?.[field.name];
        const shape = listShape(field);
        if (shape) {
            out[inputName(field.name)] = listText(shape, value);
        } else if (isStructured(field)) {
            out[inputName(field.name)] = structuredText(field, value);
        } else if (field.type === "json") {
            out[inputName(field.name)] = value === undefined || value === null ? "" : JSON.stringify(value, null, 2);
        } else if (field.type === "image") {
            const image = isObject(value) ? value : {};
            out[inputName(field.name, "src")] = asText(image.src);
            out[inputName(field.name, "alt")] = asText(image.alt);
        } else if (field.type === "link") {
            const link = isObject(value) ? value : {};
            out[inputName(field.name, "href")] = asText(link.href);
            out[inputName(field.name, "label")] = asText(link.label);
            out[inputName(field.name, "newTab")] = link.newTab === true ? "on" : "";
        } else {
            out[inputName(field.name)] = scalarText(field.type, value);
        }
    }
    return out;
};

/**
 * Gönderilen form, aynı değerler olarak; yalnız formda bulunan girdiler için.
 *
 * Onay kutusu yalnız işaretliyken gönderilir; form bu yüzden her kutudan önce aynı adla boş bir gizli girdi koyar
 * (components/admin/FieldInput.tsx): bir adın son değeri cevaptır ve "işaretli değil" ile "formda yok" ayırt edilir.
 * Tarayıcılar çok satırlı metnin satır sonlarını CRLF gönderir; içerik LF tutar.
 */
export const submittedValues = (fields: readonly Field[], form: FormData): FormValues => {
    const out: FormValues = {};
    for (const field of fields.filter(isEditable)) {
        for (const name of inputNames(field)) {
            const sent = form.getAll(name);
            const value = sent[sent.length - 1];
            if (typeof value === "string") out[name] = value.replace(/\r\n?/g, "\n");
        }
    }
    return out;
};

/* ─── Formdan istek gövdesine ─── */

export interface FieldError {
    field: string;
    message: string;
}

const fieldError = (field: string, message: string): FieldError => ({ field, message });

/** Tek değer, girdisindeki metinden; boş bırakıldıysa `undefined` */
const scalarValue = (type: string, raw: string, field: string): unknown | FieldError => {
    switch (type) {
        case "boolean":
            return raw === "on";
        case "number": {
            if (raw.trim() === "") return undefined;
            // Türkçe klavyede ondalık virgülle yazılır: "12,5"
            const number = Number(raw.trim().replace(",", "."));
            return Number.isFinite(number) ? number : fieldError(field, T.number);
        }
        case "text":
        case "richtext":
            return raw.trim() === "" ? undefined : raw;
        case "json": {
            if (raw.trim() === "") return undefined;
            try {
                return JSON.parse(raw);
            } catch {
                return fieldError(field, T.json);
            }
        }
        default:
            return raw.trim() === "" ? undefined : raw.trim();
    }
};

const isFieldError = (value: unknown): value is FieldError => isObject(value) && typeof value.message === "string" && typeof value.field === "string";

/** Liste alanının değeri. Bütünüyle boş bırakılan öge ("Ekle"ye basılıp doldurulmamış satır) atlanır */
const listValue = (field: Field, shape: ListShape, raw: string): unknown | FieldError => {
    const items = parseList(field, raw);
    if (!items) return fieldError(field.name, T.list);
    const out: unknown[] = [];
    for (const [index, entry] of items.entries()) {
        const where = `${field.name}[${index}]`;
        if (shape.kind === "scalar") {
            const value = scalarValue(shape.item.type, entry as string, where);
            if (isFieldError(value)) return value;
            if (value !== undefined) out.push(value);
            continue;
        }
        const row = entry as Record<string, string>;
        const object: Record<string, unknown> = {};
        let filled = false;
        for (const sub of shape.fields) {
            const value = scalarValue(sub.type, row[sub.name] ?? "", `${where}.${sub.name}`);
            if (isFieldError(value)) return value;
            if (value === undefined) continue;
            // İşaretsiz kutu yazılmaz ve satırı "dolu" saymaz
            if (sub.type === "boolean" && value === false) continue;
            object[sub.name] = value;
            filled = true;
        }
        if (filled) out.push(object);
    }
    return out.length ? out : undefined;
};

/** Bir alanın değeri, girdilerinden; alan boş bırakıldıysa `undefined` */
const fieldValue = (field: Field, values: FormValues, current: unknown): unknown | FieldError => {
    const raw = values[inputName(field.name)] ?? "";
    const shape = listShape(field);
    if (shape) return listValue(field, shape, raw);
    if (isStructured(field)) {
        const read = readStructured(field, raw);
        return "error" in read ? fieldError(field.name, T.structured) : read.value;
    }
    switch (field.type) {
        case "image": {
            const src = (values[inputName(field.name, "src")] ?? "").trim();
            if (!src) return undefined;
            const alt = (values[inputName(field.name, "alt")] ?? "").trim();
            // Ölçü dosyaya aittir: adres aynı kaldıkça kalır
            const size = isObject(current) && current.src === src ? { width: current.width, height: current.height } : {};
            return { src, ...(alt ? { alt } : {}), ...(typeof size.width === "number" ? { width: size.width } : {}), ...(typeof size.height === "number" ? { height: size.height } : {}) };
        }
        case "link": {
            const href = (values[inputName(field.name, "href")] ?? "").trim();
            if (!href) return undefined;
            const label = (values[inputName(field.name, "label")] ?? "").trim();
            return { href, ...(label ? { label } : {}), ...(values[inputName(field.name, "newTab")] === "on" ? { newTab: true } : {}) };
        }
        default:
            return scalarValue(field.type, raw, field.name);
    }
};

/**
 * Kayıt isteğinin gövdesi.
 *
 * Yalnız girdileri kayıttan farklı olan alanlar gönderilir: kayıt, kişinin dokunmadığını da panelin düzenleyemediği
 * alanları da yeniden yazmaz. Boşaltılan alan `null` gider, bu onu kaldırır. Yeni kayıtta (`current` `null`) dolu
 * her alan gönderilir.
 *
 * Girdileri formda olmayan alana dokunulmaz. Bu kural olmasaydı girdileri kapalıyken gönderilen form "her şey
 * boşaltıldı" diye okunurdu.
 */
export const recordBody = (fields: readonly Field[], values: FormValues, current: Fields | null | undefined): { body: Fields } | { error: FieldError } => {
    const before = formValues(fields, current);
    const body: Fields = {};
    for (const field of fields.filter(isEditable)) {
        const names = inputNames(field);
        if (names.some((name) => values[name] === undefined)) continue;
        if (current && names.every((name) => values[name] === before[name])) continue;
        // Yapılı alanın JSON'u düzenleyicinin ara hâllerini de taşıyabilir: değişip değişmediği sadeleştirilmiş değerlerle anlaşılır
        if (current && isStructured(field)) {
            const read = readStructured(field, values[inputName(field.name)] ?? "");
            if (!("error" in read) && JSON.stringify(read.value ?? null) === JSON.stringify(prune(field, current[field.name]) ?? null)) continue;
        }
        const value = fieldValue(field, values, current?.[field.name]);
        if (isFieldError(value)) return { error: value };
        if (value !== undefined) {
            if (current || value !== false) body[field.name] = value;
        } else if (current && current[field.name] !== undefined) {
            body[field.name] = null;
        }
    }
    return { body };
};

/** `cover.src` ya da `sections[0].heading` → ait olduğu form alanı (`cover`, `sections`) */
export const topLevelField = (path: string | undefined): string | undefined => path?.match(/^[A-Za-z][A-Za-z0-9_]*/)?.[0];

/** `faq[2].answer` → `{ index: 2, sub: "answer" }`: hata liste içindeyse kaçıncı ögede (sıfırdan) ve hangi alt alanda */
export const listPosition = (path: string | undefined): { index: number; sub?: string } | undefined => {
    const match = path?.match(/^[A-Za-z][A-Za-z0-9_]*\[(\d+)\](?:\.([A-Za-z][A-Za-z0-9_]*))?/);
    return match ? { index: Number(match[1]), ...(match[2] ? { sub: match[2] } : {}) } : undefined;
};

/** `faq[2].answer` → "Sık sorulan sorular, 3. öge, Cevap": hatanın yeri, insanlar için (iç içe yollar da: ./structured.ts) */
export const pathLabel = (fields: readonly Field[], path: string | undefined): string | undefined => structuredPathLabel(fields, path, UI_LANG);

/**
 * Tarih alanı bir gün (`2026-03-04`) ya da bir an (`2026-03-04T10:30:00Z`) tutar. Gün tarayıcının tarih seçicisiyle,
 * an ise hiçbir parçası kaybolmasın diye metin olarak düzenlenir. `value`, `formValues`'un verdiğidir.
 */
export const isDay = (value: string): boolean => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value);

/* ─── Listeler ─── */

const COLUMN_TYPES: readonly string[] = ["text", "select", "date", "number", "boolean"];

/** Kayıt listesinin sütunları: ilk birkaç kısa alan */
export const listColumns = (collection: Pick<Collection, "fields">, max = 4): Field[] => collection.fields.filter((field) => COLUMN_TYPES.includes(field.type)).slice(0, max);

/** Gün UTC gece yarısı olarak saklanır: saat dilimi kaydırmasın diye UTC'de okunur */
const DAY = dateFormat({ dateStyle: "medium", timeZone: "UTC" });
const MOMENT = dateFormat({ dateStyle: "medium", timeStyle: "short" });

/** Tarih, okuyan kişi için: gün olarak yazılmışsa gün, an ise arayüzün saat dilimiyle (varsayılan İstanbul) gün ve saat */
export const dateLabel = (value: unknown): string => {
    const text = dateText(value);
    if (!text) return "";
    const date = new Date(text);
    if (Number.isNaN(date.getTime())) return text;
    return isDay(text) ? DAY.format(date) : MOMENT.format(date);
};

export const cellText = (field: Field, value: unknown, max = 80): string => {
    if (value === undefined || value === null) return "";
    if (field.type === "boolean") return value === true ? T.yes : T.no;
    if (field.type === "date") return dateLabel(value);
    const text = asText(value).replace(/\s+/g, " ").trim();
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

/** Kayda listelerde ve başlıklarda ne denir: dolu ilk metin alanı, yoksa kimliği */
export const recordTitle = (collection: Pick<Collection, "fields">, record: Fields | null | undefined): string => {
    for (const field of collection.fields) {
        if (field.type !== "text") continue;
        const value = record?.[field.name];
        if (typeof value === "string" && value.trim()) return cellText(field, value, 60);
    }
    return typeof record?.id === "string" ? record.id : T.untitled;
};

/** Alanın insanlar için adı: etiketi, yoksa adı */
export const fieldLabel = (field: Pick<Field, "name" | "label">): string => field.label || field.name;

/**
 * Kayıt listesinin sırası: koleksiyonda dizinli bir `order` sayısı varsa ona göre (elle sıralanan içerik: hizmetler),
 * yoksa en yeni kayıt üstte (gelen talepler). `createdAt` her koleksiyonda sıralanabilir.
 */
export const listSort = (collection: Pick<Collection, "fields">): string[] =>
    collection.fields.some((field) => field.name === "order" && field.type === "number" && field.indexed) ? ["order", "-createdAt"] : ["-createdAt"];

/** Kayıt listesinin süzgeçleri: dizinli seçim alanları (durum, tür). API yalnız dizinli alanda süzer */
export const listFilters = (collection: Pick<Collection, "fields">): Field[] => collection.fields.filter((field) => field.type === "select" && field.indexed && (field.options?.length ?? 0) > 0);
