/*
 * Siparişler (`/admin/store/orders`): başlık ve "Verileri dışa aktar" menüsü, sekmeler (`view`), arama, süzgeç (ödeme,
 * gönderim, teslimat), tarih aralığı, sıralama, ilgi bekleyenlerin şeridi, tablo (seçilenleri dışa aktarma), sayfalar.
 * Listenin durumu adrestedir (../../../panel/store/orders/list.ts); API sorgusu ondan kurulur
 * (../../../panel/store/orders/rules.ts `orderQueryOf`). Sekme verilmezse "Tümü"dür ve API'ye `view=all` gider (API
 * sekmesiz sorguda yalnız ödenmişleri listeler).
 *
 * Sekmelerin sayıları mağazanın özetindendir (`getStoreSummary`: gönderilecek, ödeme bekleyen, ilgi bekleyen); API öteki
 * sekmelerin sayısını vermez, onlarda sayı gösterilmez. Dışa aktarma müşteri bilgisi taşır: yalnız müşterileri de
 * okuyabilen role gösterilir (API ayrıca paketin veri dışa aktarmasını denetler).
 */
import type { Metadata } from "next";
import type { StoreList, StoreOrder, StoreOrderQuery } from "@perafly/site";
import { UI_LANG, formatNumber, texts } from "../../../i18n";
import { DataTable } from "../../../panel/components/DataTable";
import { CountTabs, FilterPanel, ListToolbar, Pager, SortMenu } from "../../../panel/components/ListChrome";
import { StoreChips } from "../../../panel/components/StoreChip";
import { parseList, sortLink } from "../../../panel/lib/listState";
import { requireSession } from "../../../panel/lib/session";
import { storeAllows } from "../../../panel/lib/store";
import { storeAccess, storeSummary } from "../../../panel/lib/storeAccess";
import { STORE_TIME_ZONE, money, storeDate } from "../../../panel/lib/storeFormat";
import { DELIVERY_METHOD_VALUES, FULFILLMENT_STATUS_VALUES, ORDER_SORT_VALUES, ORDER_VIEW_VALUES, PAYMENT_STATUS_VALUES, orderChips, storeLabels } from "../../../panel/lib/storeLabels";
import { STORE_HREF, storeItemHref } from "../../../panel/shell/model";
import { PageHeader } from "../../../panel/shell/PageHeader";
import { ORDER_LIST } from "../../../panel/store/orders/list";
import { DateRangeMenu, ExportMenu, ExportSelected, ListNotes, rangeText } from "../../../panel/store/orders/ListTools";
import { orderQueryOf } from "../../../panel/store/orders/rules";
import { ListError, StoreNoAccess, StoreNotSetUp, storeErrorState } from "../../../panel/store/StoreStates";

const T = texts({
    tr: {
        title: "Siparişler",
        search: "Numara, ad ya da e-posta ara",
        tabs: "Sipariş görünümleri",
        payment: "Ödeme",
        fulfillment: "Gönderim",
        method: "Teslimat",
        number: "Sipariş",
        date: "Tarih",
        customer: "Müşteri",
        status: "Durum",
        total: "Toplam",
        items: "Ürün",
        empty: "Henüz sipariş yok",
        emptyText: "Müşteriler ödeme yaptığında siparişler burada görünür.",
        noMatch: "Bu aramaya ya da süzgece uyan sipariş yok.",
        emptyTab: "Bu sekmede sipariş yok.",
        subtitle: "Ödemesi alınan siparişleri gönderin, iptal edin ya da iade edin.",
    },
    en: {
        title: "Orders",
        search: "Search number, name or email",
        tabs: "Order views",
        payment: "Payment",
        fulfillment: "Fulfilment",
        method: "Delivery",
        number: "Order",
        date: "Date",
        customer: "Customer",
        status: "Status",
        total: "Total",
        items: "Items",
        empty: "No orders yet",
        emptyText: "Orders appear here once customers pay.",
        noMatch: "No orders match this search or filter.",
        emptyTab: "No orders in this tab.",
        subtitle: "Ship, cancel or refund the orders your customers have paid for.",
    },
});

export const metadata: Metadata = { title: T.title };

