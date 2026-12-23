/*
 * Siparişler ekranlarının saf kurallarının testleri: listenin API sorgusu (sekme, günler, ilgi), dışa aktarmanın gövdesi,
 * siparişin işlemleri ve formdaki satır adetleri.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseList } from "../../lib/listState";
import { ORDER_LIST } from "./list";
import { TRACKING_URL_MAX, humanizeEventType, isDay, isTrackingUrl, leftToShip, lineLimits, lineQuantities, orderActions, orderExportOf, orderQueryOf, restockableOf, type OrderFacts } from "./rules";

const TZ = "Europe/Istanbul";

test("sorgu: sekmesiz liste view=all ister", () => {
    const query = orderQueryOf(parseList({}, ORDER_LIST), TZ);
    assert.equal(query.view, "all");
    assert.equal(query.sort, "-created");
    assert.equal(query.limit, 50);
    assert.equal(query.offset, 0);
});

test("sorgu: sekme, süzgeçler ve arama olduğu gibi gider", () => {
    const query = orderQueryOf(parseList({ view: "unfulfilled", paymentStatus: "refunded,paid", method: "pickup", q: "1042", customer: "cus_abc" }, ORDER_LIST), TZ);
    assert.equal(query.view, "unfulfilled");
    assert.equal(query.paymentStatus, "paid,refunded");
    assert.equal(query.method, "pickup");
    assert.equal(query.q, "1042");
    assert.equal(query.customer, "cus_abc");
});

test("sorgu: günler saat dilimiyle ana çevrilir, bitiş günü dahildir", () => {
    const query = orderQueryOf(parseList({ from: "2026-12-01", to: "2026-12-31" }, ORDER_LIST), TZ);
    assert.equal(query.from, "2026-11-30T21:00:00.000Z");
    assert.equal(query.to, "2026-12-31T21:00:00.000Z");
});

test("sorgu: geçersiz gün ve ilgi değeri gönderilmez", () => {
    const query = orderQueryOf(parseList({ from: "2026-13-01", to: "dün", attention: "yes" }, ORDER_LIST), TZ);
    assert.equal(query.from, undefined);
    assert.equal(query.to, undefined);
    assert.equal(query.attention, undefined);
    assert.equal(orderQueryOf(parseList({ attention: "true" }, ORDER_LIST), TZ).attention, "true");
});

test("dışa aktarma: seçili satırlar ya da sekme ve günler", () => {
    const state = parseList({ view: "fulfilled", from: "2026-12-01", paymentStatus: "paid" }, ORDER_LIST);
    assert.deepEqual(orderExportOf(state, ["ord_1", "ord_2"], TZ), { ids: ["ord_1", "ord_2"] });
    assert.deepEqual(orderExportOf(state, [], TZ), { view: "fulfilled", from: "2026-11-30T21:00:00.000Z" });
    assert.deepEqual(orderExportOf(parseList({}, ORDER_LIST), [], TZ), { view: "all" });
});

test("gün denetimi", () => {
    assert.equal(isDay("2026-02-28"), true);
    assert.equal(isDay("2026-02-30"), false);
    assert.equal(isDay(""), false);
    assert.equal(isDay(undefined), false);
});

const line = (id: string, quantity: number, fulfilled = 0, cancelled = 0, restocked = 0) => ({ id, quantity, fulfilledQuantity: fulfilled, cancelledQuantity: cancelled, restockedQuantity: restocked });

const order = (over: Partial<OrderFacts> = {}): OrderFacts => ({
    status: "paid",
    paymentStatus: "paid",
    lines: [line("a", 2), line("b", 1)],
    refundableMinor: 5000,
    pendingRefundMinor: 0,
    ...over,
});

const ALL = { write: true, refunds: true };

test("satır adetleri: kalan ve stoğa dönebilecek", () => {
    assert.equal(leftToShip(line("a", 5, 2, 1)), 2);
    assert.equal(leftToShip(line("a", 1, 1, 1)), 0);
    assert.equal(restockableOf(line("a", 5, 2, 1, 2)), 3);
});

test("işlemler: ödenmiş ve gönderilmemiş sipariş", () => {
    assert.deepEqual(orderActions(order(), ALL), { ship: true, cancel: "paid", refund: true });
    // İade izni yoksa ne iade ne ödenmiş iptal
    assert.deepEqual(orderActions(order(), { write: true, refunds: false }), { ship: true, cancel: null, refund: false });
    // Salt okuyan rol kargoya veremez
    assert.equal(orderActions(order(), { write: false, refunds: true }).ship, false);
});

test("işlemler: ödenmemiş sipariş yalnız iptal edilir", () => {
    const unpaid = order({ status: "pending_payment", paymentStatus: "pending", refundableMinor: 0 });
    assert.deepEqual(orderActions(unpaid, ALL), { ship: false, cancel: "unpaid", refund: false });
    assert.equal(orderActions(unpaid, { write: false, refunds: true }).cancel, null);
});

test("işlemler: gönderilmiş satır iptali, bekleyen iade kargoyu ve iadeyi kapatır", () => {
    const partly = order({ lines: [line("a", 2, 1), line("b", 1)] });
    assert.deepEqual(orderActions(partly, ALL), { ship: true, cancel: null, refund: true });
    const pending = order({ pendingRefundMinor: 100 });
    assert.deepEqual(orderActions(pending, ALL), { ship: false, cancel: null, refund: false });
    const done = order({ status: "fulfilled", lines: [line("a", 2, 2)] });
    assert.deepEqual(orderActions(done, ALL), { ship: false, cancel: null, refund: true });
    const cancelled = order({ status: "cancelled", paymentStatus: "refunded", refundableMinor: 0 });
    assert.deepEqual(orderActions(cancelled, ALL), { ship: false, cancel: null, refund: false });
});

test("formun satır sınırları", () => {
    const limits = lineLimits(
        [
            ["left:ln_1", "2"],
            ["left:ln_2", "0"],
            ["left:bad id", "3"],
            ["left:ln_3", "x"],
            ["left:ln_1", "9"],
            ["order", "ord_1"],
        ],
        "left:"
    );
    assert.deepEqual(limits, [
        { id: "ln_1", max: 2 },
        { id: "ln_2", max: 0 },
    ]);
});

test("formun satır adetleri", () => {
    const limits = [
        { id: "a", max: 2 },
        { id: "b", max: 1 },
        { id: "c", max: 0 },
    ];
    const form = (values: Record<string, string>) => (name: string) => values[name] ?? "";
    assert.deepEqual(lineQuantities(form({ "qty:a": "2", "qty:b": "1" }), "qty:", limits), {
        ok: true,
        value: [
            { line: "a", quantity: 2 },
            { line: "b", quantity: 1 },
        ],
        all: true,
    });
    assert.deepEqual(lineQuantities(form({ "qty:a": "1", "qty:b": "" }), "qty:", limits), { ok: true, value: [{ line: "a", quantity: 1 }], all: false });
    assert.deepEqual(lineQuantities(form({ "qty:a": "3" }), "qty:", limits), { ok: false, field: "qty:a" });
    assert.deepEqual(lineQuantities(form({ "qty:a": "1,5" }), "qty:", limits), { ok: false, field: "qty:a" });
    assert.deepEqual(lineQuantities(form({}), "qty:", limits), { ok: true, value: [], all: false });
});

test("bilinmeyen olay türü okunur adla görünür", () => {
    assert.equal(humanizeEventType("label_printed"), "Label printed.");
    assert.equal(humanizeEventType("risk.review-started"), "Risk review started.");
    assert.equal(humanizeEventType("  "), "—");
    assert.equal(humanizeEventType(""), "—");
});

test("kargo: takip adresi http ya da https, boşluksuz, en çok 2048 karakter", () => {
    assert.equal(isTrackingUrl("https://kargo.example/takip?no=1"), true);
    assert.equal(isTrackingUrl("http://kargo.example/t"), true);
    const long = `https://kargo.example/${"a".repeat(1000)}`;
    assert.equal(long.length > 500, true);
    assert.equal(isTrackingUrl(long), true);
    assert.equal(isTrackingUrl(`https://k.example/${"a".repeat(TRACKING_URL_MAX)}`), false);
    assert.equal(isTrackingUrl(""), false);
    assert.equal(isTrackingUrl("kargo.example/t"), false);
    assert.equal(isTrackingUrl("ftp://kargo.example/t"), false);
    assert.equal(isTrackingUrl("javascript:alert(1)"), false);
    assert.equal(isTrackingUrl("https://kargo.example/a b"), false);
    assert.equal(isTrackingUrl("https://"), false);
});
