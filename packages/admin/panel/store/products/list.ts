/*
 * Ürün listesinin adres durumu (../../lib/listState.ts): arama, süzgeçler, sıra, sayfa. Değerler sözleşmenindir
 * (backend app/v1/openapiStore.ts `listStoreProducts`); süzgeçlerin adları SDK sorgusunun adlarıdır, `queryOf`'un
 * çıktısı doğrudan `products.list`'e gider. Mağazanın ana sayfası `stock` süzgecine bağlanır (../../../next/store/home.tsx).
 *
 * Sekmeler ürün türüdür (başvuru panelin "Tümü · Fiziksel · Hizmetler"i): `type` bu yüzden tek değerlidir. Sekmelerin
 * sayıları aynı arama ve süzgeçlerle, türü değiştirilmiş tek bir sorguyla okunur (`typeCountQuery`).
 *
 * Saf modüldür; testleri ./list.test.ts'tedir.
 */
import { queryOf, type ListSpec, type ListState } from "../../lib/listState";
import { PRODUCT_SORT_VALUES, PRODUCT_TYPE_VALUES, STOCK_FILTER_VALUES, VISIBILITY_VALUES } from "../../lib/storeLabels";

export const PRODUCT_LIST: ListSpec = {
    sorts: PRODUCT_SORT_VALUES,
    defaultSort: "-updated",
    filters: {
        // Sekmeler: tek değer
        type: { values: PRODUCT_TYPE_VALUES },
        visibility: { values: VISIBILITY_VALUES, multi: true },
        // API tek değer alır
        stock: { values: STOCK_FILTER_VALUES },
        category: { multi: true, maxLength: 64 },
        tag: { multi: true, maxLength: 64 },
        // Onay kutusu olsun diye çok değerli; tek değeri "true"dur
        onSale: { values: ["true"], multi: true },
        featured: { values: ["true"], multi: true },
    },
};

/** Ürün türü sekmelerinin süzgeç adı */
export const TYPE_FILTER = "type";

export type ProductTypeValue = (typeof PRODUCT_TYPE_VALUES)[number];

/**
 * Sekme sayıları için ikinci sorgu: aynı arama ve süzgeçler, tür sekmesi değiştirilmiş, tek kayıt (yalnız `total`
 * okunur). Etkin sekme "Tümü" ise fiziksel ürünler sayılır (hizmetler = toplam − fiziksel); bir türün sekmesindeyse
 * öteki tür sayılır.
 */
export const typeCountQuery = (state: ListState): { type: ProductTypeValue; query: ReturnType<typeof queryOf> } => {
    const current = state.filters[TYPE_FILTER]?.[0];
    const type: ProductTypeValue = current === "physical" ? "service" : "physical";
    const query = queryOf({ ...state, filters: { ...state.filters, [TYPE_FILTER]: [type] }, page: 1, size: 1 });
    return { type, query: { ...query, limit: 1, offset: 0 } };
};

/**
 * Sekmelerin sayıları: listenin toplamı (`listTotal`, etkin sekmenin sayısı) ve ikinci sorgunun toplamı (`otherTotal`,
 * `typeCountQuery`'nin türü). İkinci sorgu okunamadıysa (`null`) yalnız etkin sekmenin sayısı bilinir.
 */
export const typeCounts = (state: ListState, listTotal: number, other: { type: ProductTypeValue; total: number } | null): { all?: number; physical?: number; service?: number } => {
    const current = state.filters[TYPE_FILTER]?.[0];
    if (!other) return current === "physical" ? { physical: listTotal } : current === "service" ? { service: listTotal } : { all: listTotal };
    if (current === "physical") return { physical: listTotal, service: other.total, all: listTotal + other.total };
    if (current === "service") return { service: listTotal, physical: other.total, all: listTotal + other.total };
    return { all: listTotal, physical: other.total, service: Math.max(0, listTotal - other.total) };
};

/**
 * İşlemden sonra dönülecek liste adresi: formun gizli `back` girdisi. Yalnız verilen tabanın (ürün listesi) kendisi ya
 * da sorgulu hâli kabul edilir; başka her şey tabandır (açık yönlendirme olmasın).
 */
export const safeBack = (value: string, base: string): string => {
    if (value === base) return base;
    if (!value.startsWith(`${base}?`) || value.length > 2000) return base;
    return [...value].some((letter) => letter.charCodeAt(0) < 32 || letter === "\\") ? base : value;
};

/** Adrese bir bildirim (`done=<anahtar>`) ya da hata (`error=<kod>`) ekler; varsa eskisini değiştirir */
export const withParam = (href: string, name: "done" | "error", value: string): string => {
    const [path, query = ""] = href.split("?", 2);
    const search = new URLSearchParams(query);
    search.delete("done");
    search.delete("error");
    search.set(name, value);
    return `${path}?${search.toString()}`;
};

/** Ürün ekranlarının bildirimleri (`?done=…`): işlem yönlendirince sayfa bunu gösterir */
export const DONE_KEYS = ["created", "saved", "duplicated", "deleted", "updated", "stock", "imported", "category", "categoryDeleted", "columns"] as const;
export type DoneKey = (typeof DONE_KEYS)[number];

/** Adresteki bildirim anahtarı; tanınmayan `null` */
export const doneOf = (search: Readonly<Record<string, string | string[] | undefined>>): DoneKey | null => {
    const value = search.done;
    return typeof value === "string" && (DONE_KEYS as readonly string[]).includes(value) ? (value as DoneKey) : null;
};

/** Dışa aktarmanın yazı süzgeçleri (birden çok değer virgülle) */
const EXPORT_FILTERS = ["visibility", "type", "category", "tag", "stock"] as const;
/** Dışa aktarmanın onay kutusu süzgeçleri: adreste "true", API'ye boolean */
const EXPORT_FLAGS = ["onSale", "featured"] as const;

export interface ProductExportBody {
    ids?: string[];
    q?: string;
    visibility?: string;
    type?: string;
    category?: string;
    tag?: string;
    stock?: string;
    onSale?: boolean;
    featured?: boolean;
}

/**
 * Dışa aktarmanın gövdesi (`exportStoreProducts`): seçili satırlar varsa yalnız onlar; yoksa listenin araması ve bütün
 * süzgeçleri. İşaretsiz onay kutusu gönderilmez (`false` "indirimde olmayanlar" demek olurdu).
 */
export const productExportOf = (state: ListState, ids: readonly string[]): ProductExportBody => {
    if (ids.length) return { ids: [...ids] };
    const body: ProductExportBody = {};
    if (state.q) body.q = state.q;
    for (const name of EXPORT_FILTERS) if (state.filters[name]?.length) body[name] = state.filters[name].join(",");
    for (const name of EXPORT_FLAGS) if (state.filters[name]?.includes("true")) body[name] = true;
    return body;
};
