/*
 * Mağazanın ana sayfası (`/admin/store`): kurulmamışsa kurulum, kuruluysa bugünün işleri (gönderilecek, ödeme bekleyen,
 * dikkat isteyen siparişler), satış sayıları, ürünlerin stok durumu ve kurulum listesi. Sayılar tek bir özetten gelir
 * (`getStoreSummary`); her kutu rolün açabildiği listeye götürür.
 */
import type { Metadata } from "next";
import { Icon } from "../../editor/icons";
import { Link } from "../../editor/shell/Link";
import { LinkButton } from "../../editor/shell/ui";
import { UI_LANG, formatNumber, texts } from "../../i18n";
import { setupStore } from "../../actions/storeSettings";
import { ActionForm, SubmitButton } from "../../panel/components/ActionForm";
import { storeAllows } from "../../panel/lib/store";
import { storeAccess, storeSummary } from "../../panel/lib/storeAccess";
import { money } from "../../panel/lib/storeFormat";
import { storeLabels } from "../../panel/lib/storeLabels";
import { STORE_HREF, storeSettingsPage } from "../../panel/shell/model";
import { PageHeader } from "../../panel/shell/PageHeader";
import { StoreNoAccess } from "../../panel/store/StoreStates";
import "../../panel/styles/kit.css";

const T = texts({
    tr: {
        title: "Mağaza",
        subtitle: "Ürünleriniz, siparişleriniz ve satışlarınız.",
        setUpTitle: "Mağazanızı kurun",
        setUpText: "Kurulum varsayılan ayarları ve mağaza yöneticisi rolünü oluşturur. Sonra ürün ekler, ödemeleri bağlar ve gönderimi ayarlarsınız.",
        setUp: "Mağazayı kur",
        askAdmin: "Mağazayı kurmak için mağaza ayarları izni gerekir. Sitenin yöneticisine başvurun.",
        unavailable: "Mağazanın sayıları şu an okunamadı. Sayfayı biraz sonra yenileyin.",
        today: "Bugün",
        last30: "Son 30 gün",
        orders: (count: number) => `${formatNumber(count)} sipariş`,
        toFulfill: "Gönderilecek",
        pending: "Ödeme bekleyen",
        attention: "Dikkat isteyen",
        products: "Ürünler",
        addProduct: "Ürün ekle",
        productsNote: (shown: number, hidden: number) => `${formatNumber(shown)} yayında, ${formatNumber(hidden)} gizli`,
        lowStock: "Stoku azalan",
        outOfStock: "Stokta yok",
        limit: (limit: number) => `Paketinizde en çok ${formatNumber(limit)} ürün`,
        discounts: "Etkin indirimler",
        customers: "Müşteriler",
        payments: "Ödemeler",
        paymentsOn: "Bağlı",
        paymentsTest: "Deneme modu",
        paymentsOff: "Bağlı değil",
        checklist: "Mağazanızı hazırlayın",
        work: "Yapılacaklar",
        sales: "Satışlar",
        catalog: "Katalog",
    },
    en: {
        title: "Store",
        subtitle: "Your products, orders and sales.",
        setUpTitle: "Set up your store",
        setUpText: "Setting up creates the default settings and the store manager role. Then you add products, connect payments and set up shipping.",
        setUp: "Set up store",
        askAdmin: "Setting up the store needs the store settings permission. Contact the site's administrator.",
        unavailable: "The store's figures couldn't be read right now. Reload the page in a moment.",
        today: "Today",
        last30: "Last 30 days",
        orders: (count: number) => (count === 1 ? "1 order" : `${formatNumber(count)} orders`),
        toFulfill: "To ship",
        pending: "Awaiting payment",
        attention: "Needs attention",
        products: "Products",
        addProduct: "Add product",
        productsNote: (shown: number, hidden: number) => `${formatNumber(shown)} public, ${formatNumber(hidden)} hidden`,
        lowStock: "Low stock",
        outOfStock: "Out of stock",
        limit: (limit: number) => `Your plan allows up to ${formatNumber(limit)} products`,
        discounts: "Active discounts",
        customers: "Customers",
        payments: "Payments",
        paymentsOn: "Connected",
        paymentsTest: "Test mode",
        paymentsOff: "Not connected",
        checklist: "Get your store ready",
        work: "To do",
        sales: "Sales",
        catalog: "Catalogue",
    },
});

export const metadata: Metadata = { title: T.title };

/**
 * Siparişler ve ürünler listesinin süzgeçli adresleri. Adlar listelerin tanımlarıyla aynıdır (`view`, `stock`:
 * ../../panel/store/orders/list.ts, ../../panel/store/products/list.ts); değerler sözleşmenindir.
 */
const ordersIn = (view: string) => `${STORE_HREF.orders}?view=${encodeURIComponent(view)}`;
const productsIn = (stock: string) => `${STORE_HREF.products}?stock=${encodeURIComponent(stock)}`;

function Stat({ label, value, note, href }: { label: string; value: string; note?: string; href?: string | null }) {
    const body = (
        <>
            <span className="pfk-stat-label">{label}</span>
            <span className="pfk-stat-value">{value}</span>
            {note ? <span className="pfk-stat-note">{note}</span> : null}
        </>
    );
    return <li>{href ? <Link className="pfk-stat" href={href}>{body}</Link> : <div className="pfk-stat">{body}</div>}</li>;
}

