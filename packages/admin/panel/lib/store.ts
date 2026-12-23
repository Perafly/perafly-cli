/*
 * Mağazanın panelde bilinenlerinin saf yarısı (backend docs/API.md §24): tutarlar, oranlar, adetler, etiketler, tarih
 * girdileri, rolün mağaza izinlerinin formu ve ilk mağazanın (0.3.0) koleksiyonlarının tanınması.
 *
 * Mağaza artık sitenin koleksiyonları değildir: ürün, sipariş, indirim, müşteri ve kategori API'nin kendi kaynaklarıdır
 * (`/store/…`). Oturumun mağazada neye erişebildiği ve mağazanın kurulu olup olmadığı API'den okunur
 * (./storeAccess.ts: rolün izinleri ve `getStoreSummary`); burada yalnız React'siz, istemcisiz hesaplar vardır.
 * Eski koleksiyonları tanıyan işlevler (`isStoreCollection`…) yalnız iki iş için kalır: mağaza kurulunca o koleksiyonlar
 * İçerik'te gizlenir, kurulmamış projede kayıt ekranları onların tutarlarını para olarak yazmaya devam eder.
 *
 * Tutarlar API'de en küçük birim (kuruş) cinsinden tamsayıdır; burada hiçbir tutar kesirli sayıyla hesaplanmaz. Para
 * olarak yazımı ekranındır (`formatMoney`, arayüzün yerel ayarı). Vergi oranları baz puandır (2000 = %20).
 *
 * İçinde React, Next.js ve Perafly istemcisi yoktur; testleri ./store.test.ts'tedir.
 */
import type { UiLang } from "../../core/lang";

/** Şemanın burada bilinen kadarı (Perafly istemcisinin `Collection`'ı buna uyar) */
export interface StoreCollectionShape {
  name: string;
  fields: readonly { name: string; type: string }[];
}

/* ─── İlk mağazanın (0.3.0) koleksiyonları ─── */

/** Hazır ayarın koleksiyonları ve her birini tanıtan alanları */
const SHAPES: Readonly<Record<string, readonly string[]>> = {
  products: ["slug", "status", "price"],
  orders: ["number", "status", "lines", "totalMinor", "currency"],
  discounts: ["code", "kind", "value"],
  customers: ["email", "totalSpentMinor"],
};

/** Koleksiyon mağazanın hazır ayarındaki koleksiyon mu: adı ve tanıtan alanları tutuyor */
export const isStoreCollection = (collection: StoreCollectionShape): boolean => {
  const needed = Object.prototype.hasOwnProperty.call(SHAPES, collection.name) ? SHAPES[collection.name] : null;
  return needed !== null && needed.every((name) => collection.fields.some((field) => field.name === name));
};

/** Siparişlerin koleksiyonu mu (mağazanınki) */
export const isStoreOrders = (collection: StoreCollectionShape): boolean => collection.name === "orders" && isStoreCollection(collection);

/** Eski mağazanın koleksiyonlarından biri var mı (oturumun okuyabildikleri arasında). Mağazanın kurulu olduğunu söylemez */
export const hasStore = (collections: readonly StoreCollectionShape[]): boolean => collections.some(isStoreCollection);

/** Eski mağazanın koleksiyonlarının adları: mağaza kurulunca İçerik'te gizlenirler (../lib/site.ts `adminNav`) */
export const legacyStoreCollections = (collections: readonly StoreCollectionShape[]): string[] => collections.filter(isStoreCollection).map((collection) => collection.name);

/** Tutar alanı mı: mağaza koleksiyonunda `price`, `compareAtPrice` ya da adı `…Minor` ile biten sayı alanı */
export const isMoneyField = (collection: StoreCollectionShape, field: { name: string; type: string }): boolean =>
  field.type === "number" && (field.name === "price" || field.name === "compareAtPrice" || /Minor$/.test(field.name)) && isStoreCollection(collection);

