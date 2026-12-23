/*
 * Sipariş ve müşteri listelerinin adres durumu (../../lib/listState.ts). Değerler sözleşmenindir (backend
 * app/v1/openapiStore.ts `listStoreOrders`, `listStoreCustomers`); süzgeçlerin adları SDK sorgusunun adlarıdır. `view`
 * sekmelerdir; mağazanın ana sayfası ona bağlanır (../../../next/store/home.tsx). `view` verilmezse API yalnız ödenmiş
 * siparişleri listeler: sekmesiz adres "Tümü" değildir, bu yüzden varsayılan sekme `all` olarak gönderilir.
 *
 * Sipariş listesinin adreste yazılı, API'ye çevrilerek giden süzgeçleri (./rules.ts `orderQueryOf`):
 *   from, to    arayüzün saat dilimindeki gün ("2026-12-01"); API'ye günün başı ve (bitiş için) ertesi günün başı gider
 *   attention   "true": yalnız ilgi bekleyen siparişler
 *   customer    müşterinin kimliği (`cus_…`) ya da e-postası (müşteri sayfasının "Tüm siparişleri")
 */
import type { ListSpec } from "../../lib/listState";
import { CUSTOMER_SORT_VALUES, DELIVERY_METHOD_VALUES, FULFILLMENT_STATUS_VALUES, ORDER_SORT_VALUES, ORDER_VIEW_VALUES, PAYMENT_STATUS_VALUES } from "../../lib/storeLabels";

export const ORDER_LIST: ListSpec = {
    sorts: ORDER_SORT_VALUES,
    defaultSort: "-created",
    filters: {
        view: { values: ORDER_VIEW_VALUES },
        paymentStatus: { values: PAYMENT_STATUS_VALUES, multi: true },
        fulfillmentStatus: { values: FULFILLMENT_STATUS_VALUES, multi: true },
        method: { values: DELIVERY_METHOD_VALUES },
        attention: { values: ["true"] },
        customer: { maxLength: 254 },
        from: { maxLength: 10 },
        to: { maxLength: 10 },
    },
};

export const CUSTOMER_LIST: ListSpec = {
    sorts: CUSTOMER_SORT_VALUES,
    defaultSort: "-lastOrder",
    filters: {
        marketing: { values: ["true", "false"] },
    },
};