export default async function StoreHome() {
    const access = await storeAccess();
    if (!access.any) return <StoreNoAccess />;
    const summary = await storeSummary();
    const labels = storeLabels(UI_LANG);

    if (!summary) {
        return (
            <>
                <PageHeader title={T.title} subtitle={T.subtitle} />
                <p className="pfk-placeholder">{T.unavailable}</p>
            </>
        );
    }

    if (!summary.setUp) {
        return (
            <>
                <PageHeader title={T.title} subtitle={T.subtitle} />
                <div className="pfc-state">
                    <div className="pfs-empty">
                        <span className="pfs-empty-icon">
                            <Icon name="card" size={18} />
                        </span>
                        <h2 className="pfs-empty-title">{T.setUpTitle}</h2>
                        <p className="pfs-empty-text">{access.settings ? T.setUpText : T.askAdmin}</p>
                        {access.settings ? (
                            <ActionForm action={setupStore} className="pfs-empty-action">
                                <SubmitButton>{T.setUp}</SubmitButton>
                            </ActionForm>
                        ) : null}
                    </div>
                </div>
            </>
        );
    }

    const currency = summary.currency;
    const orders = storeAllows(access, "orders");
    const products = storeAllows(access, "products");
    const checkHref = {
        product: products ? STORE_HREF.newProduct : null,
        payments: access.settings ? storeSettingsPage("payments", UI_LANG).href : null,
        shipping: access.settings ? storeSettingsPage("shipping", UI_LANG).href : null,
        policies: access.settings ? storeSettingsPage("checkout", UI_LANG).href : null,
    } as const;
    const open = summary.checklist.filter((item) => !item.done).length;
    // The plan's product limit is worth the line only when it is close; otherwise how many are on sale says more
    const nearLimit = summary.products.limit !== null && summary.products.total >= summary.products.limit * 0.8;

    return (
        <>
            <PageHeader
                title={T.title}
                subtitle={T.subtitle}
                actions={
                    products ? (
                        <LinkButton href={STORE_HREF.newProduct} variant="dark">
                            {T.addProduct}
                        </LinkButton>
                    ) : undefined
                }
            />

            {open ? (
                <>
                    <h2 className="pfk-section-title">{T.checklist}</h2>
                    <ul className="pfk-checklist">
                        {summary.checklist.map((item) => {
                            const href = item.done ? null : checkHref[item.key];
                            const body = (
                                <>
                                    <span className="pfk-check-mark">{item.done ? <Icon name="check" size={14} /> : null}</span>
                                    <span className="pfk-check-text">
                                        <span className="pfk-check-title">{labels.checklist[item.key]}</span>
                                        {item.done ? null : <span className="pfk-check-desc">{labels.checklistText[item.key]}</span>}
                                    </span>
                                    {href ? <Icon name="chevron" size={16} /> : null}
                                </>
                            );
                            return (
                                <li key={item.key}>
                                    {href ? (
                                        <Link className="pfk-check-row" href={href}>
                                            {body}
                                        </Link>
                                    ) : (
                                        <div className={item.done ? "pfk-check-row is-done" : "pfk-check-row"}>{body}</div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </>
            ) : null}

            {orders ? (
                <>
                    <h2 className="pfk-section-title">{T.work}</h2>
                    <ul className="pfk-stats">
                        <Stat label={T.toFulfill} value={formatNumber(summary.orders.toFulfill)} href={ordersIn("unfulfilled")} />
                        <Stat label={T.pending} value={formatNumber(summary.orders.pendingPayment)} href={ordersIn("pending")} />
                        <Stat label={T.attention} value={formatNumber(summary.orders.needsAttention)} href={`${STORE_HREF.orders}?attention=true`} />
                    </ul>
                    <h2 className="pfk-section-title">{T.sales}</h2>
                    <ul className="pfk-stats">
                        <Stat label={T.today} value={money(summary.orders.today.totalMinor, currency)} note={T.orders(summary.orders.today.count)} />
                        <Stat label={T.last30} value={money(summary.orders.last30Days.totalMinor, currency)} note={T.orders(summary.orders.last30Days.count)} />
                        {storeAllows(access, "customers") ? <Stat label={T.customers} value={formatNumber(summary.customers.total)} href={STORE_HREF.customers} /> : null}
                    </ul>
                </>
            ) : null}

            <h2 className="pfk-section-title">{T.catalog}</h2>
            <ul className="pfk-stats">
                {products ? (
                    <>
                        <Stat
                            label={T.products}
                            value={formatNumber(summary.products.total)}
                            note={nearLimit ? T.limit(summary.products.limit ?? 0) : T.productsNote(summary.products.public, summary.products.hidden)}
                            href={STORE_HREF.products}
                        />
                        <Stat label={T.lowStock} value={formatNumber(summary.products.lowStock)} href={productsIn("low")} />
                        <Stat label={T.outOfStock} value={formatNumber(summary.products.outOfStock)} href={productsIn("out")} />
                    </>
                ) : null}
                {storeAllows(access, "discounts") ? <Stat label={T.discounts} value={formatNumber(summary.discounts.active)} href={STORE_HREF.discounts} /> : null}
                <Stat
                    label={T.payments}
                    value={summary.payments.connected ? T.paymentsOn : T.paymentsOff}
                    note={summary.payments.connected && summary.payments.mode === "test" ? T.paymentsTest : undefined}
                    href={access.settings ? storeSettingsPage("payments", UI_LANG).href : null}
                />
            </ul>
        </>
    );
}