/**
 * Siparişin formda gösterilmeyen alanları: ödeme anında yazılanlar ve tutarlar (sipariş özeti gösterir). Düzenlenebilir
 * kalanlar durum, e-posta, not ve kargo bilgisidir.
 */
export const ORDER_SYSTEM_FIELDS: readonly string[] = [
  "number",
  "lines",
  "customer",
  "shippingAddress",
  "subtotalMinor",
  "discountMinor",
  "shippingMinor",
  "totalMinor",
  "currency",
  "discountCode",
  "paymentId",
  "paidAt",
  "reservedUntil",
  "fulfilledAt",
  "locale",
];

/** Siparişin durumları (API'nin değerleri) */
export const ORDER_STATUSES = ["pending_payment", "paid", "fulfilled", "cancelled", "expired", "refunded"] as const;
export type OrderStatusValue = (typeof ORDER_STATUSES)[number];

export const isOrderStatus = (value: unknown): value is OrderStatusValue => typeof value === "string" && (ORDER_STATUSES as readonly string[]).includes(value);

type Plain = Record<string, unknown>;

const isPlain = (value: unknown): value is Plain => typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** Tutar ya da adet: tamsayıysa kendisi, değilse 0 */
export const amount = (value: unknown): number => (typeof value === "number" && Number.isInteger(value) ? value : 0);

export interface OrderLine {
  title: string;
  sku: string;
  quantity: number;
  /** Birim fiyat, kuruş */
  priceMinor: number;
  /** Satırın tutarı: birim fiyat × adet */
  totalMinor: number;
}

/** Siparişin satırları (`lines` JSON'u); bozuk öge atlanır. Adı olmayan satır ürünün kimliğiyle yazılır */
export const orderLines = (value: unknown): OrderLine[] =>
  Array.isArray(value)
    ? value.flatMap((entry): OrderLine[] => {
        if (!isPlain(entry)) return [];
        const quantity = amount(entry.quantity);
        const priceMinor = amount(entry.priceMinor);
        return [{ title: text(entry.title) || text(entry.product), sku: text(entry.sku), quantity, priceMinor, totalMinor: quantity * priceMinor }];
      })
    : [];

/** Siparişin müşterisi: adı ve telefonu (`customer` JSON'u) ve e-postası (kendi alanı) */
export const orderCustomer = (customer: unknown, email: unknown): { name: string; email: string; phone: string } => ({
  name: isPlain(customer) ? text(customer.name) : "",
  email: text(email),
  phone: isPlain(customer) ? text(customer.phone) : "",
});

/**
 * Teslimat adresinin satırları (`shippingAddress` JSON'u): sokak, ikinci satır, "ilçe, il posta kodu", ülke. Boş parça
 * yazılmaz; adres yoksa boş liste.
 */
export const addressLines = (value: unknown): string[] => {
  if (!isPlain(value)) return [];
  const place = [text(value.district), text(value.city)].filter(Boolean).join(", ");
  const city = [place, text(value.postalCode)].filter(Boolean).join(" ");
  return [text(value.line1), text(value.line2), city, text(value.country)].filter(Boolean);
};

/**
 * Girilen tutar (ana birim: "49,90", "49.90", "1000") → kuruş. Boşsa `null`; sayı değilse, eksiyse ya da ikiden çok
 * ondalığı varsa `undefined` (çağıran hatayı söyler). Binlik ayırıcı kabul edilmez: "1.000" bin değil, bir liradır.
 */
export const minorFromMajor = (input: string): number | null | undefined => {
  const value = input.trim();
  if (value === "") return null;
  const match = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(value);
  if (!match) return undefined;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
};

/** Kuruş → girdide gösterilen ana birim: 4990 → "49,90" (Türkçe) ya da "49.90"; küsuratsız tutar tamsayı yazılır */
export const majorFromMinor = (minor: number, lang: UiLang = "tr"): string => {
  const whole = Math.trunc(minor / 100);
  const cents = Math.abs(minor % 100);
  return cents ? `${whole}${lang === "en" ? "." : ","}${String(cents).padStart(2, "0")}` : String(whole);
};

