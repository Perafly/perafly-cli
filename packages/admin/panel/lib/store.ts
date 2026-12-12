/*
 * Mağazanın panelde bilinenleri (backend docs/API.md §24): hazır ayarın koleksiyonları, tutar alanları, siparişin
 * düzenlenmeyen alanları ve sipariş özetinin okunması.
 *
 * Mağaza bir sitenin kendi koleksiyonlarıdır (`products`, `orders`, `discounts`, `customers`): panel onları adından ve
 * hazır ayarın onlara koyduğu alanlardan tanır. Aynı adda ama başka biçimde bir koleksiyon (sitenin kendi "orders"ı)
 * mağazanın sayılmaz: tutarları sayı olarak kalır, siparişin özeti çizilmez. Mağaza ayarları ucu kurulmamış projede de
 * varsayılanlarla cevap verir: mağazanın kurulup kurulmadığı bu yüzden şemadan okunur.
 *
 * Tutarlar API'de kuruş (en küçük birim) cinsinden tamsayıdır. Para olarak yazımı ekranındır (`formatMoney`, arayüzün
 * yerel ayarı); burada yalnız ana birimle kuruş arasındaki çeviri vardır.
 *
 * İçinde React, Next.js ve Perafly istemcisi yoktur; testleri ./store.test.ts'tedir.
 */
import type { UiLang } from "../../core/lang";

/** Şemanın burada bilinen kadarı (Perafly istemcisinin `Collection`'ı buna uyar) */
export interface StoreCollectionShape {
  name: string;
  fields: readonly { name: string; type: string }[];
}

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

/** Projede mağaza kurulmuş mu: oturumun okuyabildiği koleksiyonlardan biri mağazanın */
export const hasStore = (collections: readonly StoreCollectionShape[]): boolean => collections.some(isStoreCollection);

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
