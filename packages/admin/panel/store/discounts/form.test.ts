/*
 * İndirim formunun okunması: kod ya da kendiliğinden, tür ve değer (yüzde tamsayı, tutar kuruş), kapsam, koşullar ve
 * saat dilimli tarihler; API'nin alan yolunun forma çevrilmesi.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { DISCOUNT_FIELDS as F, discountCodeFrom, discountFieldOf, discountFromForm, idsWithPrefix, type FormReader } from "./form";

const TZ = "Europe/Istanbul";
const PRD = "prd_abc123";
const PRD2 = "prd_def456";
const CAT = "cat_xyz789";

const reader = (values: Record<string, string | string[]>): FormReader => ({
    get: (name) => {
        const value = values[name];
        return (Array.isArray(value) ? (value[0] ?? "") : (value ?? "")).trim();
    },
    all: (name) => {
        const value = values[name];
        return Array.isArray(value) ? value : value === undefined ? [] : [value];
    },
});

const base = { [F.name]: "Yaz indirimi", [F.how]: "code", [F.code]: "YAZ20", [F.kind]: "percent", [F.percent]: "20", [F.scope]: "order", [F.enabled]: "on" };

test("kodlu yüzde indirimi: değer tamsayı yüzdedir", () => {
    const parsed = discountFromForm(reader(base), TZ);
    assert.ok(parsed.ok);
    assert.deepEqual(parsed.body, {
        name: "Yaz indirimi",
        code: "YAZ20",
        automatic: false,
        kind: "percent",
        value: 20,
        scope: { type: "order", productIds: [], categoryIds: [] },
        minSubtotalMinor: null,
        usageLimit: null,
        oncePerCustomer: false,
        startsAt: null,
        endsAt: null,
        enabled: true,
    });
});

test("ad ve kod zorunludur; kodda boşluk olmaz", () => {
    assert.deepEqual(discountFromForm(reader({ ...base, [F.name]: "  " }), TZ), { ok: false, field: F.name, problem: "name" });
    assert.deepEqual(discountFromForm(reader({ ...base, [F.code]: "" }), TZ), { ok: false, field: F.code, problem: "code" });
    assert.deepEqual(discountFromForm(reader({ ...base, [F.code]: "YAZ 20" }), TZ), { ok: false, field: F.code, problem: "code" });
    assert.equal(discountCodeFrom("  YAZ20 "), "YAZ20");
    assert.equal(discountCodeFrom("x".repeat(65)), null);
});

test("kendiliğinden indirimin kodu yoktur", () => {
    const parsed = discountFromForm(reader({ ...base, [F.how]: "automatic", [F.code]: "unused" }), TZ);
    assert.ok(parsed.ok);
    assert.equal(parsed.body.automatic, true);
    assert.equal(parsed.body.code, null);
});

test("yüzde 1–100 tamsayıdır", () => {
    for (const bad of ["0", "101", "7,5", "", "abc"]) {
        assert.deepEqual(discountFromForm(reader({ ...base, [F.percent]: bad }), TZ), { ok: false, field: F.percent, problem: "percent" }, bad);
    }
    const parsed = discountFromForm(reader({ ...base, [F.percent]: "%15" }), TZ);
    assert.ok(parsed.ok);
    assert.equal(parsed.body.value, 15);
});

test("tutar kuruşa çevrilir, en az bir kuruştur", () => {
    const parsed = discountFromForm(reader({ ...base, [F.kind]: "amount", [F.amount]: "49,90", [F.percent]: "" }), TZ);
    assert.ok(parsed.ok);
    assert.equal(parsed.body.value, 4990);
    assert.deepEqual(discountFromForm(reader({ ...base, [F.kind]: "amount", [F.amount]: "0" }), TZ), { ok: false, field: F.amount, problem: "amount" });
    assert.deepEqual(discountFromForm(reader({ ...base, [F.kind]: "amount", [F.amount]: "1.000,50" }), TZ), { ok: false, field: F.amount, problem: "amount" });
});

test("ücretsiz gönderimin değeri sıfırdır", () => {
    const parsed = discountFromForm(reader({ ...base, [F.kind]: "free_shipping", [F.percent]: "", [F.amount]: "abc" }), TZ);
    assert.ok(parsed.ok);
    assert.equal(parsed.body.value, 0);
});

test("kapsam: seçilen ürünler ve kategoriler; boş seçim hatadır", () => {
    const products = discountFromForm(reader({ ...base, [F.scope]: "products", [F.productIds]: [PRD, PRD, "bad", PRD2], [F.categoryIds]: [CAT] }), TZ);
    assert.ok(products.ok);
    assert.deepEqual(products.body.scope, { type: "products", productIds: [PRD, PRD2], categoryIds: [] });
    assert.deepEqual(discountFromForm(reader({ ...base, [F.scope]: "products" }), TZ), { ok: false, field: F.productIds, problem: "products" });
    assert.deepEqual(discountFromForm(reader({ ...base, [F.scope]: "categories", [F.productIds]: [PRD] }), TZ), { ok: false, field: F.categoryIds, problem: "categories" });
    const order = discountFromForm(reader({ ...base, [F.productIds]: [PRD] }), TZ);
    assert.ok(order.ok);
    assert.deepEqual(order.body.scope.productIds, []);
    assert.deepEqual(idsWithPrefix([CAT, PRD, " cat_q1 "], "cat"), [CAT, "cat_q1"]);
});

test("koşullar: en düşük tutar, kullanım sınırı, müşteri başına bir kez", () => {
    const parsed = discountFromForm(reader({ ...base, [F.minSubtotal]: "250", [F.usageLimit]: "100", [F.oncePerCustomer]: "on" }), TZ);
    assert.ok(parsed.ok);
    assert.equal(parsed.body.minSubtotalMinor, 25000);
    assert.equal(parsed.body.usageLimit, 100);
    assert.equal(parsed.body.oncePerCustomer, true);
    assert.deepEqual(discountFromForm(reader({ ...base, [F.usageLimit]: "0" }), TZ), { ok: false, field: F.usageLimit, problem: "usageLimit" });
    assert.deepEqual(discountFromForm(reader({ ...base, [F.minSubtotal]: "-5" }), TZ), { ok: false, field: F.minSubtotal, problem: "minSubtotal" });
    const zero = discountFromForm(reader({ ...base, [F.minSubtotal]: "0" }), TZ);
    assert.ok(zero.ok);
    assert.equal(zero.body.minSubtotalMinor, null);
});

test("tarihler arayüzün saat dilimindedir; bitiş başlangıçtan sonradır", () => {
    const parsed = discountFromForm(reader({ ...base, [F.startsAt]: "2026-12-24T09:30", [F.endsAt]: "2027-01-01T00:00" }), TZ);
    assert.ok(parsed.ok);
    assert.equal(parsed.body.startsAt, "2026-12-24T06:30:00.000Z");
    assert.equal(parsed.body.endsAt, "2026-12-31T21:00:00.000Z");
    assert.deepEqual(discountFromForm(reader({ ...base, [F.startsAt]: "2026-12-24T09:30", [F.endsAt]: "2026-12-24T09:30" }), TZ), { ok: false, field: F.endsAt, problem: "endsBeforeStart" });
    assert.deepEqual(discountFromForm(reader({ ...base, [F.startsAt]: "24.12.2026" }), TZ), { ok: false, field: F.startsAt, problem: "startsAt" });
});

test("kapalı indirim: onay kutusu gelmezse enabled false", () => {
    const parsed = discountFromForm(reader({ ...base, [F.enabled]: "" }), TZ);
    assert.ok(parsed.ok);
    assert.equal(parsed.body.enabled, false);
});

test("API'nin alan yolu formdaki girdiye çevrilir", () => {
    assert.equal(discountFieldOf("value", "percent"), F.percent);
    assert.equal(discountFieldOf("value", "amount"), F.amount);
    assert.equal(discountFieldOf("scope.productIds", "percent"), F.productIds);
    assert.equal(discountFieldOf("scope.categoryIds", "percent"), F.categoryIds);
    assert.equal(discountFieldOf("minSubtotalMinor", "percent"), F.minSubtotal);
    assert.equal(discountFieldOf("code", "percent"), F.code);
    assert.equal(discountFieldOf("unknown", "percent"), undefined);
});
