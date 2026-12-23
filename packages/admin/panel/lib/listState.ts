/*
 * Mağaza listelerinin (ürünler, siparişler, indirimler, müşteriler) adresteki durumu: arama (`q`), süzgeçler, sıra
 * (`sort`), sayfa (`page`) ve sayfa boyu (`size`). Listeler sunucuda çizilir; her düğme ve bağlantı yeni bir adrestir,
 * form da GET'tir: JavaScript'siz çalışır, geri tuşu ve paylaşılan bağlantı aynı listeyi açar.
 *
 * Her liste kendi `ListSpec`'ini yazar: hangi sıraların ve süzgeç değerlerinin geçerli olduğu. Adreste geçersiz olan
 * her şey varsayılana düşer (kötü bir bağlantı hata sayfası açmaz). API `limit` + `offset` ister (en çok 100 ve 5000):
 * `queryOf` onları sayfadan hesaplar; süzgeçlerin birden çok değeri API'ye virgülle gider.
 *
 * Saf modüldür (React, Next.js ve istemci yok); testleri ./listState.test.ts'tedir.
 */

/** Adresin sorgusu: Next.js'in `searchParams`'ı ya da `URLSearchParams` */
export type SearchInput = URLSearchParams | Readonly<Record<string, string | readonly string[] | undefined>>;

export interface FilterSpec {
    /** Geçerli değerler; verilmezse her değer geçer (kimlik süzgeçleri: kategori, ürün). Boş değer hiçbir zaman geçmez */
    values?: readonly string[];
    /** Birden çok değer: onay kutusu grubu. Değilse tek değer (sekme, seçim) */
    multi?: boolean;
    /** Serbest değerin en uzun hâli (değerleri sayılmamış süzgeçte); varsayılan 100 */
    maxLength?: number;
}

export interface ListSpec {
    /** Geçerli sıralar (`name`, `-name`…); ilki varsayılan değilse `defaultSort` */
    sorts: readonly string[];
    defaultSort?: string;
    /** Süzgeçler, adresteki adlarıyla. `q`, `sort`, `page` ve `size` süzgeç adı olamaz */
    filters?: Readonly<Record<string, FilterSpec>>;
    /** Seçilebilen sayfa boyları; varsayılan 25, 50, 100 */
    sizes?: readonly number[];
    /** Varsayılan sayfa boyu; varsayılan 50 (başvuru panelin "Sayfa başına 50"si) */
    defaultSize?: number;
    /** Aramanın en uzun hâli (API: 100) */
    maxQuery?: number;
}

export interface ListState {
    q: string;
    sort: string;
    /** Süzgeç adı → seçili değerler (spec sırasıyla; boş dizi yazılmaz) */
    filters: Record<string, string[]>;
    /** 1'den başlar */
    page: number;
    size: number;
}

/** Adresin ayrılmış adları */
export const LIST_PARAMS = { q: "q", sort: "sort", page: "page", size: "size" } as const;

const RESERVED = new Set<string>(Object.values(LIST_PARAMS));

/** API'nin en büyük `offset`'i (docs/API.md §24) */
export const MAX_OFFSET = 5000;

const DEFAULT_SIZES = [25, 50, 100] as const;

const sizesOf = (spec: ListSpec): readonly number[] => (spec.sizes?.length ? spec.sizes : DEFAULT_SIZES);
const defaultSizeOf = (spec: ListSpec): number => {
    const sizes = sizesOf(spec);
    return spec.defaultSize && sizes.includes(spec.defaultSize) ? spec.defaultSize : sizes.includes(50) ? 50 : sizes[0];
};
export const defaultSortOf = (spec: ListSpec): string => (spec.defaultSort && spec.sorts.includes(spec.defaultSort) ? spec.defaultSort : spec.sorts[0] ?? "");

/** Bir adın adresteki değerleri: tekrar eden parametre ve virgüllü değer aynıdır */
const valuesOf = (search: SearchInput, name: string): string[] => {
    const raw: readonly (string | undefined)[] =
        search instanceof URLSearchParams ? search.getAll(name) : ((value) => (value === undefined ? [] : typeof value === "string" ? [value] : value))(search[name]);
    return raw.flatMap((value) => (typeof value === "string" ? value.split(",") : [])).map((value) => value.trim()).filter(Boolean);
};

