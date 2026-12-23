/*
 * İçe aktarma ekranının adımları (../../../next/store/products/import.tsx, ./ImportFlow.tsx): dosya seçilir, önizlenir
 * (`dryRun`: hiçbir şey yazılmaz), onaylanınca aktarılır. Önizlenen CSV onay adımına sayfada taşınır: kişi dosyayı
 * yeniden seçmez, onaylanan dosya önizlenenin aynısıdır.
 */

/** API'nin raporu (SDK `StoreImportResult` buna uyar) */
export interface ImportReport {
    dryRun: boolean;
    rows: number;
    created: number;
    updated: number;
    skipped: number;
    errors: { row: number; field: string; message: string }[];
}

export type ImportMode = "upsert" | "create";

export interface ImportState {
    step: "upload" | "preview" | "done";
    error?: string;
    report?: ImportReport;
    /** Önizlenen dosyanın metni: onay adımında yeniden gönderilir */
    csv?: string;
    mode?: ImportMode;
    fileName?: string;
}

export const IMPORT_START: ImportState = { step: "upload" };

/** API'nin sınırı: CSV metni UTF-8'de en çok bu kadar bayt (1536 KiB; backend `CSV_MAX_BYTES`, aşarsa 413) */
export const MAX_IMPORT_BYTES = 1_572_864;

/** Metnin UTF-8 bayt sayısı (API'nin saydığı gibi; ş, ğ, ı iki bayttır) */
export const utf8Bytes = (text: string): number => new TextEncoder().encode(text).length;
