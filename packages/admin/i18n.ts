/*
 * Arayüzün dili ve metinleri (panel, tam ekran sayfalar, giriş, düzenleyici, tuvaldeki araçlar).
 *
 * Dil sitenin `@site/config`'indeki `ADMIN.lang`'dır: `tr` (varsayılan) ya da `en`. Sitenin kendi dilinden bağımsızdır:
 * İngilizce bir sitenin paneli Türkçe olabilir. Değer derleme anında okunur; sunucuda ve tarayıcıda aynıdır, bağlam
 * sağlayıcısı gerekmez.
 *
 * Metinler kullanıldıkları modülde durur, iki dilde yan yana:
 *
 *     const T = texts({
 *         tr: { save: "Kaydet", count: (n: number) => `${n} kayıt` },
 *         en: { save: "Save", count: (n: number) => `${n} records` },
 *     });
 *     <button>{T.save}</button>  {T.count(3)}
 *
 * İki dil aynı anahtarları taşımazsa derleme düşer. Saf modüller (`core/`, testli modeller) bunu içe aktarmaz; dili
 * parametre alır (core/lang.ts).
 */
import * as config from "@site/config";
import type { SiteConfig } from "./contract";
import { asUiLang, localeOf, lowerIn, pick, upperIn, type Texts, type UiLang } from "./core/lang";

export type { UiLang } from "./core/lang";

const admin: Partial<SiteConfig["ADMIN"]> = (config as Partial<SiteConfig>).ADMIN ?? {};

/** Arayüzün dili; paketin her kökü bunu `lang` olarak taşır (bin/rules.test.mjs) */
export const UI_LANG: UiLang = asUiLang(admin.lang);

/** Tarih ve sayıların yerel ayarı (`tr-TR`, `en-US`) */
export const UI_LOCALE: string = localeOf(UI_LANG);

/** Tarih ve saatlerin gösterildiği saat dilimi */
export const UI_TIME_ZONE: string = typeof admin.timeZone === "string" && admin.timeZone ? admin.timeZone : "Europe/Istanbul";

/** Modülün metinleri, arayüzün dilinde */
export const texts = <T extends Record<string, unknown>>(dict: Texts<T>): T => pick(dict, UI_LANG);

/** Arayüzün dilinin kurallarıyla büyük ve küçük harf */
export const upper = (text: string): string => upperIn(text, UI_LANG);
export const lower = (text: string): string => lowerIn(text, UI_LANG);

/** Arayüzün yerel ayarıyla sayı */
export const formatNumber = (value: number, options?: Intl.NumberFormatOptions): string => value.toLocaleString(UI_LOCALE, options);

/** Arayüzün yerel ayarı ve saat dilimiyle tarih biçimi (`timeZone` verilirse o kullanılır, ör. yalnız gün için "UTC") */
export const dateFormat = (options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat =>
    new Intl.DateTimeFormat(UI_LOCALE, { timeZone: UI_TIME_ZONE, ...options });
