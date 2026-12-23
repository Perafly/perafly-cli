/*
 * Mağazanın panelde bilinenlerinin testleri: koleksiyonların tanınması, tutar alanları, sipariş özetinin okunması ve
 * ana birimle kuruş arasındaki çeviri.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  NO_STORE,
  addressLines,
  bpsFromPercent,
  hasStore,
  integerFrom,
  isIdempotencyKey,
  isoFromLocalDay,
  isoFromLocalInput,
  legacyStoreCollections,
  localDayFromIso,
  localInputFromIso,
  percentFromBps,
  storeAccessOf,
  storeAllows,
  storeGrantInput,
  storeGrantsFromForm,
  storeLevelOf,
  tagsFrom,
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

test("eski mağazanın koleksiyonları: adları (mağaza kurulunca İçerik'te gizlenir)", () => {
  assert.deepEqual(legacyStoreCollections([PRODUCTS, shape("posts", "title"), ORDERS, shape("orders2", "number")]), ["products", "orders"]);
  assert.deepEqual(legacyStoreCollections([]), []);
});

test("mağaza izinleri: düzeyler, erişim ve rol formu", () => {
  assert.equal(storeLevelOf("write"), "write");
  assert.equal(storeLevelOf("admin"), "none");
  assert.equal(storeLevelOf(undefined), "none");
  const access = storeAccessOf({ products: "write", orders: "read", customers: "none", discounts: "none", settings: false, refunds: false });
  assert.equal(access.any, true);
  assert.equal(storeAllows(access, "products", "write"), true);
  assert.equal(storeAllows(access, "orders"), true);
  assert.equal(storeAllows(access, "orders", "write"), false);
  assert.equal(storeAllows(access, "customers"), false);
  assert.equal(NO_STORE.any, false);
  assert.equal(storeAllows(NO_STORE, "products"), false);

  const form = new Map<string, string>([
    [storeGrantInput("products"), "write"],
    [storeGrantInput("orders"), "read"],
    [storeGrantInput("customers"), "bogus"],
    [storeGrantInput("discounts"), "none"],
    [storeGrantInput("settings"), "on"],
  ]);
  assert.deepEqual(storeGrantsFromForm((name) => form.get(name) ?? null), { products: "write", orders: "read", customers: "none", discounts: "none", settings: true, refunds: false });
  // Bölümü taşımayan form: rolün kayıtlı bölümü korunur
  assert.equal(storeGrantsFromForm(() => null), null);
  assert.equal(storeGrantInput("refunds"), "store.refunds");
});

test("tamsayı girdisi: sınır içinde, binlik ayırıcısız", () => {
  assert.equal(integerFrom("12"), 12);
  assert.equal(integerFrom(" 0 "), 0);
  assert.equal(integerFrom(""), null);
  assert.equal(integerFrom("-3"), undefined);
  assert.equal(integerFrom("-3", -100), -3);
  assert.equal(integerFrom("1.5"), undefined);
  assert.equal(integerFrom("1.000"), undefined);
  assert.equal(integerFrom("101", 0, 100), undefined);
  assert.equal(integerFrom("abc"), undefined);
});

test("oranlar: yüzde ve baz puan, en çok iki ondalık", () => {
  assert.equal(bpsFromPercent("20"), 2000);
  assert.equal(bpsFromPercent("18,5"), 1850);
  assert.equal(bpsFromPercent("8.25"), 825);
  assert.equal(bpsFromPercent("%20"), 2000);
  assert.equal(bpsFromPercent("100"), 10000);
  assert.equal(bpsFromPercent("100,01"), undefined);
  assert.equal(bpsFromPercent("1,234"), undefined);
  assert.equal(bpsFromPercent("-1"), undefined);
  assert.equal(bpsFromPercent(""), null);
  assert.equal(percentFromBps(2000), "20");
  assert.equal(percentFromBps(1850), "18,5");
  assert.equal(percentFromBps(825, "en"), "8.25");
  assert.equal(percentFromBps(5), "0,05");
  for (const bps of [0, 1, 10, 99, 100, 825, 1850, 2000, 10000]) assert.equal(bpsFromPercent(percentFromBps(bps)), bps);
});

test("etiketler: virgül ya da satırla, kırpılmış, tekrarsız", () => {
  assert.deepEqual(tagsFrom("yaz, Yaz ,  indirim  günü,,\nkış"), ["yaz", "indirim günü", "kış"]);
  assert.deepEqual(tagsFrom("İstanbul, istanbul"), ["İstanbul"]);
  assert.deepEqual(tagsFrom(""), []);
  assert.equal(tagsFrom(Array.from({ length: 80 }, (_, index) => `t${index}`).join(",")).length, 50);
  // Kendi sınırı olan girdi (gönderim seçeneğinin ülkeleri) sınırını verir: ürün etiketinin 50'si ona uygulanmaz
  assert.equal(tagsFrom(Array.from({ length: 300 }, (_, index) => `t${index}`).join(","), 250).length, 250);
  assert.deepEqual(tagsFrom("a,b,c", 2), ["a", "b"]);
});

test("işlem anahtarı: 8–128 harf, rakam, - ya da _", () => {
  assert.equal(isIdempotencyKey("rfn-2026-12-22-abcdef"), true);
  assert.equal(isIdempotencyKey("short"), false);
  assert.equal(isIdempotencyKey("has space here"), false);
  assert.equal(isIdempotencyKey("a".repeat(129)), false);
  assert.equal(isIdempotencyKey(undefined), false);
});

test("tarih girdileri: arayüzün saat diliminde, API'ye UTC", () => {
  assert.equal(localInputFromIso("2026-12-24T06:30:00.000Z", "Europe/Istanbul"), "2026-12-24T09:30");
  assert.equal(localInputFromIso("2026-12-24T06:30:00.000Z", "UTC"), "2026-12-24T06:30");
  assert.equal(localInputFromIso(null, "UTC"), "");
  assert.equal(localInputFromIso("dün", "UTC"), "");
  assert.equal(isoFromLocalInput("2026-12-24T09:30", "Europe/Istanbul"), "2026-12-24T06:30:00.000Z");
  assert.equal(isoFromLocalInput("2026-12-24T09:30", "UTC"), "2026-12-24T09:30:00.000Z");
  // Yaz saati olan dilimde iki mevsim
  assert.equal(isoFromLocalInput("2026-07-01T12:00", "Europe/London"), "2026-07-01T11:00:00.000Z");
  assert.equal(isoFromLocalInput("2026-01-15T12:00", "Europe/London"), "2026-01-15T12:00:00.000Z");
  assert.equal(isoFromLocalInput("", "UTC"), null);
  assert.equal(isoFromLocalInput("2026-02-30T10:00", "UTC"), undefined);
  assert.equal(isoFromLocalInput("2026-12-24 09:30", "UTC"), undefined);
  assert.equal(isoFromLocalInput("2026-12-24T24:00", "UTC"), undefined);
  for (const iso of ["2026-03-29T00:30:00.000Z", "2026-10-25T01:30:00.000Z", "2026-12-31T21:00:00.000Z"]) {
    assert.equal(isoFromLocalInput(localInputFromIso(iso, "Europe/Istanbul"), "Europe/Istanbul"), iso);
  }
  assert.equal(localDayFromIso("2026-12-31T21:30:00.000Z", "Europe/Istanbul"), "2027-01-01");
  assert.equal(isoFromLocalDay("2027-01-01", "Europe/Istanbul"), "2026-12-31T21:00:00.000Z");
  assert.equal(isoFromLocalDay("2026-12-31", "Europe/Istanbul", true), "2026-12-31T21:00:00.000Z");
  assert.equal(isoFromLocalDay("", "UTC"), null);
  assert.equal(isoFromLocalDay("31.12.2026", "UTC"), undefined);
});
