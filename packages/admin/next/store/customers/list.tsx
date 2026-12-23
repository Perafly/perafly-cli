/*
 * Müşteriler (`/admin/store/customers`): ödenmiş siparişi olan kişiler (site kullanıcısı değildir). Arama (ad, e-posta,
 * telefon; sunucuda), e-posta izni süzgeci, sıralama (son sipariş, harcama, ad), tablo ve sayfalar; durum adrestedir
 * (../../../panel/store/orders/list.ts `CUSTOMER_LIST`). Satır müşterinin sayfasını açar.
 */
import type { Metadata } from "next";
import type { StoreCustomer, StoreCustomerQuery, StoreList } from "@perafly/site";
import { UI_LANG, formatNumber, texts } from "../../../i18n";
import { DataTable } from "../../../panel/components/DataTable";
import { FilterPanel, ListToolbar, Pager, SortMenu } from "../../../panel/components/ListChrome";
import { parseList, queryOf, sortLink } from "../../../panel/lib/listState";
import { requireSession } from "../../../panel/lib/session";
import { storeAllows } from "../../../panel/lib/store";
import { storeAccess, storeSummary } from "../../../panel/lib/storeAccess";
import { money, storeDate } from "../../../panel/lib/storeFormat";
import { CUSTOMER_SORT_VALUES, storeLabels } from "../../../panel/lib/storeLabels";
import { STORE_HREF, storeItemHref } from "../../../panel/shell/model";
import { PageHeader } from "../../../panel/shell/PageHeader";
import { CUSTOMER_LIST } from "../../../panel/store/orders/list";
import { StoreNoAccess, StoreNotSetUp, storeErrorState } from "../../../panel/store/StoreStates";

const T = texts({
    tr: {
        title: "Müşteriler",
        search: "Ad, e-posta ya da telefon ara",
        subtitle: "Ödeme yapmış müşterileriniz, siparişleri ve harcamalarıyla.",
        consent: "Pazarlama izni",
        marketing: "E-posta izni",
        yes: "İzin verdi",
        no: "İzin vermedi",
        name: "Ad",
        email: "E-posta",
        orders: "Sipariş",
        spent: "Harcama",
        lastOrder: "Son sipariş",
        empty: "Henüz müşteri yok",
        emptyText: "Ödenmiş ilk siparişle birlikte müşteriler burada görünür.",
        noMatch: "Bu aramaya ya da süzgece uyan müşteri yok.",
    },
    en: {
        title: "Customers",
        search: "Search name, email or phone",
        subtitle: "Customers who have paid, with their orders and spend.",
        consent: "Marketing",
        marketing: "Email consent",
        yes: "Subscribed",
        no: "Not subscribed",
        name: "Name",
        email: "Email",
        orders: "Orders",
        spent: "Spent",
        lastOrder: "Last order",
        empty: "No customers yet",
        emptyText: "Customers appear here with their first paid order.",
        noMatch: "No customers match this search or filter.",
    },
});

export const metadata: Metadata = { title: T.title };

const BASE = STORE_HREF.customers;

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
    const access = await storeAccess();
    if (!storeAllows(access, "customers")) return <StoreNoAccess area="customers" />;
    const summary = await storeSummary();
    if (summary && !summary.setUp) return <StoreNotSetUp />;
    const { perafly } = await requireSession();
    const state = parseList(await searchParams, CUSTOMER_LIST);
    let page: StoreList<StoreCustomer>;
    try {
        page = await perafly.store.admin.customers.list(queryOf(state) as StoreCustomerQuery);
    } catch (error) {
        const shown = storeErrorState(error, BASE, "customers");
        if (shown) return shown;
        throw error;
    }
    const labels = storeLabels(UI_LANG);
    const currency = summary?.currency ?? "";
    const filtered = Boolean(state.q) || Object.keys(state.filters).length > 0;

    return (
        <>
            <PageHeader title={T.title} subtitle={T.subtitle} />
            <ListToolbar base={BASE} state={state} spec={CUSTOMER_LIST} placeholder={T.search}>
                <FilterPanel
                    base={BASE}
                    state={state}
                    spec={CUSTOMER_LIST}
                    groups={[
                        {
                            name: "marketing",
                            label: T.marketing,
                            options: [
                                { value: "true", label: T.yes },
                                { value: "false", label: T.no },
                            ],
                        },
                    ]}
                />
                <span className="pfc-tools-sep" aria-hidden="true" />
                <SortMenu base={BASE} state={state} spec={CUSTOMER_LIST} options={CUSTOMER_SORT_VALUES.map((value) => ({ value, label: labels.customerSort[value] }))} />
            </ListToolbar>
            <DataTable
                label={T.title}
                columns={[
                    { key: "name", label: T.name, sort: sortLink(BASE, state, CUSTOMER_LIST, "name") },
                    { key: "email", label: T.email, narrow: true },
                    { key: "orders", label: T.orders, end: true },
                    { key: "spent", label: T.spent, end: true, sort: sortLink(BASE, state, CUSTOMER_LIST, "spent", "desc") },
                    { key: "last", label: T.lastOrder, sort: sortLink(BASE, state, CUSTOMER_LIST, "lastOrder", "desc") },
                    { key: "consent", label: T.consent, narrow: true },
                ]}
                rows={page.data.map((customer) => ({
                    id: customer.id,
                    name: customer.name || customer.email,
                    href: storeItemHref("customer", customer.id),
                    cells: [customer.name || customer.email, customer.email, formatNumber(customer.orderCount), currency ? money(customer.totalSpentMinor, currency) : "", storeDate(customer.lastOrderAt), customer.acceptsMarketing ? T.yes : T.no],
                }))}
                empty={
                    <div className="pfc-empty">
                        <p className="pfc-empty-title">{filtered ? T.noMatch : T.empty}</p>
                        {filtered ? null : <p className="pfc-empty-text">{T.emptyText}</p>}
                    </div>
                }
            />
            <Pager base={BASE} state={state} spec={CUSTOMER_LIST} total={page.total} shown={page.data.length} />
        </>
    );
}
