/*
 * Mağazanın adlarının testleri: sözleşmenin her değerinin iki dilde de adı vardır, tanınmayan değer olduğu gibi yazılır,
 * çiplerin tonları bilinir.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
    ATTENTION_VALUES,
    BULK_ACTION_VALUES,
    CART_CONFIRMATION_VALUES,
    CHECKLIST_VALUES,
    CUSTOMER_SORT_VALUES,
    DELIVERY_METHOD_VALUES,
    DELIVERY_STATUS_VALUES,
    DISCOUNT_KIND_VALUES,
    DISCOUNT_PROBLEM_VALUES,
    DISCOUNT_SCOPE_VALUES,
    DISCOUNT_STATUS_VALUES,
    EXTENSION_CATEGORY_VALUES,
    EXTENSION_STATUS_VALUES,
    EXTRA_FIELD_TYPE_VALUES,
    FULFILLMENT_STATUS_VALUES,
    LINE_PROBLEM_VALUES,
    ORDER_SORT_VALUES,
    ORDER_STATUS_VALUES,
    ORDER_VIEW_VALUES,
    PAYMENT_MODE_VALUES,
    PAYMENT_STATUS_VALUES,
    POLICY_VALUES,
    PRODUCT_SORT_VALUES,
    PRODUCT_TYPE_VALUES,
    REFUND_STATUS_VALUES,
    SHIPPING_KIND_VALUES,
    STOCK_FILTER_VALUES,
    VISIBILITY_VALUES,
    chipOf,
    labelOf,
    orderChips,
    storeLabels,
    type StoreLabels,
} from "./storeLabels";

const MAPS: [keyof StoreLabels, readonly string[]][] = [
    ["orderStatus", ORDER_STATUS_VALUES],
    ["paymentStatus", PAYMENT_STATUS_VALUES],
    ["fulfillmentStatus", FULFILLMENT_STATUS_VALUES],
    ["visibility", VISIBILITY_VALUES],
    ["productType", PRODUCT_TYPE_VALUES],
    ["discountKind", DISCOUNT_KIND_VALUES],
    ["discountStatus", DISCOUNT_STATUS_VALUES],
    ["discountScope", DISCOUNT_SCOPE_VALUES],
    ["shippingKind", SHIPPING_KIND_VALUES],
    ["deliveryMethod", DELIVERY_METHOD_VALUES],
    ["lineProblem", LINE_PROBLEM_VALUES],
    ["discountProblem", DISCOUNT_PROBLEM_VALUES],
    ["attention", ATTENTION_VALUES],
    ["refundStatus", REFUND_STATUS_VALUES],
    ["deliveryStatus", DELIVERY_STATUS_VALUES],
    ["extensionCategory", EXTENSION_CATEGORY_VALUES],
    ["extensionStatus", EXTENSION_STATUS_VALUES],
    ["orderView", ORDER_VIEW_VALUES],
    ["productSort", PRODUCT_SORT_VALUES],
    ["orderSort", ORDER_SORT_VALUES],
    ["customerSort", CUSTOMER_SORT_VALUES],
    ["stockFilter", STOCK_FILTER_VALUES],
    ["checklist", CHECKLIST_VALUES],
    ["checklistText", CHECKLIST_VALUES],
    ["cartConfirmation", CART_CONFIRMATION_VALUES],
    ["extraFieldType", EXTRA_FIELD_TYPE_VALUES],
    ["policy", POLICY_VALUES],
    ["paymentMode", PAYMENT_MODE_VALUES],
    ["bulkAction", BULK_ACTION_VALUES],
];

test("her değerin iki dilde de adı var; fazladan anahtar yok", () => {
    for (const lang of ["tr", "en"] as const) {
        const labels = storeLabels(lang);
        for (const [key, values] of MAPS) {
            const names = labels[key] as Record<string, string>;
            assert.deepEqual(Object.keys(names).sort(), [...values].sort(), `${lang}.${key}`);
            for (const value of values) assert.ok(names[value].trim().length > 0, `${lang}.${key}.${value}`);
        }
    }
    assert.notEqual(storeLabels("tr").paymentStatus.paid, storeLabels("en").paymentStatus.paid);
});

test("tanınmayan değer olduğu gibi; değer yoksa boş", () => {
    const labels = storeLabels("en");
    assert.equal(labelOf(labels.orderStatus, "paid"), "Paid");
    assert.equal(labelOf(labels.orderStatus, "on_hold"), "on_hold");
    assert.equal(labelOf(labels.orderStatus, undefined), "");
    assert.equal(labelOf(labels.orderStatus, "toString"), "toString");
});

test("çipler: ad ve ton", () => {
    assert.deepEqual(chipOf("paymentStatus", "paid"), { label: "Ödendi", tone: "success" });
    assert.deepEqual(chipOf("fulfillmentStatus", "unfulfilled", "en"), { label: "Not shipped", tone: "warning" });
    assert.deepEqual(chipOf("visibility", "hidden", "en"), { label: "Hidden", tone: "neutral" });
    assert.deepEqual(chipOf("discountStatus", "inactive", "en"), { label: "Inactive", tone: "muted" });
    assert.deepEqual(chipOf("refundStatus", "failed", "en"), { label: "Failed", tone: "danger" });
    assert.deepEqual(chipOf("orderStatus", "on_hold", "en"), { label: "on_hold", tone: "neutral" });
});

test("sipariş çipleri: kapanmış sipariş durumunu söyler, beklenmeyen işi bekleniyor göstermez", () => {
    const shown = (order: Parameters<typeof orderChips>[0]) => orderChips(order).filter(([, value]) => Boolean(value));
    // açık siparişler: ödeme ve gönderim
    assert.deepEqual(shown({ status: "pending_payment", paymentStatus: "pending", fulfillmentStatus: "unfulfilled", needsAttention: null }), [["paymentStatus", "pending"], ["fulfillmentStatus", "unfulfilled"]]);
    assert.deepEqual(shown({ status: "paid", paymentStatus: "paid", fulfillmentStatus: "partial", needsAttention: "oversold" }), [["paymentStatus", "paid"], ["fulfillmentStatus", "partial"], ["attention", "oversold"]]);
    // tamamı iade edilen: ödeme çipi durumu söyler; gönderim çipi yalnız bir şey gönderildiyse
    assert.deepEqual(shown({ status: "refunded", paymentStatus: "refunded", fulfillmentStatus: "fulfilled" }), [["paymentStatus", "refunded"], ["fulfillmentStatus", "fulfilled"]]);
    assert.deepEqual(shown({ status: "refunded", paymentStatus: "refunded", fulfillmentStatus: "partial" }), [["paymentStatus", "refunded"], ["fulfillmentStatus", "partial"]]);
    assert.deepEqual(shown({ status: "refunded", paymentStatus: "refunded", fulfillmentStatus: "unfulfilled", needsAttention: null }), [["paymentStatus", "refunded"]]);
    // ödenmeden kapanan: yalnız durum
    assert.deepEqual(shown({ status: "expired", paymentStatus: "pending", fulfillmentStatus: "unfulfilled", needsAttention: null }), [["orderStatus", "expired"]]);
    assert.deepEqual(shown({ status: "cancelled", paymentStatus: "pending", fulfillmentStatus: "unfulfilled" }), [["orderStatus", "cancelled"]]);
    // ödendikten sonra iptal: durum, ödeme (iade izlenir), bir şey gönderildiyse gönderim, ilgi
    assert.deepEqual(shown({ status: "cancelled", paymentStatus: "paid", fulfillmentStatus: "unfulfilled", needsAttention: "refund_failed" }), [["orderStatus", "cancelled"], ["paymentStatus", "paid"], ["attention", "refund_failed"]]);
    assert.deepEqual(shown({ status: "cancelled", paymentStatus: "partially_refunded", fulfillmentStatus: "partial" }), [["orderStatus", "cancelled"], ["paymentStatus", "partially_refunded"], ["fulfillmentStatus", "partial"]]);
    // durum gelmezse (eski yanıt) eski davranış
    assert.deepEqual(shown({ paymentStatus: "paid", fulfillmentStatus: "fulfilled" }), [["paymentStatus", "paid"], ["fulfillmentStatus", "fulfilled"]]);
});