/** Mağazanın para birimleri (API'nin kabul ettikleri); ürün fiyatlarının hepsi seçilen birimdedir */
export const STORE_CURRENCIES = ["TRY", "USD", "EUR", "GBP"] as const;
export type StoreCurrencyCode = (typeof STORE_CURRENCIES)[number];

export const isStoreCurrency = (value: unknown): value is StoreCurrencyCode => typeof value === "string" && (STORE_CURRENCIES as readonly string[]).includes(value);

/** Kargo takip adresi: `http://` ya da `https://` ile başlayan, boşluksuz bir adres (en çok 500 karakter) */
export const isWebUrl = (value: string): boolean => {
  if (value.length > 500 || /\s/.test(value) || !/^https?:\/\/[^/]/i.test(value)) return false;
  try {
    return Boolean(new URL(value).host);
  } catch {
    return false;
  }
};

/** Sitedeki yol mu: `/` ile başlar, `//` ile başlamaz, boşluk ve denetim karakteri taşımaz, en çok 512 karakter */
export const isSitePath = (value: string): boolean =>
  value.length <= 512 && value.startsWith("/") && !value.startsWith("//") && ![...value].some((letter) => letter.charCodeAt(0) <= 32);

/* ─── Rolün mağaza izinleri ─── */

/** Mağazanın izin alanları ve düzeyleri (SDK `StoreArea`, `StoreLevel`; backend docs/API.md §24) */
export const STORE_AREAS = ["products", "orders", "customers", "discounts"] as const;
export type StoreAreaValue = (typeof STORE_AREAS)[number];
export const STORE_LEVELS = ["none", "read", "write"] as const;
export type StoreLevelValue = (typeof STORE_LEVELS)[number];

const LEVEL_RANK: Record<StoreLevelValue, number> = { none: 0, read: 1, write: 2 };

/** Bilinmeyen değer `none`dır (mağazadan önce kaydedilmiş rol) */
export const storeLevelOf = (value: unknown): StoreLevelValue => (typeof value === "string" && (STORE_LEVELS as readonly string[]).includes(value) ? (value as StoreLevelValue) : "none");

/** Rolün mağaza bölümü (SDK `StoreGrants` bununla aynı biçimdedir) */
export interface StoreGrantsValue {
  products: StoreLevelValue;
  orders: StoreLevelValue;
  customers: StoreLevelValue;
  discounts: StoreLevelValue;
  settings: boolean;
  refunds: boolean;
}

/**
 * Oturumun mağazada görebildikleri: panel neyi çizeceğine buna bakar, neye izin verildiğini API denetler. Sunucuda rolün
 * izinlerinden SDK'nın `canStore`, `canStoreSettings`, `canRefund`'ıyla kurulur (./storeAccess.ts).
 */
export interface StoreAccess extends StoreGrantsValue {
  /** Mağazada herhangi bir izni var: kenar çubuğunda "Mağaza", Ayarlar'da mağaza kategorisi görünür */
  any: boolean;
}

/** Hiçbir mağaza izni olmayan oturum */
export const NO_STORE: StoreAccess = { products: "none", orders: "none", customers: "none", discounts: "none", settings: false, refunds: false, any: false };

/** İzinlerden erişim: `any` kendiliğinden hesaplanır */
export const storeAccessOf = (grants: StoreGrantsValue): StoreAccess => ({
  products: grants.products,
  orders: grants.orders,
  customers: grants.customers,
  discounts: grants.discounts,
  settings: grants.settings,
  refunds: grants.refunds,
  any: STORE_AREAS.some((area) => grants[area] !== "none") || grants.settings || grants.refunds,
});

/** Erişimin bir alanda en az `level` düzeyinde olup olmadığı (`none` < `read` < `write`) */
export const storeAllows = (access: StoreGrantsValue, area: StoreAreaValue, level: Exclude<StoreLevelValue, "none"> = "read"): boolean => LEVEL_RANK[access[area]] >= LEVEL_RANK[level];