const BASE = STORE_HREF.orders;
const BULK = "orders-bulk";

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
    const access = await storeAccess();
    if (!storeAllows(access, "orders")) return <StoreNoAccess area="orders" />;
    const summary = await storeSummary();
    if (summary && !summary.setUp) return <StoreNotSetUp />;
    const { perafly } = await requireSession();
    const search = await searchParams;
    const state = parseList(search, ORDER_LIST);
    let page: StoreList<StoreOrder>;
    try {
        page = await perafly.store.admin.orders.list(orderQueryOf(state, STORE_TIME_ZONE) as StoreOrderQuery);
    } catch (error) {
        const shown = storeErrorState(error, BASE, "orders");
        if (shown) return shown;
        throw error;
    }
    const labels = storeLabels(UI_LANG);
    const filtered = Boolean(state.q) || Object.keys(state.filters).some((name) => name !== "view");
    // Müşteri bilgisi taşıdığı için müşteri okuma izni de ister (API ayrıca paketin veri dışa aktarmasını denetler)
    const mayExport = storeAllows(access, "customers");
    const counts: Partial<Record<string, number>> = { unfulfilled: summary?.orders.toFulfill, pending: summary?.orders.pendingPayment };
    // Müşteri süzgecinin çipi: kimlik yerine (sayfada bir sipariş varsa) müşterinin e-postası
    const customerFilter = state.filters.customer?.[0] ?? null;
    const customerShown = customerFilter ? (page.data[0]?.customer.email ?? customerFilter) : null;

    return (
        <>
            <PageHeader title={T.title} subtitle={T.subtitle} actions={mayExport ? <ExportMenu exportBase={STORE_HREF.exportOrders} state={state} spec={ORDER_LIST} /> : undefined} />
            <ListError search={search} />
            <CountTabs
                base={BASE}
                state={state}
                spec={ORDER_LIST}
                name="view"
                label={T.tabs}
                tabs={ORDER_VIEW_VALUES.map((value) => ({ value: value === "all" ? "" : value, label: labels.orderView[value], count: counts[value] }))}
            />
            <ListToolbar base={BASE} state={state} spec={ORDER_LIST} placeholder={T.search}>
                <FilterPanel
                    base={BASE}
                    state={state}
                    spec={ORDER_LIST}
                    except={["view"]}
                    groups={[
                        { name: "paymentStatus", label: T.payment, options: PAYMENT_STATUS_VALUES.map((value) => ({ value, label: labels.paymentStatus[value] })) },
                        { name: "fulfillmentStatus", label: T.fulfillment, options: FULFILLMENT_STATUS_VALUES.map((value) => ({ value, label: labels.fulfillmentStatus[value] })) },
                        { name: "method", label: T.method, options: DELIVERY_METHOD_VALUES.map((value) => ({ value, label: labels.deliveryMethod[value] })) },
                    ]}
                />
                <DateRangeMenu base={BASE} state={state} spec={ORDER_LIST} />
                <span className="pfc-tools-sep" aria-hidden="true" />
                <SortMenu base={BASE} state={state} spec={ORDER_LIST} options={ORDER_SORT_VALUES.map((value) => ({ value, label: labels.orderSort[value] }))} />
            </ListToolbar>
            <ListNotes base={BASE} state={state} spec={ORDER_LIST} attention={summary?.orders.needsAttention ?? null} customer={customerShown} />
            <DataTable
                label={rangeText(state) ? `${T.title} · ${rangeText(state)}` : T.title}
                bulkForm={mayExport ? BULK : undefined}
                bulk={mayExport ? <ExportSelected id={BULK} exportBase={STORE_HREF.exportOrders} /> : undefined}
                columns={[
                    { key: "number", label: T.number, sort: sortLink(BASE, state, ORDER_LIST, "number", "desc") },
                    { key: "date", label: T.date, sort: sortLink(BASE, state, ORDER_LIST, "created", "desc"), narrow: true },
                    { key: "customer", label: T.customer },
                    { key: "items", label: T.items, end: true, narrow: true },
                    { key: "status", label: T.status },
                    { key: "total", label: T.total, end: true, sort: sortLink(BASE, state, ORDER_LIST, "total", "desc") },
                ]}
                rows={page.data.map((order) => ({
                    id: order.id,
                    name: `#${order.number}`,
                    href: storeItemHref("order", order.id),
                    cells: [
                        `#${order.number}`,
                        storeDate(order.createdAt),
                        <span key="customer" className="pfso-row-main">
                            <span>{order.customer.name || order.customer.email}</span>
                            {order.customer.name ? <span className="pfso-muted">{order.customer.email}</span> : null}
                        </span>,
                        formatNumber(order.lines.reduce((sum, line) => sum + line.quantity, 0)),
                        <StoreChips key="status" chips={orderChips(order)} />,
                        money(order.totalMinor, order.currency),
                    ],
                }))}
                empty={
                    <div className="pfc-empty">
                        <p className="pfc-empty-title">{filtered ? T.noMatch : state.filters.view ? T.emptyTab : T.empty}</p>
                        {filtered || state.filters.view ? null : <p className="pfc-empty-text">{T.emptyText}</p>}
                    </div>
                }
            />
            <Pager base={BASE} state={state} spec={ORDER_LIST} total={page.total} shown={page.data.length} />
        </>
    );
}
