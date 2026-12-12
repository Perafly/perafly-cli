/*
 * Mağazanın panelde bilinenlerinin testleri: koleksiyonların tanınması, tutar alanları, sipariş özetinin okunması ve
 * ana birimle kuruş arasındaki çeviri.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addressLines,
  hasStore,
  isMoneyField,
  isOrderStatus,
  isSitePath,
  isStoreCollection,
  isStoreCurrency,
  isStoreOrders,
  isWebUrl,
  majorFromMinor,
  minorFromMajor,
  orderCustomer,
  orderLines,
} from "./store";

const shape = (name: string, ...fields: string[]) => ({ name, fields: fields.map((field) => ({ name: field, type: /Minor$|^price$|^compareAtPrice$|^number$|^stock$/.test(field) ? "number" : "text" })) });

const PRODUCTS = shape("products", "title", "slug", "status", "price", "compareAtPrice", "stock");
const ORDERS = shape("orders", "number", "status", "email", "lines", "subtotalMinor", "totalMinor", "currency");
const DISCOUNTS = shape("discounts", "code", "kind", "value", "minSubtotalMinor");
const CUSTOMERS = shape("customers", "email", "name", "totalSpentMinor");

test("mağazanın koleksiyonları adından ve hazır ayarın alanlarından tanınır", () => {
  assert.equal(isStoreCollection(PRODUCTS), true);
  assert.equal(isStoreCollection(ORDERS), true);
  assert.equal(isStoreCollection(DISCOUNTS), true);
  assert.equal(isStoreCollection(CUSTOMERS), true);
  // Aynı adda başka biçimde koleksiyon (sitenin kendi siparişleri) mağazanın değildir
  assert.equal(isStoreCollection(shape("orders", "name", "status", "total")), false);
  assert.equal(isStoreCollection(shape("services", "title", "slug", "status", "price")), false);
  assert.equal(isStoreCollection(shape("constructor", "slug")), false);
  assert.equal(isStoreOrders(ORDERS), true);
  assert.equal(isStoreOrders(PRODUCTS), false);
  assert.equal(hasStore([shape("posts", "title"), CUSTOMERS]), true);
  assert.equal(hasStore([shape("posts", "title"), shape("orders", "total")]), false);
  assert.equal(hasStore([]), false);
});

test("tutar alanları: yalnız mağaza koleksiyonunda fiyat ve kuruş alanları", () => {
  const field = (collection: typeof PRODUCTS, name: string) => collection.fields.find((entry) => entry.name === name) ?? { name, type: "number" };
  assert.equal(isMoneyField(PRODUCTS, field(PRODUCTS, "price")), true);
  assert.equal(isMoneyField(PRODUCTS, field(PRODUCTS, "compareAtPrice")), true);
  assert.equal(isMoneyField(PRODUCTS, field(PRODUCTS, "stock")), false);
  assert.equal(isMoneyField(ORDERS, field(ORDERS, "totalMinor")), true);
  assert.equal(isMoneyField(ORDERS, field(ORDERS, "number")), false);
  assert.equal(isMoneyField(DISCOUNTS, field(DISCOUNTS, "minSubtotalMinor")), true);
  assert.equal(isMoneyField(DISCOUNTS, field(DISCOUNTS, "value")), false);
  // Mağazanın olmayan koleksiyonda "price" sayı olarak kalır
  const services = shape("services", "title", "price");
  assert.equal(isMoneyField(services, field(services, "price")), false);
  // Metin alanı tutar değildir
  assert.equal(isMoneyField(ORDERS, { name: "noteMinor", type: "text" }), false);
});

test("sipariş özeti: satırlar, müşteri ve adres; bozuk parça atlanır", () => {
  assert.deepEqual(
    orderLines([
      { product: "rec_1", title: "Çanta", sku: "CN-1", priceMinor: 12990, quantity: 2 },
      { product: "rec_2", priceMinor: 500, quantity: 1 },
      "bozuk",
      { title: "Yarım", priceMinor: 1.5, quantity: "2" },
    ]),
    [
      { title: "Çanta", sku: "CN-1", quantity: 2, priceMinor: 12990, totalMinor: 25980 },
      { title: "rec_2", sku: "", quantity: 1, priceMinor: 500, totalMinor: 500 },
      { title: "Yarım", sku: "", quantity: 0, priceMinor: 0, totalMinor: 0 },
    ]
  );
  assert.deepEqual(orderLines(null), []);
  assert.deepEqual(orderCustomer({ name: " Ada Yılmaz ", phone: "+905551112233" }, "ada@ornek.com"), { name: "Ada Yılmaz", email: "ada@ornek.com", phone: "+905551112233" });
  assert.deepEqual(orderCustomer(null, undefined), { name: "", email: "", phone: "" });
  assert.deepEqual(addressLines({ line1: "Atatürk Cd. 1", line2: null, city: "İzmir", district: "Konak", postalCode: "35000", country: "TR" }), ["Atatürk Cd. 1", "Konak, İzmir 35000", "TR"]);
  assert.deepEqual(addressLines({ line1: "Main St 1", city: "London" }), ["Main St 1", "London"]);
  assert.deepEqual(addressLines("adres"), []);
});

test("sipariş durumu: API'nin değerleri", () => {
  assert.equal(isOrderStatus("paid"), true);
  assert.equal(isOrderStatus("pending_payment"), true);
  assert.equal(isOrderStatus("shipped"), false);
  assert.equal(isOrderStatus(undefined), false);
});

test("ana birim ve kuruş: virgüllü ya da noktalı ondalık, en çok iki basamak; binlik ayırıcı yok", () => {
  assert.equal(minorFromMajor("49,90"), 4990);
  assert.equal(minorFromMajor("49.9"), 4990);
  assert.equal(minorFromMajor(" 1000 "), 100000);
  assert.equal(minorFromMajor("0"), 0);
  assert.equal(minorFromMajor(""), null);
  assert.equal(minorFromMajor("  "), null);
  assert.equal(minorFromMajor("-5"), undefined);
  assert.equal(minorFromMajor("1.000,00"), undefined);
  assert.equal(minorFromMajor("4,999"), undefined);
  assert.equal(minorFromMajor("on"), undefined);
  assert.equal(majorFromMinor(4990), "49,90");
  assert.equal(majorFromMinor(4990, "en"), "49.90");
  assert.equal(majorFromMinor(4905, "tr"), "49,05");
  assert.equal(majorFromMinor(100000), "1000");
  assert.equal(majorFromMinor(0, "en"), "0");
  // Gidip gelen değer aynı kalır
  for (const minor of [0, 1, 99, 4990, 100000, 123456]) assert.equal(minorFromMajor(majorFromMinor(minor)), minor);
});

test("sitedeki yol: / ile başlar, boşluk ve denetim karakteri taşımaz", () => {
  assert.equal(isSitePath("/siparis"), true);
  assert.equal(isSitePath("/sepet?adim=2"), true);
  assert.equal(isSitePath("siparis"), false);
  assert.equal(isSitePath("//evil.example"), false);
  assert.equal(isSitePath("/a b"), false);
  assert.equal(isSitePath(`/${"a".repeat(512)}`), false);
});

test("para birimi: yalnız API'nin kabul ettikleri", () => {
  assert.equal(isStoreCurrency("TRY"), true);
  assert.equal(isStoreCurrency("GBP"), true);
  assert.equal(isStoreCurrency("try"), false);
  assert.equal(isStoreCurrency("JPY"), false);
  assert.equal(isStoreCurrency(undefined), false);
});

test("kargo takip adresi: http(s) ile başlayan, boşluksuz adres", () => {
  assert.equal(isWebUrl("https://kargo.example.com/takip?no=123"), true);
  assert.equal(isWebUrl("http://example.com"), true);
  assert.equal(isWebUrl("example.com/takip"), false);
  assert.equal(isWebUrl("javascript:alert(1)"), false);
  assert.equal(isWebUrl("https:///yol"), false);
  assert.equal(isWebUrl("https://ex ample.com"), false);
  assert.equal(isWebUrl("https://example.com/a b"), false);
  assert.equal(isWebUrl(`https://example.com/${"a".repeat(500)}`), false);
});
