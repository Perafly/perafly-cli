/*
 * Siparişler ekranlarının saf kuralları: listenin API sorgusu ve dışa aktarmanın gövdesi (adresteki günler saat dilimli
 * ana çevrilir), siparişin hangi işlemleri gösterdiği (gönder, iptal, iade) ve formdan gelen satır adetleri.
 *
 * İşlemlerin görünmesi yalnız arayüzdür: neye izin verildiğine ve siparişin o işleme uyup uymadığına API karar verir
 * (409 `store_order_state`). Kurallar API'ninkilerle aynı hesabı yapar (backend app/src/store/orderRules.ts:
 * `leftToFulfill`, `planRestock`): gösterilen düğme çoğu zaman işe yarar, yaramazsa API'nin cevabı görünür.
 *
 * Saf modüldür (React, Next.js ve SDK yok); testleri ./rules.test.ts'tedir.
 */
import { queryOf, type ListState } from "../../lib/listState";
import { integerFrom, isoFromLocalDay } from "../../lib/store";

/* ─── Liste ─── */

type Query = Record<string, string | number | undefined>;

const dayOf = (state: ListState, name: "from" | "to", timeZone: string): string | undefined => {
    const day = state.filters[name]?.[0];
    if (!day) return undefined;
    return isoFromLocalDay(day, timeZone, name === "to") ?? undefined;
};

/**
 * Sipariş listesinin API sorgusu (`listStoreOrders`). Sekme yoksa `view=all` (API sekmesiz sorguda yalnız ödenmişleri
 * listeler). `from` ve `to` adreste gündür: `from` günün başından, `to` o günün sonuna dek (API'nin `to`'su hariçtir,
 * ertesi günün başı gönderilir). Geçersiz gün gönderilmez. `attention` yalnız `true` olarak gider.
 */
export const orderQueryOf = (state: ListState, timeZone: string): Query => {
    const query: Query = { ...queryOf(state) };
    delete query.from;
    delete query.to;
    delete query.attention;
    if (!query.view) query.view = "all";
    const from = dayOf(state, "from", timeZone);
    const to = dayOf(state, "to", timeZone);
    if (from) query.from = from;
    if (to) query.to = to;
    if (state.filters.attention?.[0] === "true") query.attention = "true";
    return query;
};

/** Dışa aktarmanın gövdesi (`exportStoreOrders`): seçili satırlar ya da sekme ve tarih aralığı (öteki süzgeçler API'de yoktur) */
export const orderExportOf = (state: ListState, ids: readonly string[], timeZone: string): { ids?: string[]; view?: string; from?: string; to?: string } => {
    if (ids.length) return { ids: [...ids] };
    const out: { view?: string; from?: string; to?: string } = { view: state.filters.view?.[0] ?? "all" };
    const from = dayOf(state, "from", timeZone);
    const to = dayOf(state, "to", timeZone);
    if (from) out.from = from;
    if (to) out.to = to;
    return out;
};

/** Adresteki gün geçerli mi ("2026-12-01"); tarih menüsü geçersiz günü göstermez */
export const isDay = (value: string | undefined): value is string => typeof value === "string" && isoFromLocalDay(value, "UTC") != null;

/* ─── Siparişin işlemleri ─── */

export interface LineFacts {
    id: string;
    type?: string;
    quantity: number;
    fulfilledQuantity: number;
    cancelledQuantity: number;
    restockedQuantity: number;
}

export interface OrderFacts {
    status: string;
    paymentStatus: string;
    lines: readonly LineFacts[];
    refundableMinor: number;
    pendingRefundMinor: number;
}

const whole = (value: unknown): number => (typeof value === "number" && Number.isInteger(value) && value > 0 ? value : 0);

/** Satırda gönderilmeyi bekleyen adet */
export const leftToShip = (line: LineFacts): number => Math.max(0, whole(line.quantity) - whole(line.fulfilledQuantity) - whole(line.cancelledQuantity));

/** Satırdan stoğa en çok dönebilecek adet (daha önce dönenler düşülür) */
export const restockableOf = (line: LineFacts): number => Math.max(0, whole(line.quantity) - whole(line.restockedQuantity));

export interface OrderActions {
    /** Kalan satırları kargoya ver */
    ship: boolean;
    /** İptal: ödenmemiş sipariş (`unpaid`, sipariş yazma izni) ya da ödenmiş ve gönderilmemiş sipariş (`paid`: tam iade, iade izni) */
    cancel: "unpaid" | "paid" | null;
    /** Kısmi ya da tam iade (iade izni) */
    refund: boolean;
}

