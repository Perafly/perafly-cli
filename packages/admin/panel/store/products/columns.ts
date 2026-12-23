/*
 * Ürün listesinin sütun seçimi ("Göster"): hangi sütunların görüneceği. Seçim tarayıcıda bir çerezde durur (panelin
 * yolunda, `/admin`): liste adresi paylaşılınca karşı tarafın kendi seçimi geçerlidir, sıralama ve sayfa değişince seçim
 * kaybolmaz. Ad sütunu hep görünür.
 *
 * Saf modüldür; testleri ./columns.test.ts'tedir.
 */

/** Seçilebilen sütunlar, tablodaki sırasıyla */
export const PRODUCT_COLUMNS = ["price", "stock", "visibility", "type", "sku", "gtin", "mpn"] as const;
export type ProductColumn = (typeof PRODUCT_COLUMNS)[number];

/** Seçim yokken görünenler */
export const DEFAULT_COLUMNS: readonly ProductColumn[] = ["price", "stock", "visibility"];

/** Çerezin adı ve "hiçbiri" işareti (bütün sütunları kapatan seçim boş değerden ayrılsın) */
export const COLUMN_COOKIE = "pf_admin_product_columns";
const NONE = "-";

const isColumn = (value: string): value is ProductColumn => (PRODUCT_COLUMNS as readonly string[]).includes(value);

/** Çerezin değerinden seçim: tanınmayan atlanır, tablodaki sıraya konur; çerez yoksa ya da bozuksa varsayılan */
export const columnsFrom = (value: string | null | undefined): ProductColumn[] => {
    if (value === NONE) return [];
    if (!value) return [...DEFAULT_COLUMNS];
    const picked = new Set(value.split(",").map((part) => part.trim()).filter(isColumn));
    return picked.size ? PRODUCT_COLUMNS.filter((column) => picked.has(column)) : [...DEFAULT_COLUMNS];
};

/** Seçimin çerezdeki değeri; seçim yoksa "hiçbiri" işareti */
export const columnsValue = (columns: readonly string[]): string => {
    const picked = PRODUCT_COLUMNS.filter((column) => columns.includes(column));
    return picked.length ? picked.join(",") : NONE;
};
