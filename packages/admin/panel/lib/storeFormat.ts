/*
 * Mağaza ekranlarının tutar ve tarih yazımı, arayüzün dilinde ve saat diliminde. Tutar her zaman tamsayı kuruştur;
 * yazımı SDK'nın `formatMoney`'sidir (Intl). Tarih girdileri için saat dilimli dönüşümler ./store.ts'tedir
 * (`localInputFromIso`, `isoFromLocalInput`, `localDayFromIso`, `isoFromLocalDay`): `UI_TIME_ZONE` ile çağrılır.
 */
import { formatMoney } from "@perafly/site";
import { UI_LOCALE, UI_TIME_ZONE, dateFormat } from "../../i18n";

/** 4990, "TRY" → "₺49,90" */
export const money = (minor: number | null | undefined, currency: string): string => (typeof minor === "number" && Number.isInteger(minor) ? formatMoney(minor, currency, UI_LOCALE) : "");

/** Bir fiyat aralığı: en düşük ile en yüksek aynıysa tek tutar */
export const moneyRange = (minMinor: number, maxMinor: number, currency: string): string =>
    minMinor === maxMinor ? money(minMinor, currency) : `${money(minMinor, currency)} – ${money(maxMinor, currency)}`;

const DAY = dateFormat({ day: "numeric", month: "short", year: "numeric" });
const MOMENT = dateFormat({ day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** ISO zaman → "22 Ara 2026" (`time`: saatiyle) */
export const storeDate = (iso: string | null | undefined, time = false): string => {
    if (!iso) return "";
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? "" : (time ? MOMENT : DAY).format(date);
};

/** Tarih girdilerinin saat dilimi (paneli ayarlayan sitenin) */
export const STORE_TIME_ZONE = UI_TIME_ZONE;