const PAID = new Set(["paid", "partially_refunded"]);
const CLOSED = new Set(["cancelled", "expired", "refunded"]);

/**
 * Siparişin gösterdiği işlemler. `write`: siparişleri değiştirme izni; `refunds`: iade izni (ödenmiş siparişin iptali de).
 * Sonuçlanmamış bir iade varken ne kargo ne iade ne ödenmiş iptal gösterilir: API üçünü de reddeder (`refund_pending`).
 */
export const orderActions = (order: OrderFacts, access: { write: boolean; refunds: boolean }): OrderActions => {
    const paid = PAID.has(order.paymentStatus);
    const open = !CLOSED.has(order.status);
    const pending = whole(order.pendingRefundMinor) > 0;
    const left = order.lines.some((line) => leftToShip(line) > 0);
    const shipped = order.lines.some((line) => whole(line.fulfilledQuantity) > 0);
    const cancel =
        order.status === "pending_payment" ? (access.write ? "unpaid" : null) : paid && open && !shipped && !pending && access.refunds ? "paid" : null;
    return {
        ship: access.write && paid && open && left && !pending,
        cancel,
        refund: access.refunds && paid && !pending && whole(order.refundableMinor) > 0,
    };
};

/* ─── Kargo formu ─── */

/** Kargo gövdesinin sınırları (API §24.5: `carrier` ≤ 80, `trackingNumber` ≤ 120, `trackingUrl` ≤ 2048) */
export const CARRIER_MAX = 80;
export const TRACKING_NUMBER_MAX = 120;
export const TRACKING_URL_MAX = 2048;

/** Kargo takip adresi: boşluksuz, `http://` ya da `https://` ile başlayan, sunucusu olan bir adres (en çok 2048 karakter) */
export const isTrackingUrl = (value: string): boolean => {
    if (!value || value.length > TRACKING_URL_MAX || /\s/.test(value)) return false;
    try {
        const url = new URL(value);
        return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.host);
    } catch {
        return false;
    }
};

/* ─── Formdaki satır adetleri ─── */

export interface LineLimit {
    id: string;
    max: number;
}

/**
 * Formun satır sınırları: sayfa her satır için `<önek><satır>` adlı gizli bir girdiye en çok adedi yazar (kargoda kalan,
 * iadede stoğa dönebilecek). Kimliği bozuk ya da sınırı geçersiz olan girdi yok sayılır; en çok 200 satır.
 */
export const lineLimits = (entries: Iterable<[string, unknown]>, prefix: string): LineLimit[] => {
    const out: LineLimit[] = [];
    const seen = new Set<string>();
    for (const [name, raw] of entries) {
        if (!name.startsWith(prefix) || typeof raw !== "string") continue;
        const id = name.slice(prefix.length);
        const max = integerFrom(raw, 0, 1_000_000);
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || seen.has(id) || typeof max !== "number") continue;
        seen.add(id);
        out.push({ id, max });
        if (out.length === 200) break;
    }
    return out;
};

export type LineQuantities = { ok: true; value: { line: string; quantity: number }[]; all: boolean } | { ok: false; field: string };

/**
 * Formdaki satır adetleri (`<önek><satır>` adlı girdiler) → API'nin `lines` / `restock` listesi. Boş ya da 0 olan satır
 * gönderilmez. Sınırı aşan ya da tamsayı olmayan adet o girdinin adıyla hatadır. `all`: her satırın adedi sınırına
 * eşit (kargoda "kalan her şey": API'ye satır gönderilmez). Sınırı 0 olan satır sayılmaz.
 */
export const lineQuantities = (get: (name: string) => string, prefix: string, limits: readonly LineLimit[]): LineQuantities => {
    const value: { line: string; quantity: number }[] = [];
    let all = true;
    for (const { id, max } of limits) {
        if (max <= 0) continue;
        const name = `${prefix}${id}`;
        const quantity = integerFrom(get(name).trim() === "" ? "0" : get(name), 0, max);
        if (quantity === undefined || quantity === null) return { ok: false, field: name };
        if (quantity !== max) all = false;
        if (quantity) value.push({ line: id, quantity });
    }
    return { ok: true, value, all: all && value.length > 0 };
};

/**
 * Zaman çizelgesinin bilmediği olay türünün okunur adı (`label_printed` → "Label printed."): daha yeni bir API'nin
 * yazdığı tür de kaybolmadan görünür. Boşsa "—".
 */
export const humanizeEventType = (type: string): string => {
    const text = type.replace(/[_.-]+/g, " ").replace(/\s+/g, " ").trim();
    return text ? `${text.charAt(0).toUpperCase()}${text.slice(1)}.` : "—";
};
