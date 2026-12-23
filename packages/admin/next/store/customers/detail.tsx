/*
 * Bir müşterinin sayfası (`/admin/store/customers/[customer]`, tam ekran). Müşteri ödenmiş siparişi olan kişidir; site
 * kullanıcısı değildir. Üstte sayılar (sipariş, harcama, son sipariş, ilk sipariş); kartlar: iletişim ve e-posta izni,
 * etiketler, iç not, siparişleri (son 10; "Tüm siparişleri" sipariş listesini bu müşteriyle süzer).
 *
 * Müşterileri değiştirebilen rolde iletişim, etiketler, not ve izin tek formdur; "Kaydet" baş satırdadır ve yalnız
 * değişiklik varken açıktır. Salt okuyan rolde aynı bilgiler yazı olarak görünür. Siparişler kartı sipariş okuma izni
 * ister. Sipariş sayısı ve harcama salt okunurdur (API hesaplar).
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isPeraflyError, type StoreCustomer, type StoreList, type StoreOrder } from "@perafly/site";
import { updateCustomer } from "../../../actions/storeOrders";
import { Link } from "../../../editor/shell/Link";
import { Notice } from "../../../editor/shell/ui";
import { formatNumber, texts } from "../../../i18n";
import { ActionForm, Input, SubmitButton } from "../../../panel/components/ActionForm";
import { EditorCard, EditorSheet } from "../../../panel/components/EditorSheet";
import { StoreChips } from "../../../panel/components/StoreChip";
import { orderChips } from "../../../panel/lib/storeLabels";
import { TagInput } from "../../../panel/components/StoreInputs";
import { messageOf } from "../../../panel/lib/errors";
import { listHref, parseList } from "../../../panel/lib/listState";
import { requireSession } from "../../../panel/lib/session";
import { storeAllows } from "../../../panel/lib/store";
import { storeAccess, storeSummary } from "../../../panel/lib/storeAccess";
import { money, storeDate } from "../../../panel/lib/storeFormat";
import { STORE_HREF, storeItemHref } from "../../../panel/shell/model";
import { ORDER_LIST } from "../../../panel/store/orders/list";
import { CheckBox, TextArea } from "../../../panel/store/orders/Fields";
import { StoreNoAccess, storeErrorState } from "../../../panel/store/StoreStates";
import "../../../panel/store/orders/orders.css";

const T = texts({
    tr: {
        customer: "Müşteri",
        stats: "Özet",
        orders: "Sipariş",
        spent: "Harcama",
        lastOrder: "Son sipariş",
        since: "Müşteri olduğu tarih",
        contact: "İletişim",
        name: "Ad",
        email: "E-posta",
        emailHint: "E-posta siparişlerden gelir ve burada değiştirilemez.",
        phone: "Telefon",
        marketing: "Pazarlama e-postalarına izin veriyor",
        marketingHint: "Yalnız müşterinin izniyle işaretleyin.",
        marketingYes: "Pazarlama e-postalarına izin verdi",
        marketingNo: "Pazarlama e-postalarına izin vermedi",
        tags: "Etiketler",
        tagsHint: "Müşterileri gruplamak için; yalnız panelde görünür.",
        noTags: "Etiket yok",
        note: "Not",
        noteHint: "Yalnız panelde görünür; müşteri görmez.",
        noNote: "Not yok",
        save: "Kaydet",
        orderList: "Siparişleri",
        allOrders: "Tüm siparişleri",
        noOrders: "Bu müşterinin ödenmiş siparişi yok.",
        number: (number: number) => `#${number}`,
    },
    en: {
        customer: "Customer",
        stats: "Summary",
        orders: "Orders",
        spent: "Spent",
        lastOrder: "Last order",
        since: "Customer since",
        contact: "Contact",
        name: "Name",
        email: "Email",
        emailHint: "The email comes from the orders and can't be changed here.",
        phone: "Phone",
        marketing: "Accepts marketing email",
        marketingHint: "Only tick this with the customer's consent.",
        marketingYes: "Accepts marketing email",
        marketingNo: "Doesn't accept marketing email",
        tags: "Tags",
        tagsHint: "To group customers; only shown in the panel.",
        noTags: "No tags",
        note: "Note",
        noteHint: "Only shown in the panel; the customer never sees it.",
        noNote: "No note",
        save: "Save",
        orderList: "Orders",
        allOrders: "All orders",
        noOrders: "This customer has no paid orders.",
        number: (number: number) => `#${number}`,
    },
});

type Props = { params: Promise<{ customer: string }> };

const FORM = "customer-form";
const RECENT = 10;

const load = async (id: string): Promise<StoreCustomer> => {
    const { perafly } = await requireSession();
    try {
        return await perafly.store.admin.customers.get(id);
    } catch (error) {
        if (isPeraflyError(error) && (error.status === 404 || error.status === 400)) notFound();
        throw error;
    }
};

/** Müşterinin son siparişleri; okunamazsa hatanın kodu (kart cümleyi gösterir, sayfa açık kalır) */
const recentOrders = async (customer: string): Promise<StoreList<StoreOrder> | { error: string }> => {
    const { perafly } = await requireSession();
    try {
        return await perafly.store.admin.orders.list({ customer, view: "all", sort: "-created", limit: RECENT });
    } catch (error) {
        if (isPeraflyError(error)) return { error: error.code };
        throw error;
    }
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    if (!storeAllows(await storeAccess(), "customers")) return { title: T.customer };
    try {
        const customer = await load((await params).customer);
        return { title: customer.name || customer.email };
    } catch (error) {
        if (isPeraflyError(error)) return { title: T.customer };
        throw error;
    }
}

