/*
 * Bir siparişin sayfası (`/admin/store/orders/[order]`, tam ekran). Baş satırında sipariş numarası, tarihi, ödeme,
 * gönderim ve ilgi çipleri, sağda "Kargoya ver" ve "Diğer" menüsü (iade, iptal). Kartlar: ürünler (satır başına
 * gönderilen, iptal edilen, stoğa dönen adet), gönderimler (kargo ve takip), ödeme (toplamlar, alınan, iade edilen,
 * bekleyen iade, iadeler), müşteri, teslimat ve adresler, müşterinin notu ve ek alanları, zaman çizelgesi ve iç not.
 *
 * İşlemler adresle açılan yan paneldedir (`?act=ship|cancel|refund`, ../../../panel/store/orders/OrderSheets.tsx);
 * başarıda işlem `?done=…` ile buraya döner ve ileti sayfanın başında görünür. İade ve ödenmiş siparişin iptali yalnız
 * iade izni olan role gösterilir ve işlem anahtarını sayfa üretir. Bunlar yalnız görünüştür: API izni ve siparişin
 * durumunu denetler (409 `store_order_state`).
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isPeraflyError, type StoreAddress, type StoreOrder } from "@perafly/site";
import { newIdempotencyKey } from "../../../actions/storeShared";
import { Icon } from "../../../editor/icons";
import { Link } from "../../../editor/shell/Link";
import { LinkButton, Notice } from "../../../editor/shell/ui";
import { UI_LANG, formatNumber, texts } from "../../../i18n";
import { EditorCard, EditorSheet } from "../../../panel/components/EditorSheet";
import { StoreChip, StoreChips } from "../../../panel/components/StoreChip";
import { storeSettings } from "../../../panel/lib/load";
import { requireSession } from "../../../panel/lib/session";
import { addressLines, isSitePath, isWebUrl, storeAllows } from "../../../panel/lib/store";
import { storeAccess } from "../../../panel/lib/storeAccess";
import { money, storeDate } from "../../../panel/lib/storeFormat";
import { labelOf, orderChips, storeLabels } from "../../../panel/lib/storeLabels";
import { STORE_HREF, storeItemHref } from "../../../panel/shell/model";
import { CancelSheet, RefundSheet, ShipSheet } from "../../../panel/store/orders/OrderSheets";
import { Timeline } from "../../../panel/store/orders/Timeline";
import { isTrackingUrl, orderActions } from "../../../panel/store/orders/rules";
import { countryName } from "../../../panel/store/settings/countries";
import { StoreNoAccess, storeErrorState } from "../../../panel/store/StoreStates";
import "../../../panel/store/orders/orders.css";

const T = texts({
    tr: {
        order: (number: number) => `Sipariş #${number}`,
        orderTitle: "Sipariş",
        placed: (date: string) => `${date} tarihinde verildi`,
        ship: "Kargoya ver",
        more: "Diğer işlemler",
        refund: "İade et",
        cancel: "Siparişi iptal et",
        done: { shipped: "Ürünler kargoya verildi olarak işaretlendi.", cancelled: "Sipariş iptal edildi.", refunded: "İade isteği gönderildi. Ödeme sağlayıcısı onaylayınca tamamlanır." },
        refundedDone: "İade edildi.",
        attention: {
            oversold: "Ödeme stok tutma süresi bittikten sonra geldi ve bazı ürünler stokta yoktu. Stoğu kontrol edin; gönderemeyeceğiniz ürünleri iade edin.",
            payment_mismatch: "Alınan ödeme sipariş toplamından farklı. Ödemeyi kontrol edin; gerekiyorsa farkı iade edin.",
            refund_failed: "Bir iade gerçekleşmedi. Aşağıdaki iadelere bakın ve yeniden deneyin.",
        } as Record<string, string>,
        attentionOther: "Bu sipariş ilgi bekliyor.",
        pendingRefund: (amount: string) => `${amount} iade ödeme sağlayıcısının onayını bekliyor. Onaylanana dek kargo, yeni iade ya da iptal yapılamaz.`,
        expires: (date: string) => `Ödeme sayfası ${date} tarihine dek açık; o zamana dek ürünler müşteriye ayrılmıştır.`,
        lines: "Ürünler",
        sku: (sku: string) => `Stok kodu ${sku}`,
        each: (price: string, quantity: number) => `${price} × ${formatNumber(quantity)}`,
        shipped: (count: number) => `${formatNumber(count)} gönderildi`,
        cancelledQty: (count: number) => `${formatNumber(count)} iptal`,
        restocked: (count: number) => `${formatNumber(count)} stoğa döndü`,
        service: "Hizmet",
        fulfillments: "Gönderimler",
        shipment: (date: string) => `${date} gönderimi`,
        items: (count: number) => `${formatNumber(count)} ürün`,
        track: "Kargoyu takip et",
        newTab: " (yeni sekmede açılır)",
        payment: "Ödeme",
        subtotal: "Ara toplam",
        discount: "İndirim",
        discountCode: (name: string) => `İndirim (${name})`,
        shipping: "Gönderim",
        shippingNamed: (name: string) => `Gönderim (${name})`,
        tax: "Vergi",
        taxIncluded: "Vergi (fiyatlara dahil)",
        taxIn: (country: string) => `Vergi (${country})`,
        taxIncludedIn: (country: string) => `Vergi (${country}, fiyatlara dahil)`,
        total: "Toplam",
        paid: "Alınan",
        refunded: "İade edilen",
        pending: "Onay bekleyen iade",
        refundable: "İade edilebilir",
        refunds: "İadeler",
        refundBy: (name: string) => `${name} tarafından`,
        testMode: "Deneme ödemesi",
        customer: "Müşteri",
        customerPage: "Müşterinin sayfası",
        email: "E-posta",
        phone: "Telefon",
        marketingYes: "Pazarlama e-postalarına izin verdi",
        marketingNo: "Pazarlama e-postalarına izin vermedi",
        delivery: "Teslimat",
        shippingAddress: "Gönderim adresi",
        billingAddress: "Fatura adresi",
        sameAddress: "Gönderim adresiyle aynı",
        noAddress: "Adres yok",
        notes: "Müşterinin notu ve ek bilgiler",
        customerNote: "Not",
        yes: "Evet",
        no: "Hayır",
        timeline: "Zaman çizelgesi",
    },
    en: {
        order: (number: number) => `Order #${number}`,
        orderTitle: "Order",
        placed: (date: string) => `Placed on ${date}`,
        ship: "Ship items",
        more: "More actions",
        refund: "Refund",
        cancel: "Cancel order",
        done: { shipped: "The items are marked as shipped.", cancelled: "The order was cancelled.", refunded: "The refund was requested. It completes when the payment provider confirms it." },
        refundedDone: "The refund went through.",
        attention: {
            oversold: "The payment arrived after the stock hold ended and some items were out of stock. Check your stock; refund what you can't ship.",
            payment_mismatch: "The amount paid differs from the order total. Check the payment; refund the difference if needed.",
            refund_failed: "A refund didn't go through. Check the refunds below and try again.",
        } as Record<string, string>,
        attentionOther: "This order needs attention.",
        pendingRefund: (amount: string) => `A refund of ${amount} is waiting for the payment provider to confirm it. Until then the order can't be shipped, refunded again or cancelled.`,
        expires: (date: string) => `The payment page stays open until ${date}; until then the items are held for the customer.`,
        lines: "Items",
        sku: (sku: string) => `SKU ${sku}`,
        each: (price: string, quantity: number) => `${price} × ${formatNumber(quantity)}`,
        shipped: (count: number) => `${formatNumber(count)} shipped`,
        cancelledQty: (count: number) => `${formatNumber(count)} cancelled`,
        restocked: (count: number) => `${formatNumber(count)} restocked`,
        service: "Service",
        fulfillments: "Shipments",
        shipment: (date: string) => `Shipped ${date}`,
        items: (count: number) => (count === 1 ? "1 item" : `${formatNumber(count)} items`),
        track: "Track shipment",
        newTab: " (opens in a new tab)",
        payment: "Payment",
        subtotal: "Subtotal",
        discount: "Discount",
        discountCode: (name: string) => `Discount (${name})`,
        shipping: "Shipping",
        shippingNamed: (name: string) => `Shipping (${name})`,
        tax: "Tax",
        taxIncluded: "Tax (included in prices)",
        taxIn: (country: string) => `Tax (${country})`,
        taxIncludedIn: (country: string) => `Tax (${country}, included in prices)`,
        total: "Total",
        paid: "Paid",
        refunded: "Refunded",
        pending: "Refund awaiting confirmation",
        refundable: "Refundable",
        refunds: "Refunds",
        refundBy: (name: string) => `by ${name}`,
        testMode: "Test payment",
        customer: "Customer",
        customerPage: "Customer page",
        email: "Email",
        phone: "Phone",
        marketingYes: "Accepts marketing email",
        marketingNo: "Doesn't accept marketing email",
        delivery: "Delivery",
        shippingAddress: "Shipping address",
        billingAddress: "Billing address",
        sameAddress: "Same as the shipping address",
        noAddress: "No address",
        notes: "Customer's note and extra details",
        customerNote: "Note",
        yes: "Yes",
        no: "No",
        timeline: "Timeline",
    },
});

type Search = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ order: string }>; searchParams: Promise<Search> };

const ACTS = ["ship", "cancel", "refund"] as const;
const DONE = ["shipped", "cancelled", "refunded"] as const;

const one = <V extends string>(value: unknown, allowed: readonly V[]): V | null => (typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as V) : null);

const load = async (id: string): Promise<StoreOrder> => {
    const { perafly } = await requireSession();
    try {
        return await perafly.store.admin.orders.get(id);
    } catch (error) {
        if (isPeraflyError(error) && (error.status === 404 || error.status === 400)) notFound();
        throw error;
    }
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    if (!storeAllows(await storeAccess(), "orders")) return { title: T.orderTitle };
    try {
        return { title: T.order((await load((await params).order)).number) };
    } catch (error) {
        if (isPeraflyError(error)) return { title: T.orderTitle };
        throw error;
    }
}

/** Adresin satırları: ad, sokak, ilçe ve il, ülke */
/** Ödeme adımının ek alanlarının adları (alan adı → müşteriye sorulan ad); okunamazsa boş */
const extraFieldLabels = async (): Promise<Map<string, string>> => {
    try {
        const settings = await storeSettings();
        return new Map(settings.checkout.extraFields.filter((field) => field.label).map((field) => [field.name, field.label]));
    } catch {
        return new Map();
    }
};

