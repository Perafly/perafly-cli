/*
 * İndirimler (`/admin/store/discounts`): başlık ve "İndirim oluştur", sekmeler (Etkin · Zamanlandı · Etkin değil), arama
 * (ad ya da kod; sunucuda), süzgeç (kodla ya da otomatik), tablo ve sayfalar. Durum adrestedir
 * (../../../panel/store/discounts/list.ts). API indirimleri sıralatmaz: sıralama menüsü yoktur, `sort` gönderilmez.
 */
import type { Metadata } from "next";
import type { StoreDiscount, StoreDiscountQuery, StoreList } from "@perafly/site";
import { LinkButton } from "../../../editor/shell/ui";
import { UI_LANG, formatNumber, texts } from "../../../i18n";
import { DataTable } from "../../../panel/components/DataTable";
import { CountTabs, FilterPanel, ListToolbar, Pager } from "../../../panel/components/ListChrome";
import { StoreChip } from "../../../panel/components/StoreChip";
import { parseList, queryOf } from "../../../panel/lib/listState";
import { requireSession } from "../../../panel/lib/session";
import { storeAllows } from "../../../panel/lib/store";
import { storeAccess, storeSummary } from "../../../panel/lib/storeAccess";
import { storeDate } from "../../../panel/lib/storeFormat";
import { labelOf, storeLabels } from "../../../panel/lib/storeLabels";
import { STORE_HREF, storeItemHref } from "../../../panel/shell/model";
import { PageHeader } from "../../../panel/shell/PageHeader";
import { discountValueText } from "../../../panel/store/discounts/DiscountEditor";
import { DISCOUNT_LIST, discountStatusOf, type DiscountTab } from "../../../panel/store/discounts/list";
import { storeCurrency } from "../../../panel/store/discounts/load";
import { ListError, StoreNoAccess, StoreNotSetUp, storeErrorState } from "../../../panel/store/StoreStates";
import "../../../panel/store/discounts/discounts.css";

const T = texts({
    tr: {
        title: "İndirimler",
        subtitle: "Müşterinin ödemede yazdığı kodlar ve sepette kendiliğinden uygulanan indirimler.",
        add: "İndirim oluştur",
        search: "İndirim adı ya da kodu ara",
        tabs: "İndirim durumu",
        how: "Uygulanış",
        code: "Kodla",
        name: "İndirim",
        method: "Uygulanış",
        value: "Değer",
        dates: "Tarihler",
        used: "Kullanım",
        status: "Durum",
        from: (date: string) => `${date} başlar`,
        until: (date: string) => `${date} biter`,
        always: "Süresiz",
        empty: { active: "Etkin indirim yok", scheduled: "Zamanlanmış indirim yok", inactive: "Etkin olmayan indirim yok" } satisfies Record<DiscountTab, string>,
        emptyText: {
            active: "Kodla ya da sepette kendiliğinden uygulanan bir indirim oluşturun.",
            scheduled: "Başlangıç tarihi ileride olan indirimler burada görünür.",
            inactive: "Kapatılan, süresi biten ya da kullanım sınırına ulaşan indirimler burada görünür.",
        } satisfies Record<DiscountTab, string>,
        noMatch: "Bu aramaya ya da süzgece uyan indirim yok.",
    },
    en: {
        title: "Discounts",
        subtitle: "Codes customers type at checkout and discounts that apply in the cart by themselves.",
        add: "Create discount",
        search: "Search discount name or code",
        tabs: "Discount status",
        how: "How it applies",
        code: "With a code",
        name: "Discount",
        method: "Applies",
        value: "Value",
        dates: "Dates",
        used: "Used",
        status: "Status",
        from: (date: string) => `Starts ${date}`,
        until: (date: string) => `Ends ${date}`,
        always: "No end date",
        empty: { active: "No active discounts", scheduled: "No scheduled discounts", inactive: "No inactive discounts" } satisfies Record<DiscountTab, string>,
        emptyText: {
            active: "Create a discount that applies with a code or automatically in the cart.",
            scheduled: "Discounts whose start date is still ahead show up here.",
            inactive: "Discounts that are turned off, have ended or reached their usage limit show up here.",
        } satisfies Record<DiscountTab, string>,
        noMatch: "No discounts match this search or filter.",
    },
});

export const metadata: Metadata = { title: T.title };

const BASE = STORE_HREF.discounts;

/** "22 Ara 2026 – 1 Oca 2027", tek uç ya da "Süresiz" */
const datesOf = (discount: StoreDiscount): string => {
    const start = storeDate(discount.startsAt);
    const end = storeDate(discount.endsAt);
    if (start && end) return `${start} – ${end}`;
    if (start) return T.from(start);
    if (end) return T.until(end);
    return T.always;
};

