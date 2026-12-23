/*
 * Siparişin yan panelleri (../../../next/store/orders/detail.tsx): kargoya verme, iptal ve iade. Siparişin adresiyle
 * açılır (`?act=ship|cancel|refund`); sayfa paneli yalnız işlem o siparişe ve role uyuyorsa çizer (./rules.ts
 * `orderActions`). Her panel bir formdur ve JavaScript'siz çalışır: girdiler sunucuda çizilir, düğmeler panelin altında
 * `form=` ile bağlıdır. Başarıda işlem siparişin sayfasına döner (panel kapanır); hata formun başında ve alanın yanında
 * görünür.
 *
 * İade ve ödenmiş siparişin iptali işlem anahtarı taşır (`idempotencyKey`): sayfa onu formu çizerken üretir
 * (../../../actions/storeShared.ts `newIdempotencyKey`), aynı form iki kez gönderilirse API ikinci kez para iade etmez.
 */
import type { StoreOrder } from "@perafly/site";
import { cancelOrder, refundOrder, shipOrder } from "../../../actions/storeOrders";
import { LinkButton, Notice } from "../../../editor/shell/ui";
import { formatNumber, texts } from "../../../i18n";
import { ActionForm, Input, SubmitButton } from "../../components/ActionForm";
import { SideSheet } from "../../components/EditorSheet";
import { MoneyInput } from "../../components/StoreInputs";
import { money } from "../../lib/storeFormat";
import { CheckBox, TextArea } from "./Fields";
import { CARRIER_MAX, TRACKING_NUMBER_MAX, TRACKING_URL_MAX, leftToShip, restockableOf } from "./rules";
import "./orders.css";

const T = texts({
    tr: {
        back: "Vazgeç",
        shipTitle: "Kargoya ver",
        shipText: "Seçtiğiniz adetler gönderildi olarak işaretlenir. Hepsini birden göndermek zorunda değilsiniz: kalanı sonra gönderebilirsiniz.",
        shipItems: "Gönderilecek ürünler",
        left: (count: number) => `Kalan: ${formatNumber(count)}`,
        quantity: "Adet",
        quantityOf: (title: string) => `${title}: gönderilecek adet`,
        carrier: "Kargo şirketi",
        trackingNumber: "Takip numarası",
        trackingUrl: "Takip adresi",
        trackingHint: "İsteğe bağlı. Yazarsanız müşteriye giden e-postada yer alır.",
        notifyShip: "Müşteriye kargo e-postası gönder",
        ship: "Kargoya ver",
        cancelTitle: "Siparişi iptal et",
        cancelUnpaid: "Müşterinin ödeme sayfası kapanır ve sipariş iptal edilir. Bu geri alınamaz.",
        cancelPaid: (amount: string) => `Önce ${amount} müşteriye iade edilir, sonra sipariş iptal edilir. Bu geri alınamaz.`,
        cancelPaidNoMoney: "Siparişte iade edilecek tutar yok; sipariş doğrudan iptal edilir. Bu geri alınamaz.",
        reason: "Neden",
        reasonHint: "İsteğe bağlı; yalnız panelde ve zaman çizelgesinde görünür.",
        restockAll: "Gönderilmemiş ürünleri stoğa geri koy",
        notifyCancel: "Müşteriye iptal e-postası gönder",
        cancel: "Siparişi iptal et",
        refundTitle: "İade et",
        refundText: "Tutar müşterinin ödediği karta, ödeme sağlayıcısı üzerinden iade edilir. Sağlayıcı onaylayana dek iade beklemede görünür.",
        refundable: (amount: string) => `İade edilebilir: ${amount}`,
        amount: "İade tutarı",
        amountHint: (amount: string) => `En çok ${amount}. Boş bırakırsanız kalan tutarın tamamı iade edilir.`,
        restock: "Stoğa geri koy",
        restockHint: "Müşteri ürünü geri gönderdiyse ya da ürün gönderilmeyecekse; gönderilmemiş adetler artık gönderilmez.",
        restockOf: (title: string) => `${title}: stoğa dönecek adet`,
        restockLeft: (count: number) => `En çok ${formatNumber(count)}`,
        notifyRefund: "Müşteriye iade e-postası gönder",
        refund: "İade et",
    },
    en: {
        back: "Cancel",
        shipTitle: "Ship items",
        shipText: "The quantities you choose are marked as shipped. You don't have to ship everything at once: the rest can follow later.",
        shipItems: "Items to ship",
        left: (count: number) => `Left: ${formatNumber(count)}`,
        quantity: "Quantity",
        quantityOf: (title: string) => `${title}: quantity to ship`,
        carrier: "Carrier",
        trackingNumber: "Tracking number",
        trackingUrl: "Tracking URL",
        trackingHint: "Optional. If you add it, it's in the email to the customer.",
        notifyShip: "Email the customer the shipping details",
        ship: "Ship",
        cancelTitle: "Cancel order",
        cancelUnpaid: "The customer's payment page closes and the order is cancelled. This can't be undone.",
        cancelPaid: (amount: string) => `${amount} is refunded to the customer first, then the order is cancelled. This can't be undone.`,
        cancelPaidNoMoney: "There is nothing left to refund; the order is cancelled straight away. This can't be undone.",
        reason: "Reason",
        reasonHint: "Optional; only shown in the panel and on the timeline.",
        restockAll: "Put unshipped items back in stock",
        notifyCancel: "Email the customer that the order was cancelled",
        cancel: "Cancel order",
        refundTitle: "Refund",
        refundText: "The amount goes back to the card the customer paid with, through the payment provider. Until the provider confirms it, the refund shows as pending.",
        refundable: (amount: string) => `Refundable: ${amount}`,
        amount: "Refund amount",
        amountHint: (amount: string) => `At most ${amount}. Leave it empty to refund everything that's left.`,
        restock: "Put back in stock",
        restockHint: "When the customer sent the item back or it won't be shipped; unshipped quantities are no longer shipped.",
        restockOf: (title: string) => `${title}: quantity back in stock`,
        restockLeft: (count: number) => `At most ${formatNumber(count)}`,
        notifyRefund: "Email the customer about the refund",
        refund: "Refund",
    },
});