function Address({ address }: { address: StoreAddress | null }) {
    if (!address) return <p className="pfso-muted">{T.noAddress}</p>;
    // Ülke kodu değil adı yazılır ("TR" → "Türkiye"); tanınmayan kod olduğu gibi kalır
    const country = address.country ? countryName(address.country, UI_LANG) : "";
    const lines = [address.name ?? "", ...addressLines({ ...address, country })].filter(Boolean);
    return <address className="pfso-address">{lines.join("\n")}</address>;
}

const sameAddress = (a: StoreAddress | null, b: StoreAddress | null): boolean =>
    !a || !b ? a === b : (["name", "line1", "line2", "city", "district", "postalCode", "country"] as const).every((key) => (a[key] ?? "") === (b[key] ?? ""));

/** Ek alanın değeri, okunur: evet/hayır, liste, yazı */
const extraValue = (value: unknown): string =>
    typeof value === "boolean" ? (value ? T.yes : T.no) : Array.isArray(value) ? value.map(String).join(", ") : value === null || value === undefined ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);

const imageOf = (src: string | null): string | null => (src && (isWebUrl(src) || isSitePath(src)) ? src : null);

export default async function OrderPage({ params, searchParams }: Props) {
    const access = await storeAccess();
    if (!storeAllows(access, "orders")) return <StoreNoAccess area="orders" />;
    let order: StoreOrder;
    try {
        order = await load((await params).order);
    } catch (error) {
        const shown = storeErrorState(error, STORE_HREF.orders, "orders");
        if (shown) return shown;
        throw error;
    }
    const search = await searchParams;
    const labels = storeLabels(UI_LANG);
    const href = storeItemHref("order", order.id);
    const mayWrite = storeAllows(access, "orders", "write");
    const actions = orderActions(order, { write: mayWrite, refunds: access.refunds });
    const wanted = one(search.act, ACTS);
    // Panel yalnız işlem bu siparişe ve role uyuyorsa açılır; yoksa adres yok sayılır
    const act = wanted === "ship" && actions.ship ? "ship" : wanted === "cancel" && actions.cancel ? "cancel" : wanted === "refund" && actions.refund ? "refund" : null;
    const done = one(search.done, DONE);
    const title = T.order(order.number);
    const c = order.currency;
    // Verginin hesaplandığı ülke; bu alandan önce açılmış siparişte yoktur
    const taxWhere = order.taxCountry ? countryName(order.taxCountry, UI_LANG) : null;
    const customerHref = order.customer.id && storeAllows(access, "customers") ? storeItemHref("customer", order.customer.id) : null;
    const extra = Object.entries(order.extra ?? {}).filter(([, value]) => extraValue(value) !== "");
    // Ek alanın müşteriye sorulan adı mağaza ayarlarındadır; ayar okunamazsa ya da alan sonradan silindiyse anahtarı yazılır
    const extraLabels = extra.length ? await extraFieldLabels() : new Map<string, string>();
    const secondary = [actions.refund ? { act: "refund", label: T.refund, danger: false } : null, actions.cancel ? { act: "cancel", label: T.cancel, danger: true } : null].filter(
        (entry): entry is { act: string; label: string; danger: boolean } => entry !== null
    );

    const headActions = (
        <span className="pfso-head-actions">
            {actions.ship ? (
                <LinkButton href={`${href}?act=ship`} variant="dark" upper>
                    {T.ship}
                </LinkButton>
            ) : null}
            {secondary.length ? (
                <details className="pfk-drop">
                    <summary className="pfs-btn pfs-btn-outline pfs-btn-square" aria-label={T.more} title={T.more}>
                        <Icon name="more" size={18} />
                    </summary>
                    <div className="pfk-drop-menu pfc-pop">
                        <ul>
                            {secondary.map((entry) => (
                                <li key={entry.act}>
                                    <Link className={entry.danger ? "pfs-menu-item is-danger" : "pfs-menu-item"} href={`${href}?act=${entry.act}`}>
                                        <span className="pfs-menu-label">{entry.label}</span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                </details>
            ) : null}
        </span>
    );

    return (
        <EditorSheet
            label={title}
            title={title}
            subtitle={
                <>
                    {T.placed(storeDate(order.createdAt, true))}{" "}
                    <StoreChips chips={orderChips(order)} />
                </>
            }
            closeHref={STORE_HREF.orders}
            readOnly
            actions={headActions}
        >
            <div className="pfso-notices" aria-live="polite">
                {done ? <Notice kind="ok">{done === "refunded" && order.pendingRefundMinor === 0 ? T.refundedDone : T.done[done]}</Notice> : null}
                {order.needsAttention ? <Notice kind="error">{T.attention[order.needsAttention] ?? T.attentionOther}</Notice> : null}
                {order.pendingRefundMinor > 0 ? <Notice kind="info">{T.pendingRefund(money(order.pendingRefundMinor, c))}</Notice> : null}
                {order.status === "pending_payment" && order.expiresAt ? <Notice kind="info">{T.expires(storeDate(order.expiresAt, true))}</Notice> : null}
            </div>
            <div className="pfc-cards">
                <EditorCard
                    id="o-lines"
                    title={T.lines}
                    action={
                        actions.ship ? (
                            <LinkButton href={`${href}?act=ship`} variant="outline" size="sm">
                                {T.ship}
                            </LinkButton>
                        ) : undefined
                    }
                >
                    <ul className="pfso-lines">
                        {order.lines.map((line) => {
                            const image = imageOf(line.image);
                            const meta = [
                                line.variantLabel,
                                line.sku ? T.sku(line.sku) : null,
                                line.type === "service" ? T.service : null,
                                T.each(money(line.priceMinor, c), line.quantity),
                            ].filter(Boolean);
                            const states = [
                                line.fulfilledQuantity ? T.shipped(line.fulfilledQuantity) : null,
                                line.cancelledQuantity ? T.cancelledQty(line.cancelledQuantity) : null,
                                line.restockedQuantity ? T.restocked(line.restockedQuantity) : null,
                            ].filter(Boolean);
                            return (
                                <li key={line.id} className="pfso-line">
                                    {image ? <img className="pfso-thumb" src={image} alt="" width={48} height={48} loading="lazy" /> : <span className="pfso-thumb" aria-hidden="true" />}
                                    <div>
                                        <p className="pfso-line-title">{line.title}</p>
                                        <p className="pfso-line-meta">{meta.join(" · ")}</p>
                                        {states.length ? <p className="pfso-line-meta">{states.join(" · ")}</p> : null}
                                    </div>
                                    <span className="pfso-line-total">{money(line.totalMinor, c)}</span>
                                </li>
                            );
                        })}
                    </ul>
                </EditorCard>

                {order.fulfillments.length ? (
                    <EditorCard id="o-fulfillments" title={T.fulfillments}>
                        <ul className="pfso-rows">
                            {order.fulfillments.map((fulfillment) => {
                                const count = fulfillment.lines.reduce((sum, entry) => sum + entry.quantity, 0);
                                const tracking = [fulfillment.carrier, fulfillment.trackingNumber].filter(Boolean).join(" · ");
                                return (
                                    <li key={fulfillment.id} className="pfso-row">
                                        <span className="pfso-row-main">
                                            <span>{T.shipment(storeDate(fulfillment.at, true))}</span>
                                            <span className="pfso-muted">{[T.items(count), tracking].filter(Boolean).join(" · ")}</span>
                                        </span>
                                        {fulfillment.trackingUrl && isTrackingUrl(fulfillment.trackingUrl) ? (
                                            <a className="pfso-link" href={fulfillment.trackingUrl} target="_blank" rel="noopener noreferrer">
                                                {T.track}
                                                <span className="pfs-vh">{T.newTab}</span>
                                            </a>
                                        ) : null}
                                    </li>
                                );
                            })}
                        </ul>
                    </EditorCard>
                ) : null}

                <EditorCard id="o-payment" title={T.payment}>
                    <dl className="pfk-facts pfso-sum">
                        <dt>{T.subtotal}</dt>
                        <dd>{money(order.subtotalMinor, c)}</dd>
                        {order.discountMinor ? (
                            <>
                                <dt>{order.discount ? T.discountCode(order.discount.code ?? order.discount.name) : T.discount}</dt>
                                <dd>−{money(order.discountMinor, c)}</dd>
                            </>
                        ) : null}
                        {order.shipping || order.shippingMinor ? (
                            <>
                                <dt>{order.shipping ? T.shippingNamed(order.shipping.name) : T.shipping}</dt>
                                <dd>{money(order.shippingMinor, c)}</dd>
                            </>
                        ) : null}
                        {order.taxMinor ? (
                            <>
                                <dt>{order.taxIncluded ? (taxWhere ? T.taxIncludedIn(taxWhere) : T.taxIncluded) : taxWhere ? T.taxIn(taxWhere) : T.tax}</dt>
                                <dd>{money(order.taxMinor, c)}</dd>
                            </>
                        ) : null}
                        <dt className="is-total is-sep">{T.total}</dt>
                        <dd className="is-total is-sep">{money(order.totalMinor, c)}</dd>
                        {order.paidMinor ? (
                            <>
                                <dt>{T.paid}</dt>
                                <dd>{money(order.paidMinor, c)}</dd>
                            </>
                        ) : null}
                        {order.refundedMinor ? (
                            <>
                                <dt>{T.refunded}</dt>
                                <dd>−{money(order.refundedMinor, c)}</dd>
                            </>
                        ) : null}
                        {order.pendingRefundMinor ? (
                            <>
                                <dt>{T.pending}</dt>
                                <dd>−{money(order.pendingRefundMinor, c)}</dd>
                            </>
                        ) : null}
                        {order.paidMinor && order.refundableMinor !== order.paidMinor ? (
                            <>
                                <dt>{T.refundable}</dt>
                                <dd>{money(order.refundableMinor, c)}</dd>
                            </>
                        ) : null}
                    </dl>
                    {order.payment?.mode === "test" ? <p className="pfso-muted">{T.testMode}</p> : null}
                    {order.refunds.length ? (
                        <>
                            <h3 className="pfso-sub">{T.refunds}</h3>
                            <ul className="pfso-rows">
                                {[...order.refunds].reverse().map((refund) => (
                                    <li key={refund.id} className="pfso-row">
                                        <span className="pfso-row-main">
                                            <span>{money(refund.amountMinor, c)}</span>
                                            <span className="pfso-muted">{[storeDate(refund.at, true), refund.by?.name ? T.refundBy(refund.by.name) : null, refund.reason].filter(Boolean).join(" · ")}</span>
                                        </span>
                                        <StoreChip kind="refundStatus" value={refund.status} />
                                    </li>
                                ))}
                            </ul>
                        </>
                    ) : null}
                </EditorCard>

                <EditorCard
                    id="o-customer"
                    title={T.customer}
                    action={
                        customerHref ? (
                            <Link className="pfso-link" href={customerHref}>
                                {T.customerPage}
                            </Link>
                        ) : undefined
                    }
                >
                    <dl className="pfk-facts">
                        <dt>{T.customer}</dt>
                        <dd>{order.customer.name || "—"}</dd>
                        <dt>{T.email}</dt>
                        <dd>
                            <a className="pfso-link" href={`mailto:${order.customer.email}`}>
                                {order.customer.email}
                            </a>
                        </dd>
                        {order.customer.phone ? (
                            <>
                                <dt>{T.phone}</dt>
                                <dd>
                                    <a className="pfso-link" href={`tel:${order.customer.phone.replace(/[^+\d]/g, "")}`}>
                                        {order.customer.phone}
                                    </a>
                                </dd>
                            </>
                        ) : null}
                    </dl>
                    <p className="pfso-muted">{order.acceptsMarketing ? T.marketingYes : T.marketingNo}</p>
                </EditorCard>

                <EditorCard id="o-delivery" title={T.delivery}>
                    <dl className="pfk-facts">
                        {order.shipping ? (
                            <>
                                <dt>{labelOf(labels.deliveryMethod, order.shipping.method)}</dt>
                                <dd>{order.shipping.name}</dd>
                            </>
                        ) : null}
                        {order.shipping?.method !== "pickup" ? (
                            <>
                                <dt>{T.shippingAddress}</dt>
                                <dd>
                                    <Address address={order.shippingAddress} />
                                </dd>
                            </>
                        ) : null}
                        <dt>{T.billingAddress}</dt>
                        <dd>{order.shippingAddress && sameAddress(order.shippingAddress, order.billingAddress) ? T.sameAddress : <Address address={order.billingAddress} />}</dd>
                    </dl>
                </EditorCard>

                {order.note || extra.length ? (
                    <EditorCard id="o-notes" title={T.notes}>
                        <dl className="pfk-facts">
                            {order.note ? (
                                <>
                                    <dt>{T.customerNote}</dt>
                                    <dd className="pfso-address">{order.note}</dd>
                                </>
                            ) : null}
                            {extra.map(([name, value]) => (
                                <div key={name} style={{ display: "contents" }}>
                                    <dt>{extraLabels.get(name) ?? name}</dt>
                                    <dd>{extraValue(value)}</dd>
                                </div>
                            ))}
                        </dl>
                    </EditorCard>
                ) : null}

                <EditorCard id="o-timeline" title={T.timeline}>
                    <Timeline order={order} mayWrite={mayWrite} />
                </EditorCard>
            </div>

            {act === "ship" ? <ShipSheet order={order} closeHref={href} /> : null}
            {act === "cancel" && actions.cancel ? <CancelSheet order={order} kind={actions.cancel} idempotencyKey={newIdempotencyKey()} closeHref={href} /> : null}
            {act === "refund" ? <RefundSheet order={order} idempotencyKey={newIdempotencyKey()} closeHref={href} /> : null}
        </EditorSheet>
    );
}
