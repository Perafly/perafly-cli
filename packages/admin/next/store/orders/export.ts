/*
 * Siparişlerin CSV'si (`GET /admin/store/orders/export`): listenin sekmesiyle (`view`) ve tarih aralığıyla (`from`,
 * `to`: arayüzün saat dilimindeki günler) ya da seçili satırlarla (`?ids=…`). Öteki süzgeçleri API'nin dışa aktarması
 * almaz. Müşteri bilgisi taşır: API sipariş ve müşteri okuma izinlerini ve paketin veri dışa aktarmasını ister
 * (`exportStoreOrders`, POST). Bu uç yalnız oturumla çağırır ve dosyayı indirme olarak verir
 * (../../../panel/lib/csvDownload.ts). Okuma yapar, hiçbir şey değiştirmez.
 */
import type { StoreOrderExportInput } from "@perafly/site";
import { idsOf } from "../../../panel/lib/csv";
import { csvDownload } from "../../../panel/lib/csvDownload";
import { listHref, parseList } from "../../../panel/lib/listState";
import { STORE_TIME_ZONE } from "../../../panel/lib/storeFormat";
import { STORE_HREF } from "../../../panel/shell/model";
import { ORDER_LIST } from "../../../panel/store/orders/list";
import { orderExportOf } from "../../../panel/store/orders/rules";

export async function GET(request: Request): Promise<Response> {
    const search = new URL(request.url).searchParams;
    const state = parseList(search, ORDER_LIST);
    const input = orderExportOf(state, idsOf(search), STORE_TIME_ZONE) as StoreOrderExportInput;
    // Hata olursa liste aynı sekmeyle açılır ve cümleyi gösterir
    return csvDownload(listHref(STORE_HREF.orders, state, ORDER_LIST), "orders", ({ perafly }) => perafly.store.admin.orders.export(input));
}
