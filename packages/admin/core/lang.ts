/*
 * Arayüz dilinin saf yarısı: çekirdek (`core/`) ve testli saf modüller (`panel/shell/model.ts`,
 * `panel/lib/structured.ts`, `editor/canvas/textValue.ts` …) sitenin yapılandırmasını içe aktarmaz. Kullanıcıya görünen
 * metin üreten saf işlev dili parametre olarak alır (varsayılan `tr`); arayüz `i18n.ts`'teki `UI_LANG`'ı geçirir.
 */

/** Panelin ve düzenleyicinin dilleri */
export type UiLang = "tr" | "en";

export const UI_LANGS: readonly UiLang[] = ["tr", "en"];

/** Tanınmayan değer Türkçedir */
export const asUiLang = (value: unknown): UiLang => (value === "en" ? "en" : "tr");

/** Tarih ve sayı biçimlerinin yerel ayarı */
export const localeOf = (lang: UiLang): string => (lang === "en" ? "en-US" : "tr-TR");

/**
 * Bir modülün iki dildeki metinleri: iki dil aynı anahtarları ve aynı türleri taşır (değer metin ya da metin döndüren
 * işlev). Eksik anahtar derlemede yakalanır.
 */
export type Texts<T extends Record<string, unknown>> = { tr: T; en: { [K in keyof T]: T[K] } };

/** İstenen dildeki metinler */
export const pick = <T extends Record<string, unknown>>(dict: Texts<T>, lang: UiLang): T => (lang === "en" ? (dict.en as T) : dict.tr);

/** Dile göre büyük ve küçük harf: Türkçede "i" → "İ", "I" → "ı" */
export const upperIn = (text: string, lang: UiLang): string => text.toLocaleUpperCase(lang);
export const lowerIn = (text: string, lang: UiLang): string => text.toLocaleLowerCase(lang);