const SHIP = "order-ship";
const CANCEL = "order-cancel";
const REFUND = "order-refund";

const lineName = (line: StoreOrder["lines"][number]): string => (line.variantLabel ? `${line.title} · ${line.variantLabel}` : line.title);

function Foot({ form, closeHref, label, danger }: { form: string; closeHref: string; label: string; danger?: boolean }) {
    return (
        <>
            <LinkButton href={closeHref} variant="outline" upper>
                {T.back}
            </LinkButton>
            <SubmitButton form={form} variant={danger ? "danger" : "dark"} solid={danger}>
                {label}
            </SubmitButton>
        </>
    );
}

/** Kalan satırları (ya da bir kısmını) kargoya verme */
export function ShipSheet({ order, closeHref }: { order: StoreOrder; closeHref: string }) {
    const lines = order.lines.filter((line) => leftToShip(line) > 0);
    return (
        <SideSheet title={T.shipTitle} closeHref={closeHref} wide footer={<Foot form={SHIP} closeHref={closeHref} label={T.ship} />}>
            <ActionForm id={SHIP} action={shipOrder} className="pfso-form">
                <input type="hidden" name="order" value={order.id} />
                <p className="pfso-text">{T.shipText}</p>
                <fieldset className="pfso-fieldset">
                    <legend>{T.shipItems}</legend>
                    {lines.map((line, index) => {
                        const left = leftToShip(line);
                        return (
                            <div key={line.id} className="pfso-qty">
                                <div className="pfso-row-main">
                                    <span>{lineName(line)}</span>
                                    <span className="pfso-muted">{T.left(left)}</span>
                                </div>
                                <input type="hidden" name={`left:${line.id}`} value={left} />
                                <Input
                                    label={T.quantity}
                                    aria-label={T.quantityOf(lineName(line))}
                                    name={`qty:${line.id}`}
                                    type="number"
                                    inputMode="numeric"
                                    min={0}
                                    max={left}
                                    step={1}
                                    defaultValue={String(left)}
                                    autoFocus={index === 0}
                                />
                            </div>
                        );
                    })}
                </fieldset>
                <Input label={T.carrier} name="carrier" maxLength={CARRIER_MAX} autoComplete="off" defaultValue={order.carrier ?? ""} />
                <Input label={T.trackingNumber} name="trackingNumber" maxLength={TRACKING_NUMBER_MAX} autoComplete="off" spellCheck={false} />
                {/* Metin girdisi: adresi tarayıcı değil işlem denetler, ileti arayüzün dilinde olsun */}
                <Input label={T.trackingUrl} name="trackingUrl" type="text" inputMode="url" maxLength={TRACKING_URL_MAX} placeholder="https://" autoComplete="off" spellCheck={false} hint={T.trackingHint} />
                <CheckBox name="notify" label={T.notifyShip} defaultChecked />
            </ActionForm>
        </SideSheet>
    );
}

