/*
 * Mağaza siparişinin özeti (backend docs/API.md §24): kayıt düzenleyicisinde kartların üstündeki salt okunur kart
 * (../../next/panel/record.tsx). Satırlar (ürün × adet, birim fiyat, tutar), ara toplam, indirim, kargo ve toplam;
 * müşteri ve teslimat adresi; durum, ödeme ve kargo tarihleri; kargoya verildiyse takip bilgisi.
 *
 * Yalnız ilk mağaza sürümünün `orders` koleksiyonundaki kaydı gösterir ve işlem sunmaz. Mağaza kurulduysa sayfa
 * mağazanın siparişine yönlenir (record.tsx); kurulmadıysa kargo API'de yapılamaz (409 `store_not_set_up`, §24.11):
 * sipariş işleri mağazanın sipariş sayfasındadır (../../next/store/orders/detail.tsx).
 *
 * Bu alanlar ödeme anında yazılır ve formda gösterilmez (../lib/store.ts `ORDER_SYSTEM_FIELDS`): özet onların tek
 * yeridir. Tutarlar siparişin kendi para birimiyle, arayüzün yerel ayarıyla yazılır (`formatMoney`). Kart kaydın formunun
 * dışındadır.
 */
import { formatMoney, type Fields } from "@perafly/site";
import { UI_LANG, UI_LOCALE, formatNumber, texts } from "../../i18n";
import { dateLabel } from "../lib/fields";
import { addressLines, amount, isOrderStatus, isWebUrl, orderCustomer, orderLines, type OrderStatusValue } from "../lib/store";
import { countryName } from "./settings/countries";
import "../styles/store.css";

const T = texts({
    tr: {
        order: "Sipariş",
        placed: "Sipariş tarihi",
        paidAt: "Ödendi",
        fulfilledAt: "Kargoya verildi",
        product: "Ürün",
        quantity: "Adet",
        unitPrice: "Birim fiyat",
        lineTotal: "Tutar",
        sku: (sku: string) => `Stok kodu: ${sku}`,
        noLines: "Siparişte ürün satırı yok.",
        subtotal: "Ara toplam",
        discount: "İndirim",
        discountCode: (code: string) => `İndirim (${code})`,
        shipping: "Kargo",
        free: "Ücretsiz",
        total: "Toplam",
        customer: "Müşteri",
        address: "Teslimat adresi",
        none: "Yok",
        tracking: "Kargo",
        carrier: "Kargo şirketi",
        trackingNumber: "Takip numarası",
        trackingUrl: "Takip adresi",
        track: "Kargoyu takip et",
        newTab: " (yeni sekmede açılır)",
    },
    en: {
        order: "Order",
        placed: "Placed",
        paidAt: "Paid",
        fulfilledAt: "Shipped",
        product: "Product",
        quantity: "Qty",
        unitPrice: "Unit price",
        lineTotal: "Amount",
        sku: (sku: string) => `SKU: ${sku}`,
        noLines: "The order has no product lines.",
        subtotal: "Subtotal",
        discount: "Discount",
        discountCode: (code: string) => `Discount (${code})`,
        shipping: "Shipping",
        free: "Free",
        total: "Total",
        customer: "Customer",
        address: "Shipping address",
        none: "None",
        tracking: "Shipping",
        carrier: "Carrier",
        trackingNumber: "Tracking number",
        trackingUrl: "Tracking URL",
        track: "Track the shipment",
        newTab: " (opens in a new tab)",
    },
});

/** Siparişin durumunun adı (API'nin değeri → arayüzün dili) */
export const ORDER_STATUS_LABEL: Record<OrderStatusValue, string> = texts<Record<OrderStatusValue, string>>({
    tr: { pending_payment: "Ödeme bekleniyor", paid: "Ödendi", fulfilled: "Kargoya verildi", cancelled: "İptal edildi", expired: "Süresi doldu", refunded: "İade edildi" },
    en: { pending_payment: "Awaiting payment", paid: "Paid", fulfilled: "Shipped", cancelled: "Cancelled", expired: "Expired", refunded: "Refunded" },
});

/** Durum çipi: ödendi mavi, kargoya verildi yeşil, iade kırmızı, ötekiler gri. Bilinmeyen değer olduğu gibi yazılır */
export function OrderStatusChip({ status }: { status: unknown }) {
    if (isOrderStatus(status)) return <span className={`pfc-status pfo-status-${status}`}>{ORDER_STATUS_LABEL[status]}</span>;
    return typeof status === "string" && status.trim() ? <span className="pfc-status">{status}</span> : null;
}

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** Adresin ülkesi kodla saklanır ("TR"): yeni sipariş sayfasındaki gibi adıyla yazılır. Kod değilse olduğu gibi kalır */
const withCountryName = (address: unknown): unknown => {
    if (!address || typeof address !== "object" || Array.isArray(address)) return address;
    const country = text((address as Record<string, unknown>).country);
    return /^[A-Za-z]{2}$/.test(country) ? { ...address, country: countryName(country.toUpperCase(), UI_LANG) } : address;
};

/** E-posta bağlantısı yalnız adrese benzeyen değerde; telefon bağlantısı yalnız rakam, boşluk, +, - ve parantezde */
const mailHref = (email: string): string | null => (/^[^\s@]+@[^\s@]+$/.test(email) ? `mailto:${email}` : null);
const telHref = (phone: string): string | null => (/^\+?[\d\s()-]{3,40}$/.test(phone) ? `tel:${phone.replace(/[^\d+]/g, "")}` : null);