const firstOf = (search: SearchInput, name: string): string => {
    const raw = search instanceof URLSearchParams ? search.get(name) : search[name];
    const value = typeof raw === "string" ? raw : Array.isArray(raw) ? raw[0] : undefined;
    return typeof value === "string" ? value : "";
};

/** Adresten liste durumu; geçersiz olan her parça varsayılandır */
export const parseList = (search: SearchInput, spec: ListSpec): ListState => {
    const maxQuery = spec.maxQuery ?? 100;
    const q = firstOf(search, LIST_PARAMS.q).trim().replace(/\s+/g, " ").slice(0, maxQuery);
    const wantedSort = firstOf(search, LIST_PARAMS.sort);
    const sort = spec.sorts.includes(wantedSort) ? wantedSort : defaultSortOf(spec);
    const filters: Record<string, string[]> = {};
    for (const [name, filter] of Object.entries(spec.filters ?? {})) {
        if (RESERVED.has(name)) continue;
        const max = filter.maxLength ?? 100;
        const seen = new Set<string>();
        const picked = valuesOf(search, name).filter((value) => {
            if (seen.has(value) || value.length > max || (filter.values && !filter.values.includes(value))) return false;
            seen.add(value);
            return true;
        });
        // Sayılmış değerler spec sırasıyla: adres ve API çağrısı her seferinde aynıdır
        const ordered = filter.values && filter.multi ? filter.values.filter((value) => picked.includes(value)) : picked;
        const kept = filter.multi ? ordered : ordered.slice(0, 1);
        if (kept.length) filters[name] = kept;
    }
    const wantedSize = Number(firstOf(search, LIST_PARAMS.size));
    const size = sizesOf(spec).includes(wantedSize) ? wantedSize : defaultSizeOf(spec);
    const wantedPage = Number(firstOf(search, LIST_PARAMS.page));
    const lastPage = Math.floor(MAX_OFFSET / size) + 1;
    const page = Number.isInteger(wantedPage) && wantedPage >= 1 ? Math.min(wantedPage, lastPage) : 1;
    return { q, sort, filters, page, size };
};

/** Durumun adresteki sorgusu; varsayılan olan parça yazılmaz. Sıra: q, süzgeçler (spec sırasıyla), sort, size, page */
export const searchOf = (state: ListState, spec: ListSpec): URLSearchParams => {
    const search = new URLSearchParams();
    if (state.q) search.set(LIST_PARAMS.q, state.q);
    for (const name of Object.keys(spec.filters ?? {})) {
        const values = state.filters[name];
        if (values?.length) search.set(name, values.join(","));
    }
    if (state.sort && state.sort !== defaultSortOf(spec)) search.set(LIST_PARAMS.sort, state.sort);
    if (state.size !== defaultSizeOf(spec)) search.set(LIST_PARAMS.size, String(state.size));
    if (state.page > 1) search.set(LIST_PARAMS.page, String(state.page));
    return search;
};

export interface ListChange {
    q?: string;
    sort?: string;
    /** Verilen süzgeçlerin yerine geçer; `[]` ya da `null` onu kaldırır */
    filters?: Readonly<Record<string, readonly string[] | null>>;
    page?: number;
    size?: number;
}

/**
 * Değişmiş durum. Arama, süzgeç, sıra ya da sayfa boyu değişince ilk sayfaya dönülür (eski sayfa yeni listede olmayabilir);
 * yalnız `page` değişince sayfa odur.
 */
export const changeList = (state: ListState, change: ListChange): ListState => {
    const filters: Record<string, string[]> = { ...state.filters };
    for (const [name, values] of Object.entries(change.filters ?? {})) {
        if (values?.length) filters[name] = [...values];
        else delete filters[name];
    }
    const resets = change.q !== undefined || change.sort !== undefined || change.filters !== undefined || change.size !== undefined;
    return {
        q: change.q ?? state.q,
        sort: change.sort ?? state.sort,
        filters,
        size: change.size ?? state.size,
        page: change.page ?? (resets ? 1 : state.page),
    };
};

/** Listenin adresi, değişiklikle */
export const listHref = (base: string, state: ListState, spec: ListSpec, change: ListChange = {}): string => {
    const text = searchOf(changeList(state, change), spec).toString();
    return text ? `${base}?${text}` : base;
};