/**
 * İptal. `kind`: ödenmemiş sipariş (ödeme oturumu kapanır) ya da ödenmiş ve gönderilmemiş sipariş (kalan tutar önce iade
 * edilir; iade izni ve işlem anahtarı gerekir).
 */
export function CancelSheet({ order, kind, idempotencyKey, closeHref }: { order: StoreOrder; kind: "unpaid" | "paid"; idempotencyKey: string; closeHref: string }) {
    const text = kind === "unpaid" ? T.cancelUnpaid : order.refundableMinor > 0 ? T.cancelPaid(money(order.refundableMinor, order.currency)) : T.cancelPaidNoMoney;
    return (
        <SideSheet title={T.cancelTitle} closeHref={closeHref} footer={<Foot form={CANCEL} closeHref={closeHref} label={T.cancel} danger />}>
            <ActionForm id={CANCEL} action={cancelOrder} className="pfso-form">
                <input type="hidden" name="order" value={order.id} />
                <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
                <Notice kind="info">{text}</Notice>
                <TextArea label={T.reason} name="reason" maxLength={500} hint={T.reasonHint} autoFocus />
                <CheckBox name="restock" label={T.restockAll} defaultChecked />
                <CheckBox name="notify" label={T.notifyCancel} defaultChecked />
            </ActionForm>
        </SideSheet>
    );
}

/** Kısmi ya da tam iade; isteğe bağlı olarak satırları stoğa geri koyma */
export function RefundSheet({ order, idempotencyKey, closeHref }: { order: StoreOrder; idempotencyKey: string; closeHref: string }) {
    const refundable = money(order.refundableMinor, order.currency);
    const lines = order.lines.filter((line) => line.type === "physical" && restockableOf(line) > 0);
    return (
        <SideSheet title={T.refundTitle} closeHref={closeHref} wide footer={<Foot form={REFUND} closeHref={closeHref} label={T.refund} danger />}>
            <ActionForm id={REFUND} action={refundOrder} className="pfso-form">
                <input type="hidden" name="order" value={order.id} />
                <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
                <Notice kind="info">{T.refundText}</Notice>
                <p className="pfso-text">{T.refundable(refundable)}</p>
                <MoneyInput name="amount" currency={order.currency} defaultMinor={order.refundableMinor} label={T.amount} hint={T.amountHint(refundable)} autoFocus />
                <TextArea label={T.reason} name="reason" maxLength={500} hint={T.reasonHint} />
                {lines.length ? (
                    <fieldset className="pfso-fieldset">
                        <legend>{T.restock}</legend>
                        <p className="pfso-text">{T.restockHint}</p>
                        {lines.map((line) => {
                            const max = restockableOf(line);
                            return (
                                <div key={line.id} className="pfso-qty">
                                    <div className="pfso-row-main">
                                        <span>{lineName(line)}</span>
                                        <span className="pfso-muted">{T.restockLeft(max)}</span>
                                    </div>
                                    <input type="hidden" name={`restockMax:${line.id}`} value={max} />
                                    <Input
                                        label={T.quantity}
                                        aria-label={T.restockOf(lineName(line))}
                                        name={`restock:${line.id}`}
                                        type="number"
                                        inputMode="numeric"
                                        min={0}
                                        max={max}
                                        step={1}
                                        defaultValue="0"
                                    />
                                </div>
                            );
                        })}
                    </fieldset>
                ) : null}
                <CheckBox name="notify" label={T.notifyRefund} defaultChecked />
            </ActionForm>
        </SideSheet>
    );
}
