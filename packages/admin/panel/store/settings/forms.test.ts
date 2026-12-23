/*
 * Mağaza ayarları formlarının testleri: formun yazıları → API'nin ayar grupları, liste düzenleme ve ülke kodları.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { COUNTRY_CODES, countryFrom, countryList, countryName, countryOptions } from "./countries";
import {
    fieldNameFrom,
    isPathTemplate,
    isPolicyLink,
    optionsFrom,
    parseCart,
    parseCheckout,
    parseExtraField,
    parseGeneral,
    parseLowStock,
    parsePickup,
    parseProductField,
    parseShippingOption,
    parseTaxes,
    removeAt,
    shippingTierRows,
    upsert,
    type FormReader,
} from "./forms";

const form = (entries: Record<string, string>): FormReader => ({ get: (name: string) => (name in entries ? entries[name] : null) });

const GENERAL = {
    currency: "TRY",
    "business.name": " Atölye ",
    "business.email": "Merhaba@Ornek.com",
    "business.phone": "",
    "business.address": "",
    "business.taxId": "",
    orderEmail: "",
    nextOrderNumber: "1001",
    "paths.product": "/urun/{slug}",
    "paths.category": "/kategori/{slug}",
    successPath: "/siparis",
    cancelPath: "/sepet",
};

test("ülke kodları: atanmış 249 kod, Türkçe harf büyütülmez", () => {
    assert.equal(COUNTRY_CODES.length, 249);
    assert.equal(new Set(COUNTRY_CODES).size, 249);
    assert.equal(countryFrom(" tr "), "TR");
    assert.equal(countryFrom("ır"), null);
    assert.equal(countryFrom("XX"), null);
    assert.equal(countryName("DE", "en"), "Germany");
    assert.equal(countryOptions("en").length, 249);
    assert.equal(countryList([], "en"), null);
    assert.equal(countryList(["DE", "FR", "NL", "BE"], "en"), "Germany, France, Netherlands and 1 more");
});

test("işletme bilgileri: boş alan null, e-posta küçük harf, sipariş numarası yalnız değişince", () => {
    const parsed = parseGeneral(form(GENERAL), { nextOrderNumber: 1001 });
    assert.ok(parsed.ok);
    assert.deepEqual(parsed.value.business, { name: "Atölye", email: "merhaba@ornek.com", phone: null, address: null, taxId: null });
    assert.equal(parsed.value.orderEmail, null);
    assert.equal("nextOrderNumber" in parsed.value, false);
    const raised = parseGeneral(form({ ...GENERAL, nextOrderNumber: "2000" }), { nextOrderNumber: 1001 });
    assert.ok(raised.ok && raised.value.nextOrderNumber === 2000);
    assert.deepEqual(parseGeneral(form({ ...GENERAL, nextOrderNumber: "900" }), { nextOrderNumber: 1001 }), { ok: false, field: "nextOrderNumber", problem: "orderNumber" });
    assert.deepEqual(parseGeneral(form({ ...GENERAL, currency: "JPY" }), { nextOrderNumber: 1 }), { ok: false, field: "currency", problem: "currency" });
    assert.deepEqual(parseGeneral(form({ ...GENERAL, "paths.product": "/urun" }), { nextOrderNumber: 1 }), { ok: false, field: "paths.product", problem: "pathTemplate" });
    assert.deepEqual(parseGeneral(form({ ...GENERAL, successPath: "https://x.com" }), { nextOrderNumber: 1 }), { ok: false, field: "successPath", problem: "path" });
    assert.deepEqual(parseGeneral(form({ ...GENERAL, orderEmail: "yok" }), { nextOrderNumber: 1 }), { ok: false, field: "orderEmail", problem: "email" });
});

test("yol kalıbı ve politika bağlantısı", () => {
    assert.equal(isPathTemplate("/urun/{slug}"), true);
    assert.equal(isPathTemplate("/{slug}/{slug}"), false);
    assert.equal(isPathTemplate("//urun/{slug}"), false);
    assert.equal(isPolicyLink("/iade"), true);
    assert.equal(isPolicyLink("https://ornek.com/sartlar"), true);
    assert.equal(isPolicyLink("http://ornek.com/sartlar"), false);
    assert.equal(isPolicyLink("/a#b"), false);
});

test("ödeme adımı: en düşük tutar anahtarla, ülke ve politikalar, ek alanlar korunur", () => {
    const extra = [{ name: "not", label: "Not", type: "text" as const, required: false, options: [] }];
    const base = { defaultCountry: "tr", "policies.returns": "/iade", "policies.terms": "", "policies.privacy": "https://ornek.com/gizlilik", "newsletter.enabled": "on", "newsletter.label": "" };
    const off = parseCheckout(form({ ...base, minSubtotal: "100" }), extra);
    assert.ok(off.ok);
    assert.equal(off.value.minSubtotalMinor, null);
    assert.equal(off.value.defaultCountry, "TR");
    assert.deepEqual(off.value.policies, { returns: "/iade", terms: null, privacy: "https://ornek.com/gizlilik" });
    assert.deepEqual(off.value.newsletter, { enabled: true, label: null, checked: false });
    assert.deepEqual(off.value.extraFields, extra);
    const on = parseCheckout(form({ ...base, minEnabled: "on", minSubtotal: "149,90" }), []);
    assert.ok(on.ok && on.value.minSubtotalMinor === 14990);
    assert.deepEqual(parseCheckout(form({ ...base, minEnabled: "on", minSubtotal: "" }), []), { ok: false, field: "minSubtotal", problem: "required" });
    assert.deepEqual(parseCheckout(form({ ...base, "policies.terms": "sartlar" }), []), { ok: false, field: "policies.terms", problem: "link" });
});

test("ek alan: ad etiketten, seçim listesi seçenek ister, var olanın adı değişmez", () => {
    assert.equal(fieldNameFrom("Hediye notu"), "hediyeNotu");
    assert.equal(fieldNameFrom("Şirket Ünvanı"), "sirketUnvani");
    assert.equal(fieldNameFrom("123"), "field");
    assert.deepEqual(optionsFrom(" A \n\nB\nA\r\nC "), ["A", "B", "C"]);
    const created = parseExtraField(form({ label: "Hediye notu", type: "textarea", required: "on" }), null);
    assert.deepEqual(created, { ok: true, value: { name: "hediyeNotu", label: "Hediye notu", type: "textarea", required: true, options: [] } });
    const kept = parseExtraField(form({ name: "baska", label: "Beden", type: "select", options: "S\nM" }), "beden");
    assert.ok(kept.ok && kept.value.name === "beden" && kept.value.options.length === 2);
    assert.deepEqual(parseExtraField(form({ label: "Beden", type: "select", options: "" }), null), { ok: false, field: "options", problem: "options" });
    assert.deepEqual(parseExtraField(form({ label: "X", name: "Kötü ad", type: "text" }), null), { ok: false, field: "name", problem: "fieldName" });
});

test("liste düzenleme: değiştir, ekle, ad çakışması ve silinmiş öge", () => {
    const list = [{ name: "a" }, { name: "b" }];
    const key = (item: { name: string }) => item.name;
    assert.deepEqual(upsert(list, key, null, { name: "c" }), { ok: true, value: { list: [{ name: "a" }, { name: "b" }, { name: "c" }], index: 2 } });
    assert.deepEqual(upsert(list, key, "b", { name: "b" }), { ok: true, value: { list, index: 1 } });
    assert.deepEqual(upsert(list, key, null, { name: "a" }), { ok: false, field: "name", problem: "nameTaken" });
    assert.deepEqual(upsert(list, key, "z", { name: "z" }), { ok: false, field: "name", problem: "missing" });
    assert.deepEqual(removeAt(list, key, "a"), { ok: true, value: [{ name: "b" }] });
    assert.equal(removeAt(list, key, "z").ok, false);
});

test("gönderim seçeneği: türe göre alanlar, ağırlık dilimleri, ülkeler", () => {
    const flat = parseShippingOption(form({ id: "shp_1", name: "Kargo", kind: "flat", flat: "49,90", perItem: "", freeAbove: "500", countries: "tr, de", enabled: "on" }));
    assert.deepEqual(flat, { ok: true, value: { id: "shp_1", name: "Kargo", kind: "flat", flatMinor: 4990, perItemMinor: 0, weightTiers: [], freeAboveMinor: 50000, countries: ["TR", "DE"], enabled: true } });
    const weight = parseShippingOption(
        form({ name: "Ağır", kind: "weight", tiers: "4", "tierUpTo.0": "1000", "tierPrice.0": "30", "tierUpTo.1": "", "tierPrice.1": "90", "tierUpTo.2": "", "tierPrice.2": "", freeAbove: "", countries: "" })
    );
    assert.ok(weight.ok);
    assert.deepEqual(weight.value.weightTiers, [
        { upToGrams: 1000, priceMinor: 3000 },
        { upToGrams: null, priceMinor: 9000 },
    ]);
    assert.equal(weight.value.enabled, false);
    assert.equal("id" in weight.value, false);
    assert.deepEqual(parseShippingOption(form({ name: "Ağır", kind: "weight", tiers: "2" })), { ok: false, field: "tierPrice.0", problem: "tiers" });
    assert.deepEqual(parseShippingOption(form({ name: "Ağır", kind: "weight", tiers: "2", "tierPrice.0": "1", "tierPrice.1": "2" })), { ok: false, field: "tierUpTo.1", problem: "tiers" });
    const free = parseShippingOption(form({ name: "Ücretsiz", kind: "free", flat: "abc", freeAbove: "x", countries: "", enabled: "on" }));
    assert.ok(free.ok && free.value.freeAboveMinor === null && free.value.flatMinor === 0);
    assert.deepEqual(parseShippingOption(form({ name: "X", kind: "flat", flat: "1", countries: "Türkiye" })), { ok: false, field: "countries", problem: "country" });
    assert.deepEqual(parseShippingOption(form({ name: "", kind: "flat" })), { ok: false, field: "name", problem: "required" });
});

test("teslim alma: açıkken ad gerekir", () => {
    assert.deepEqual(parsePickup(form({ "pickup.enabled": "on", "pickup.name": "" })), { ok: false, field: "pickup.name", problem: "required" });
    assert.deepEqual(parsePickup(form({ "pickup.name": "Mağaza", "pickup.instructions": "" })), { ok: true, value: { enabled: false, name: "Mağaza", instructions: null } });
});

test("vergiler: yüzde → baz puan, boş satır atlanır, satırın yeri tutulur", () => {
    const parsed = parseTaxes(
        form({ included: "added", defaultRate: "20", rates: "3", "rateCountry.0": "", "ratePercent.0": "", "rateCountry.1": "de", "ratePercent.1": "19", "rateName.1": "MwSt", "rateCountry.2": "FR", "ratePercent.2": "5,5", shippingTaxed: "on" })
    );
    assert.deepEqual(parsed, {
        ok: true,
        value: {
            included: false,
            defaultRateBps: 2000,
            rates: [
                { country: "DE", rateBps: 1900, name: "MwSt" },
                { country: "FR", rateBps: 550, name: null },
            ],
            shippingTaxed: true,
            rows: [1, 2],
        },
    });
    assert.deepEqual(parseTaxes(form({ included: "included", defaultRate: "", rates: "1", "rateCountry.0": "", "ratePercent.0": "8" })), { ok: false, field: "rateCountry.0", problem: "country" });
    assert.deepEqual(parseTaxes(form({ included: "included", defaultRate: "101" })), { ok: false, field: "defaultRate", problem: "percent" });
    assert.deepEqual(
        parseTaxes(form({ included: "included", defaultRate: "", rates: "2", "rateCountry.0": "DE", "ratePercent.0": "1", "rateCountry.1": "de", "ratePercent.1": "2" })),
        { ok: false, field: "rateCountry.1", problem: "nameTaken" }
    );
});

test("sepet ve azalan stok", () => {
    assert.deepEqual(parseCart(form({ confirmation: "button", continuePath: "", reserveMinutes: "30", skipCart: "on" })), { ok: true, value: { skipCart: true, confirmation: "button", continuePath: "/", reserveMinutes: 30 } });
    assert.deepEqual(parseCart(form({ confirmation: "mini", reserveMinutes: "5" })), { ok: false, field: "reserveMinutes", problem: "reserve" });
    assert.deepEqual(parseLowStock(form({ enabled: "on", threshold: "3", email: "" })), { ok: true, value: { enabled: true, threshold: 3, email: null } });
    assert.deepEqual(parseLowStock(form({ threshold: "0" })), { ok: false, field: "threshold", problem: "threshold" });
});

test("ürün alanı: yenisi tür ister; var olanın adı, türü ve öteki ayarları korunur", () => {
    const created = parseProductField(form({ label: "Malzeme", type: "select", options: "Pamuk\nKeten", public: "on" }), null);
    assert.deepEqual(created, { ok: true, value: { name: "malzeme", type: "select", label: "Malzeme", required: false, options: ["Pamuk", "Keten"] } });
    const existing = { name: "olcu", type: "list", label: "Ölçü", required: false, item: { type: "text" }, maxItems: 5 };
    const edited = parseProductField(form({ label: "Ölçüler", type: "text", help: "cm", required: "on" }), existing);
    assert.deepEqual(edited, { ok: true, value: { name: "olcu", type: "list", label: "Ölçüler", required: true, item: { type: "text" }, maxItems: 5, help: "cm", public: false } });
    assert.deepEqual(parseProductField(form({ label: "X", type: "relation" }), null), { ok: false, field: "type", problem: "type" });
});

test("politika bağlantısı: https adresi 2048 karaktere kadar", () => {
    const long = `https://ornek.com/${"a".repeat(1500)}`;
    assert.equal(isPolicyLink(long), true);
    assert.equal(isPolicyLink(`https://ornek.com/${"a".repeat(2048)}`), false);
    assert.equal(isPolicyLink("https://ornek.com/a b"), false);
    assert.equal(isPolicyLink("https:///yol"), false);
});

test("tutarlar en çok MONEY_MAX (1 000 000 000 küçük birim)", () => {
    assert.deepEqual(parseShippingOption(form({ name: "X", kind: "flat", flat: "10000000,01", countries: "" })), { ok: false, field: "flat", problem: "moneyMax" });
    assert.ok(parseShippingOption(form({ name: "X", kind: "flat", flat: "10000000", countries: "" })).ok);
    assert.deepEqual(
        parseShippingOption(form({ name: "X", kind: "weight", tiers: "2", "tierUpTo.0": "", "tierPrice.0": "", "tierUpTo.1": "500", "tierPrice.1": "999999999", countries: "" })),
        { ok: false, field: "tierPrice.1", problem: "moneyMax" }
    );
    assert.deepEqual(parseShippingOption(form({ name: "X", kind: "flat", flat: "1", freeAbove: "20000000", countries: "" })), { ok: false, field: "freeAbove", problem: "moneyMax" });
    assert.deepEqual(parseCheckout(form({ minEnabled: "on", minSubtotal: "20000000", defaultCountry: "TR" }), []), { ok: false, field: "minSubtotal", problem: "moneyMax" });
});

test("gönderim seçeneği: ülkeler 50 etiket sınırına takılmaz", () => {
    const codes = COUNTRY_CODES.slice(0, 120);
    const parsed = parseShippingOption(form({ name: "Dünya", kind: "free", countries: codes.join(", ") }));
    assert.ok(parsed.ok);
    assert.equal(parsed.value.countries?.length, 120);
    const twice = parseShippingOption(form({ name: "Dünya", kind: "free", countries: "tr, TR, de" }));
    assert.ok(twice.ok);
    assert.deepEqual(twice.value.countries, ["TR", "DE"]);
});

test("ağırlık dilimlerinin formdaki satırları: boş satırlar atlanır", () => {
    assert.deepEqual(shippingTierRows(form({ kind: "weight", tiers: "4", "tierUpTo.0": "", "tierPrice.0": "", "tierUpTo.1": "100", "tierPrice.1": "5", "tierPrice.3": "9" })), [1, 3]);
    assert.deepEqual(shippingTierRows(form({ kind: "flat", tiers: "4", "tierPrice.1": "5" })), []);
});