export default async function CustomerPage({ params }: Props) {
    const access = await storeAccess();
    if (!storeAllows(access, "customers")) return <StoreNoAccess area="customers" />;
    let customer: StoreCustomer;
    try {
        customer = await load((await params).customer);
    } catch (error) {
        const shown = storeErrorState(error, STORE_HREF.customers, "customers");
        if (shown) return shown;
        throw error;
    }
    const mayWrite = storeAllows(access, "customers", "write");
    const mayOrders = storeAllows(access, "orders");
    const [summary, orders] = await Promise.all([storeSummary(), mayOrders ? recentOrders(customer.id) : Promise.resolve(null)]);
    const currency = summary?.currency ?? "";
    const title = customer.name || customer.email;
    const allOrders = listHref(STORE_HREF.orders, parseList({}, ORDER_LIST), ORDER_LIST, { filters: { customer: [customer.id] } });

    const contact = mayWrite ? (
        <>
            <Input label={T.name} name="name" defaultValue={customer.name} maxLength={200} autoComplete="off" />
            <Input label={T.email} name="emailShown" defaultValue={customer.email} readOnly hint={T.emailHint} />
            <Input label={T.phone} name="phone" type="tel" defaultValue={customer.phone ?? ""} maxLength={40} autoComplete="off" />
            <CheckBox name="acceptsMarketing" label={T.marketing} defaultChecked={customer.acceptsMarketing} hint={T.marketingHint} />
        </>
    ) : (
        <>
            <dl className="pfk-facts">
                <dt>{T.name}</dt>
                <dd>{customer.name || "—"}</dd>
                <dt>{T.email}</dt>
                <dd>
                    <a className="pfso-link" href={`mailto:${customer.email}`}>
                        {customer.email}
                    </a>
                </dd>
                {customer.phone ? (
                    <>
                        <dt>{T.phone}</dt>
                        <dd>{customer.phone}</dd>
                    </>
                ) : null}
            </dl>
            <p className="pfso-muted">{customer.acceptsMarketing ? T.marketingYes : T.marketingNo}</p>
        </>
    );

    const cards = (
        <div className="pfc-cards">
            <EditorCard id="c-contact" title={T.contact}>
                {contact}
            </EditorCard>
            <EditorCard id="c-tags" title={T.tags}>
                {mayWrite ? <TagInput name="tags" label={T.tags} hint={T.tagsHint} defaultTags={customer.tags} /> : <p className="pfso-text">{customer.tags.length ? customer.tags.join(", ") : T.noTags}</p>}
            </EditorCard>
            <EditorCard id="c-note" title={T.note}>
                {mayWrite ? (
                    <TextArea label={T.note} hideLabel name="note" defaultValue={customer.note ?? ""} maxLength={2000} hint={T.noteHint} />
                ) : (
                    <p className="pfso-address">{customer.note || T.noNote}</p>
                )}
            </EditorCard>
        </div>
    );

    return (
        <EditorSheet
            label={`${T.customer}: ${title}`}
            title={title}
            subtitle={customer.email}
            closeHref={STORE_HREF.customers}
            readOnly={!mayWrite}
            actions={
                mayWrite ? (
                    <SubmitButton form={FORM} whenChanged>
                        {T.save}
                    </SubmitButton>
                ) : undefined
            }
        >
            <ul className="pfk-stats pfso-stats" aria-label={T.stats}>
                <li className="pfk-stat">
                    <span className="pfk-stat-label">{T.orders}</span>
                    <span className="pfk-stat-value">{formatNumber(customer.orderCount)}</span>
                </li>
                <li className="pfk-stat">
                    <span className="pfk-stat-label">{T.spent}</span>
                    <span className="pfk-stat-value">{currency ? money(customer.totalSpentMinor, currency) : "—"}</span>
                </li>
                <li className="pfk-stat">
                    <span className="pfk-stat-label">{T.lastOrder}</span>
                    <span className="pfk-stat-value">{storeDate(customer.lastOrderAt) || "—"}</span>
                </li>
                <li className="pfk-stat">
                    <span className="pfk-stat-label">{T.since}</span>
                    <span className="pfk-stat-value">{storeDate(customer.createdAt) || "—"}</span>
                </li>
            </ul>
            {mayWrite ? (
                <ActionForm id={FORM} action={updateCustomer} track={customer.updatedAt}>
                    <input type="hidden" name="customer" value={customer.id} />
                    {cards}
                </ActionForm>
            ) : (
                cards
            )}
            {orders ? (
                <div className="pfc-cards pfso-more">
                    <EditorCard
                        id="c-orders"
                        title={T.orderList}
                        action={
                            "data" in orders && orders.total > 0 ? (
                                <Link className="pfso-link" href={allOrders}>
                                    {T.allOrders}
                                </Link>
                            ) : undefined
                        }
                    >
                        {"error" in orders ? (
                            <Notice kind="error">{messageOf(orders.error)}</Notice>
                        ) : orders.data.length ? (
                            <ul className="pfso-rows">
                                {orders.data.map((order) => (
                                    <li key={order.id} className="pfso-row">
                                        <span className="pfso-row-main">
                                            <Link className="pfso-link" href={storeItemHref("order", order.id)}>
                                                {T.number(order.number)}
                                            </Link>
                                            <span className="pfso-muted">{storeDate(order.createdAt)}</span>
                                        </span>
                                        <StoreChips chips={orderChips(order)} />
                                        <span className="pfso-line-total">{money(order.totalMinor, order.currency)}</span>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="pfso-muted">{T.noOrders}</p>
                        )}
                    </EditorCard>
                </div>
            ) : null}
        </EditorSheet>
    );
}
