/*
 * Ülkeler (ISO 3166-1 alpha-2): mağaza ayarlarının ülke seçimleri (ödeme adımının varsayılan ülkesi, gönderim
 * seçeneğinin ülkeleri, ülkeye özgü vergi oranları). Adlar arayüzün dilinde `Intl.DisplayNames`'ten gelir; kod listesi
 * buradadır, çünkü tarayıcılar ve Node bölge kodlarını listelemez.
 *
 * İçinde React ve Perafly istemcisi yoktur; testleri ./forms.test.ts'tedir.
 */
import type { UiLang } from "../../../core/lang";

/** Bütün atanmış ISO 3166-1 alpha-2 kodları */
export const COUNTRY_CODES: readonly string[] = (
    "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI " +
    "CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP " +
    "GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK " +
    "LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA " +
    "PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF " +
    "TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW"
).split(" ");

const KNOWN = new Set(COUNTRY_CODES);

/** Bilinen bir ülke kodu mu (büyük harfle) */
export const isCountry = (value: string): boolean => KNOWN.has(value);

/**
 * Yazılan kod → büyük harfli kod; bilinmiyorsa `null`. ASCII denetimi büyük harfe çevirmeden önce yapılır (Türkçe "ır"
 * "IR" olmasın).
 */
export const countryFrom = (input: string): string | null => {
    const value = input.trim();
    if (!/^[A-Za-z]{2}$/.test(value)) return null;
    const code = value.toUpperCase();
    return KNOWN.has(code) ? code : null;
};

const NAMES = new Map<UiLang, Intl.DisplayNames | null>();

const namesIn = (lang: UiLang): Intl.DisplayNames | null => {
    if (!NAMES.has(lang)) {
        try {
            NAMES.set(lang, new Intl.DisplayNames([lang === "en" ? "en" : "tr"], { type: "region" }));
        } catch {
            NAMES.set(lang, null);
        }
    }
    return NAMES.get(lang) ?? null;
};

/** Ülkenin adı arayüzün dilinde; bilinmiyorsa kodun kendisi */
export const countryName = (code: string, lang: UiLang = "tr"): string => {
    try {
        return namesIn(lang)?.of(code) ?? code;
    } catch {
        return code;
    }
};

/** Seçim listesi: adına göre sıralı (arayüzün dilinin harf sırasıyla) */
export const countryOptions = (lang: UiLang = "tr"): { value: string; label: string }[] => {
    const locale = lang === "en" ? "en" : "tr";
    return COUNTRY_CODES.map((code) => ({ value: code, label: countryName(code, lang) })).sort((a, b) => a.label.localeCompare(b.label, locale));
};

/** Ülke listesinin kısa yazımı: "Türkiye, Almanya ve 3 ülke daha" yerine adlar virgülle; boşsa `null` (bütün ülkeler) */
export const countryList = (codes: readonly string[], lang: UiLang = "tr", max = 3): string | null => {
    if (!codes.length) return null;
    const names = codes.slice(0, max).map((code) => countryName(code, lang));
    const rest = codes.length - names.length;
    if (!rest) return names.join(", ");
    return lang === "en" ? `${names.join(", ")} and ${rest} more` : `${names.join(", ")} ve ${rest} ülke daha`;
};