/** Bir süzgeç değerini açar ya da kapar (çok değerli süzgeçte ekler/çıkarır, tek değerlide seçer/kaldırır) */
export const toggleFilter = (state: ListState, spec: ListSpec, name: string, value: string): ListState => {
    const current = state.filters[name] ?? [];
    const multi = spec.filters?.[name]?.multi === true;
    const next = current.includes(value) ? current.filter((entry) => entry !== value) : multi ? [...current, value] : [value];
    return changeList(state, { filters: { [name]: next } });
};

/** Açık süzgeç sayısı (değer başına değil, süzgeç başına); `except` sayılmaz (sekme) */
export const filterCount = (state: ListState, except: readonly string[] = []): number => Object.keys(state.filters).filter((name) => !except.includes(name)).length;

/**
 * Sütun başlığının sırası: başlık `key`'e göre sıralar (`name` ya da `-name` spec'te olmalı). Şu an o sütunla
 * sıralıysa yön (`asc`, `desc`) ve tıklayınca tersi; değilse `first` yönüyle başlar. Sütun sıralanamıyorsa `null`.
 */
export const sortLink = (
    base: string,
    state: ListState,
    spec: ListSpec,
    key: string,
    first: "asc" | "desc" = "asc"
): { href: string; direction: "asc" | "desc" | null } | null => {
    const asc = key;
    const desc = `-${key}`;
    if (!spec.sorts.includes(asc) && !spec.sorts.includes(desc)) return null;
    const direction = state.sort === asc ? "asc" : state.sort === desc ? "desc" : null;
    const wanted = direction === "asc" ? desc : direction === "desc" ? asc : first === "asc" ? asc : desc;
    const target = spec.sorts.includes(wanted) ? wanted : spec.sorts.includes(asc) ? asc : desc;
    return { href: listHref(base, state, spec, { sort: target }), direction };
};

/** SDK sorgusunun liste kısmı: `q`, `sort`, `limit`, `offset` ve süzgeçler (birden çok değer virgülle) */
export const queryOf = (state: ListState): { q?: string; sort: string; limit: number; offset: number } & Record<string, string | number | undefined> => {
    const query: { q?: string; sort: string; limit: number; offset: number } & Record<string, string | number | undefined> = {
        sort: state.sort,
        limit: Math.min(state.size, 100),
        offset: Math.min((state.page - 1) * state.size, MAX_OFFSET),
    };
    if (state.q) query.q = state.q;
    for (const [name, values] of Object.entries(state.filters)) if (values.length) query[name] = values.join(",");
    return query;
};

export interface ListRange {
    /** Gösterilen ilk ve son kaydın sırası (1'den); liste boşsa ikisi de 0 */
    from: number;
    to: number;
    total: number;
    pages: number;
    /** Önceki ve sonraki sayfa; yoksa `null` */
    prev: number | null;
    next: number | null;
}

/** "1–50 / 120" satırının sayıları; `shown` bu sayfada gelen kayıt sayısı */
export const rangeOf = (state: ListState, total: number, shown: number): ListRange => {
    const offset = (state.page - 1) * state.size;
    const pages = Math.max(1, Math.min(Math.ceil(total / state.size), Math.floor(MAX_OFFSET / state.size) + 1));
    const from = shown > 0 ? offset + 1 : 0;
    const to = shown > 0 ? offset + shown : 0;
    return { from, to, total, pages, prev: state.page > 1 ? state.page - 1 : null, next: state.page < pages && offset + shown < total ? state.page + 1 : null };
};

/**
 * GET formunun gizli girdileri: formun kendi girdileri dışında kalan durum (aramanın formu süzgeçleri ve sırayı,
 * süzgecin formu aramayı ve sırayı korur). `omit` formun kendi yazdığı adlardır. Sayfa hiçbir zaman taşınmaz: form
 * gönderilince ilk sayfaya dönülür.
 */
export const hiddenInputs = (state: ListState, spec: ListSpec, omit: readonly string[]): [string, string][] => {
    const out: [string, string][] = [];
    const search = searchOf({ ...state, page: 1 }, spec);
    for (const [name, value] of search) if (!omit.includes(name)) out.push([name, value]);
    return out;
};