export default async function DiscountsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
    const access = await storeAccess();
    if (!storeAllows(access, "discounts")) return <StoreNoAccess area="discounts" />;
    const summary = await storeSummary();
    if (summary && !summary.setUp) return <StoreNotSetUp />;
    const { perafly } = await requireSession();
    const search = await searchParams;
    const state = parseList(search, DISCOUNT_LIST);
    const tab = discountStatusOf(state);
    // API sıralamaz (`sort` yok); sekmesiz adres "Etkin"dir
    const { sort: _sort, ...rest } = queryOf(state);
    const query = { ...rest, status: tab } as StoreDiscountQuery;
    let page: StoreList<StoreDiscount>;
    try {
        page = await perafly.store.admin.discounts.list(query);
    } catch (error) {
        const shown = storeErrorState(error, BASE, "discounts");
        if (shown) return shown;
        throw error;
    }
    const labels = storeLabels(UI_LANG);
    const mayWrite = storeAllows(access, "discounts", "write");
    const currency = await storeCurrency();
    const filtered = Boolean(state.q) || state.filters.automatic !== undefined;

    return (
        <>
            <PageHeader
                title={T.title}
                subtitle={T.subtitle}
                actions={
                    mayWrite ? (
                        <LinkButton href={STORE_HREF.newDiscount} variant="dark">
                            {T.add}
                        </LinkButton>
                    ) : undefined
                }
            />
            <ListError search={search} />
            <CountTabs
                base={BASE}
                state={state}
                spec={DISCOUNT_LIST}
                name="status"
                label={T.tabs}
                tabs={[
                    { value: "", label: labels.discountStatus.active, ...(summary ? { count: summary.discounts.active } : {}) },
                    { value: "scheduled", label: labels.discountStatus.scheduled },
                    { value: "inactive", label: labels.discountStatus.inactive },
                ]}
            />
            <ListToolbar base={BASE} state={state} spec={DISCOUNT_LIST} placeholder={T.search}>
                <FilterPanel
                    base={BASE}
                    state={state}
                    spec={DISCOUNT_LIST}
                    except={["status"]}
                    groups={[
                        {
                            name: "automatic",
                            label: T.how,
                            options: [
                                { value: "false", label: T.code },
                                { value: "true", label: labels.automatic },
                            ],
                        },
                    ]}
                />
            </ListToolbar>
            <DataTable
                label={T.title}
                columns={[
                    { key: "name", label: T.name },
                    { key: "method", label: T.method },
                    { key: "value", label: T.value, end: true },
                    { key: "dates", label: T.dates, narrow: true },
                    { key: "used", label: T.used, end: true, narrow: true },
                    { key: "status", label: T.status },
                ]}
                rows={page.data.map((discount) => ({
                    id: discount.id,
                    name: discount.name,
                    href: storeItemHref("discount", discount.id),
                    cells: [
                        <span key="name" className="pfsd-cell-name">
                            <span>{discount.name}</span>
                            {discount.code ? <span className="pfsd-cell-code">{discount.code}</span> : null}
                        </span>,
                        <span key="method" className="pfc-status">
                            {discount.automatic ? labels.automatic : T.code}
                        </span>,
                        <span key="value" className="pfsd-cell-name">
                            <span>{discountValueText(discount, currency)}</span>
                            {discount.kind === "free_shipping" ? null : <span className="pfsd-cell-sub">{labelOf(labels.discountKind, discount.kind)}</span>}
                        </span>,
                        datesOf(discount),
                        discount.usageLimit !== null ? `${formatNumber(discount.usedCount)} / ${formatNumber(discount.usageLimit)}` : formatNumber(discount.usedCount),
                        <StoreChip key="status" kind="discountStatus" value={discount.status} />,
                    ],
                }))}
                empty={
                    <div className="pfc-empty">
                        <p className="pfc-empty-title">{filtered ? T.noMatch : T.empty[tab]}</p>
                        {filtered ? null : <p className="pfc-empty-text">{T.emptyText[tab]}</p>}
                        {!filtered && mayWrite && tab === "active" ? (
                            <div className="pfc-empty-action">
                                <LinkButton href={STORE_HREF.newDiscount} variant="dark">
                                    {T.add}
                                </LinkButton>
                            </div>
                        ) : null}
                    </div>
                }
            />
            <Pager base={BASE} state={state} spec={DISCOUNT_LIST} total={page.total} shown={page.data.length} />
        </>
    );
}