/** Rol formundaki mağaza girdilerinin adları: `store.products` (seçim), `store.settings` (kutu) */
export const storeGrantInput = (part: StoreAreaValue | "settings" | "refunds"): string => `store.${part}`;

/**
 * Rol formunun mağaza bölümü. Form bu bölümü taşımıyorsa (bölümsüz eski form) `null`: çağıran rolün kayıtlı bölümünü
 * olduğu gibi bırakır. `get` formun değerini verir (`FormData.get`).
 */
export const storeGrantsFromForm = (get: (name: string) => unknown): StoreGrantsValue | null => {
  if (get(storeGrantInput("products")) === null || get(storeGrantInput("products")) === undefined) return null;
  return {
    products: storeLevelOf(get(storeGrantInput("products"))),
    orders: storeLevelOf(get(storeGrantInput("orders"))),
    customers: storeLevelOf(get(storeGrantInput("customers"))),
    discounts: storeLevelOf(get(storeGrantInput("discounts"))),
    settings: get(storeGrantInput("settings")) === "on",
    refunds: get(storeGrantInput("refunds")) === "on",
  };
};

/* ─── Sayılar ve oranlar ─── */

/**
 * Tamsayı girdisi (stok, adet, ağırlık, sipariş numarası): "12" → 12, "-3" → -3 (`min` izin veriyorsa). Boşsa `null`;
 * tamsayı değilse ya da `min`–`max` dışındaysa `undefined` (çağıran hatayı söyler). Binlik ayırıcı kabul edilmez.
 */
export const integerFrom = (input: string, min = 0, max = 1_000_000_000): number | null | undefined => {
  const value = input.trim();
  if (value === "") return null;
  if (!/^-?\d{1,10}$/.test(value)) return undefined;
  const number = Number(value);
  return number >= min && number <= max ? number : undefined;
};

/**
 * Vergi oranının yüzde girdisi ("20", "18,5", "8.25") → baz puan (2000, 1850, 825). Boşsa `null`; 0–100 dışı ya da ikiden
 * çok ondalık `undefined`. İndirimin yüzdesi baz puan değildir (1–100 tamsayı); bunu kullanmaz
 */
export const bpsFromPercent = (input: string): number | null | undefined => {
  const value = input.trim().replace(/^%\s*|\s*%$/g, "");
  if (value === "") return null;
  const match = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(value);
  if (!match) return undefined;
  const bps = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return bps <= 10_000 ? bps : undefined;
};

/** Vergi oranının baz puanı → girdide ve metinde yüzde: 2000 → "20", 1850 → "18,5" (Türkçe) ya da "18.5", 825 → "8,25" */
export const percentFromBps = (bps: number, lang: UiLang = "tr"): string => {
  const whole = Math.trunc(bps / 100);
  const rest = Math.abs(bps % 100);
  if (!rest) return String(whole);
  return `${whole}${lang === "en" ? "." : ","}${String(rest).padStart(2, "0").replace(/0$/, "")}`;
};

/* ─── Etiketler ve işlem anahtarı ─── */

/** Bir üründe en çok bu kadar etiket (API: `tags` en çok 50) */
export const MAX_TAGS = 50;

/**
 * Virgülle ya da satırla ayrılmış etiketler → liste: boşluklar kırpılır ve teke iner, boş olan atlanır, büyük-küçük harf
 * farkıyla tekrar eden (Türkçe kuralla) bir kez kalır, ilk yazıldığı hâliyle; en çok `max` (verilmezse `MAX_TAGS`:
 * ürün etiketlerinin sınırı; ülke listesi gibi başka bir sınırı olan girdi kendi sınırını verir).
 */
export const tagsFrom = (input: string, max: number = MAX_TAGS): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of input.split(/[,\n]/)) {
    const tag = part.trim().replace(/\s+/g, " ");
    const key = tag.toLocaleLowerCase("tr");
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= max) break;
  }
  return out;
};