export function OrderSummary({ record }: { record: Fields & { id: string; createdAt: string } }) {
    const currency = text(record.currency) || "TRY";
    const money = (minor: number): string => formatMoney(minor, currency, UI_LOCALE);
    const lines = orderLines(record.lines);
    const customer = orderCustomer(record.customer, record.email);
    const address = addressLines(withCountryName(record.shippingAddress));
    const discount = amount(record.discountMinor);
    const code = text(record.discountCode);
    const shipping = amount(record.shippingMinor);
    const paidAt = dateLabel(record.paidAt);
    const fulfilledAt = dateLabel(record.fulfilledAt);
    const carrier = text(record.carrier);
    const trackingNumber = text(record.trackingNumber);
    const trackingUrl = text(record.trackingUrl);
    const email = customer.email ? mailHref(customer.email) : null;
    const phone = customer.phone ? telHref(customer.phone) : null;

    return (
        <section className="pfc-card pfo-order" id="g-order" aria-labelledby="g-order-title">
            <div className="pfo-order-head">
                <h2 className="pfc-card-title" id="g-order-title">
                    {T.order}
                </h2>
                <OrderStatusChip status={record.status} />
            </div>

            <dl className="pfc-meta">
                <div>
                    <dt>{T.placed}</dt>
                    <dd>
                        <time dateTime={record.createdAt}>{dateLabel(record.createdAt)}</time>
                    </dd>
                </div>
                {paidAt ? (
                    <div>
                        <dt>{T.paidAt}</dt>
                        <dd>
                            <time dateTime={text(record.paidAt)}>{paidAt}</time>
                        </dd>
                    </div>
                ) : null}
                {fulfilledAt ? (
                    <div>
                        <dt>{T.fulfilledAt}</dt>
                        <dd>
                            <time dateTime={text(record.fulfilledAt)}>{fulfilledAt}</time>
                        </dd>
                    </div>
                ) : null}
            </dl>

            {lines.length ? (
                <table className="pfo-lines">
                    <thead>
                        <tr>
                            <th scope="col">{T.product}</th>
                            <th scope="col" className="is-num">
                                {T.quantity}
                            </th>
                            <th scope="col" className="is-num">
                                {T.unitPrice}
                            </th>
                            <th scope="col" className="is-num">
                                {T.lineTotal}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {lines.map((line, index) => (
                            <tr key={`${index}-${line.title}`}>
                                <th scope="row">
                                    <span className="pfo-line-title">{line.title}</span>
                                    {line.sku ? <span className="pfo-line-sku">{T.sku(line.sku)}</span> : null}
                                </th>
                                <td className="is-num">{formatNumber(line.quantity)}</td>
                                <td className="is-num">{money(line.priceMinor)}</td>
                                <td className="is-num">{money(line.totalMinor)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            ) : (
                <p className="pfo-empty">{T.noLines}</p>
            )}

            <dl className="pfo-totals">
                <div>
                    <dt>{T.subtotal}</dt>
                    <dd>{money(amount(record.subtotalMinor))}</dd>
                </div>
                {discount > 0 || code ? (
                    <div>
                        <dt>{code ? T.discountCode(code) : T.discount}</dt>
                        <dd>{discount > 0 ? `−${money(discount)}` : money(0)}</dd>
                    </div>
                ) : null}
                <div>
                    <dt>{T.shipping}</dt>
                    <dd>{shipping > 0 ? money(shipping) : T.free}</dd>
                </div>
                <div className="pfo-total">
                    <dt>{T.total}</dt>
                    <dd>{money(amount(record.totalMinor))}</dd>
                </div>
            </dl>

            <div className="pfo-parties">
                <div>
                    <h3 className="pfo-h3">{T.customer}</h3>
                    {customer.name || customer.email || customer.phone ? (
                        <ul className="pfo-lines-plain">
                            {customer.name ? <li>{customer.name}</li> : null}
                            {customer.email ? <li>{email ? <a href={email}>{customer.email}</a> : customer.email}</li> : null}
                            {customer.phone ? <li>{phone ? <a href={phone}>{customer.phone}</a> : customer.phone}</li> : null}
                        </ul>
                    ) : (
                        <p className="pfo-muted">{T.none}</p>
                    )}
                </div>
                <div>
                    <h3 className="pfo-h3">{T.address}</h3>
                    {address.length ? (
                        <ul className="pfo-lines-plain">
                            {address.map((line, index) => (
                                <li key={`${index}-${line}`}>{line}</li>
                            ))}
                        </ul>
                    ) : (
                        <p className="pfo-muted">{T.none}</p>
                    )}
                </div>
            </div>

            {carrier || trackingNumber || trackingUrl ? (
                <div className="pfo-tracking">
                    <h3 className="pfo-h3">{T.tracking}</h3>
                    <dl className="pfc-meta">
                        {carrier ? (
                            <div>
                                <dt>{T.carrier}</dt>
                                <dd>{carrier}</dd>
                            </div>
                        ) : null}
                        {trackingNumber ? (
                            <div>
                                <dt>{T.trackingNumber}</dt>
                                <dd>{trackingNumber}</dd>
                            </div>
                        ) : null}
                        {trackingUrl ? (
                            <div>
                                <dt>{T.trackingUrl}</dt>
                                <dd>
                                    {isWebUrl(trackingUrl) ? (
                                        <a href={trackingUrl} target="_blank" rel="noopener noreferrer">
                                            {T.track}
                                            <span className="pfa-sr">{T.newTab}</span>
                                        </a>
                                    ) : (
                                        trackingUrl
                                    )}
                                </dd>
                            </div>
                        ) : null}
                    </dl>
                </div>
            ) : null}

        </section>
    );
}