/**
 * İade ve ödenmiş siparişin iptali `Idempotency-Key` ister (8–128 karakter). Anahtar formla gelir (sayfa çizilirken
 * üretilmiş gizli girdi): aynı form iki kez gönderilirse API ikinci kez iade etmez. Bu biçimde değilse kullanılmaz.
 */
export const isIdempotencyKey = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(value);

/* ─── Tarih girdileri ─── */

type Clock = { year: number; month: number; day: number; hour: number; minute: number; second: number };

const clockFormats = new Map<string, Intl.DateTimeFormat>();

/** Bir anın `timeZone`'daki duvar saati */
const clockOf = (time: number, timeZone: string): Clock => {
  let format = clockFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    clockFormats.set(timeZone, format);
  }
  const parts: Record<string, number> = {};
  for (const part of format.formatToParts(new Date(time))) if (part.type !== "literal") parts[part.type] = Number(part.value);
  return { year: parts.year, month: parts.month, day: parts.day, hour: parts.hour === 24 ? 0 : parts.hour, minute: parts.minute, second: parts.second };
};

/** Saat diliminin o andaki farkı, milisaniye (İstanbul: +3 saat) */
const offsetAt = (time: number, timeZone: string): number => {
  const whole = Math.floor(time / 1000) * 1000;
  const clock = clockOf(whole, timeZone);
  return Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute, clock.second) - whole;
};

/** Duvar saati → an: o saat diliminde o saati gösteren an (yaz saati geçişinde ilk uyan) */
const instantOf = (clock: Omit<Clock, "second">, timeZone: string): number => {
  const guess = Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute);
  const first = guess - offsetAt(guess, timeZone);
  const second = guess - offsetAt(first, timeZone);
  return second;
};

const pad = (value: number, size = 2): string => String(value).padStart(size, "0");

const validTime = (value: unknown): number | null => {
  if (typeof value !== "string" || !value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
};

/** API'nin anı (ISO 8601) → `datetime-local` girdisinin değeri, arayüzün saat diliminde: "2026-12-24T09:30". Yoksa "" */
export const localInputFromIso = (iso: string | null | undefined, timeZone: string): string => {
  const time = validTime(iso);
  if (time === null) return "";
  const clock = clockOf(time, timeZone);
  return `${pad(clock.year, 4)}-${pad(clock.month)}-${pad(clock.day)}T${pad(clock.hour)}:${pad(clock.minute)}`;
};

/**
 * `datetime-local` girdisinin değeri (arayüzün saat diliminde) → API'nin anı (ISO 8601, UTC). Boşsa `null`; biçimi ya
 * da tarihi geçersizse `undefined`.
 */
export const isoFromLocalInput = (value: string, timeZone: string): string | null | undefined => {
  const text = value.trim();
  if (text === "") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?$/.exec(text);
  if (!match) return undefined;
  const [year, month, day, hour, minute] = match.slice(1, 6).map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day || hour > 23 || minute > 59) return undefined;
  return new Date(instantOf({ year, month, day, hour, minute }, timeZone)).toISOString();
};

/** Anın arayüzün saat dilimindeki günü (`date` girdisinin değeri): "2026-12-24". Yoksa "" */
export const localDayFromIso = (iso: string | null | undefined, timeZone: string): string => localInputFromIso(iso, timeZone).slice(0, 10);

/**
 * `date` girdisinin günü (arayüzün saat diliminde) → o günün başlangıcı (ISO 8601). `end`: günün bittiği an, yani ertesi
 * günün başı (API'nin `to`'su hariçtir). Boşsa `null`, geçersizse `undefined`.
 */
export const isoFromLocalDay = (value: string, timeZone: string, end = false): string | null | undefined => {
  const text = value.trim();
  if (text === "") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return undefined;
  const start = isoFromLocalInput(`${text}T00:00`, timeZone);
  if (!start || !end) return start;
  const next = new Date(Date.UTC(Number(text.slice(0, 4)), Number(text.slice(5, 7)) - 1, Number(text.slice(8, 10)) + 1));
  return isoFromLocalInput(`${pad(next.getUTCFullYear(), 4)}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}T00:00`, timeZone);
};
