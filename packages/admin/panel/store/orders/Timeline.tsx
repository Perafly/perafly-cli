/*
 * Siparişin zaman çizelgesi (../../../next/store/orders/detail.tsx): en yenisi üstte, her olayın cümlesi, zamanı ve
 * yapanı; üstünde (yazma izni varsa) iç not formu. Olaylar API'nin `events` listesidir (eskiden yeniye, son 200).
 *
 * Her türün cümlesi `DESCRIBE`'dadır; harita SDK'nın `StoreOrderEventType`'ıyla tiplidir: sözleşmeye yeni bir tür
 * eklenip burada cümlesi yazılmazsa derleme düşer. Daha yeni bir API'nin bu sürümün bilmediği bir türü, adı okunur hâle
 * getirilerek gösterilir (./rules.ts `humanizeEventType`); hiçbir olay kaybolmaz.
 */
import type { StoreOrder, StoreOrderEventType } from "@perafly/site";
import { addOrderNote } from "../../../actions/storeOrders";
import { formatNumber, texts } from "../../../i18n";
import { ActionForm, SubmitButton } from "../../components/ActionForm";
import { money, storeDate } from "../../lib/storeFormat";
import { TextArea } from "./Fields";
import { humanizeEventType } from "./rules";
import "./orders.css";

type Event = StoreOrder["events"][number];

const T = texts({
    tr: {
        note: "İç not",
        notePlaceholder: "Not ekleyin…",
        noteHint: "Yalnız panelde görünür; müşteri görmez.",
        addNote: "Not ekle",
        empty: "Henüz olay yok.",
        by: (name: string) => name,
        system: "Otomatik",
        created: "Sipariş oluşturuldu; ödeme bekleniyor.",
        paid: (amount: string) => `${amount} ödeme alındı.`,
        paidLate: (amount: string) => `${amount} ödeme, stok tutma süresi bittikten sonra alındı.`,
        paidMismatch: (amount: string, expected: string) => `${amount} ödeme alındı; sipariş toplamı ${expected}.`,
        oversold: "Stok yetmedi: ödeme geldiğinde ürünlerin bir kısmı stokta kalmamıştı.",
        fulfilled: (count: number) => `${formatNumber(count)} ürün kargoya verildi.`,
        tracking: (parts: string) => `Kargo: ${parts}`,
        noteAdded: "Not eklendi",
        refundRequested: (amount: string) => `${amount} iade istendi; ödeme sağlayıcısının onayı bekleniyor.`,
        refunded: (amount: string) => `${amount} iade edildi.`,
        refundedOutside: (amount: string) => `${amount} ödeme sağlayıcısının panelinden iade edildi.`,
        refundFailed: (amount: string) => `${amount} iade gerçekleşmedi.`,
        cancelled: "Sipariş iptal edildi.",
        paymentFailed: "Ödeme denemesi başarısız oldu.",
        expired: "Ödeme süresi doldu; sipariş ödenmeden kapandı.",
        reason: (text: string) => `Neden: ${text}`,
    },
    en: {
        note: "Internal note",
        notePlaceholder: "Add a note…",
        noteHint: "Only shown in the panel; the customer never sees it.",
        addNote: "Add note",
        empty: "Nothing has happened yet.",
        by: (name: string) => name,
        system: "Automatic",
        created: "Order placed; waiting for payment.",
        paid: (amount: string) => `Payment of ${amount} received.`,
        paidLate: (amount: string) => `Payment of ${amount} arrived after the stock hold ended.`,
        paidMismatch: (amount: string, expected: string) => `Payment of ${amount} received; the order total is ${expected}.`,
        oversold: "Not enough stock: some items had run out when the payment arrived.",
        fulfilled: (count: number) => (count === 1 ? "1 item shipped." : `${formatNumber(count)} items shipped.`),
        tracking: (parts: string) => `Shipping: ${parts}`,
        noteAdded: "Note added",
        refundRequested: (amount: string) => `Refund of ${amount} requested; waiting for the payment provider to confirm.`,
        refunded: (amount: string) => `${amount} refunded.`,
        refundedOutside: (amount: string) => `${amount} refunded from the payment provider's dashboard.`,
        refundFailed: (amount: string) => `Refund of ${amount} didn't go through.`,
        cancelled: "Order cancelled.",
        paymentFailed: "A payment attempt failed.",
        expired: "The payment window ended; the order closed unpaid.",
        reason: (text: string) => `Reason: ${text}`,
    },
});

const num = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) ? value : null);
const str = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

type Described = { text: string; detail: string | null; note: boolean };

/** Olayın verisinden okunanlar */
interface EventView {
    data: Record<string, unknown>;
    /** Verideki tutar (`amountMinor` ya da verilen anahtar), siparişin para birimiyle */
    amount: (key?: string) => string;
    /** `data.reason` varsa "Neden: …" */
    reason: string | null;
}

const plain = (text: string, detail: string | null = null): Described => ({ text, detail, note: false });

/** Her olay türünün cümlesi; eksik tür derleme hatasıdır */
const DESCRIBE: Record<StoreOrderEventType, (view: EventView) => Described> = {
    created: () => plain(T.created),
    paid: ({ data, amount }) => {
        if (num(data.expectedMinor) !== null) return plain(T.paidMismatch(amount(), amount("expectedMinor")));
        return plain(data.late === true ? T.paidLate(amount()) : T.paid(amount()));
    },
    payment_failed: () => plain(T.paymentFailed),
    oversold: () => plain(T.oversold),
    fulfilled: ({ data }) => {
        const lines = Array.isArray(data.lines) ? data.lines : [];
        const count = lines.reduce((sum: number, entry) => sum + (num((entry as { quantity?: unknown })?.quantity) ?? 0), 0);
        const parts = [str(data.carrier), str(data.trackingNumber)].filter(Boolean).join(" · ");
        return plain(T.fulfilled(count), parts ? T.tracking(parts) : null);
    },
    note: ({ data }) => ({ text: T.noteAdded, detail: str(data.text), note: true }),
    refund_requested: ({ amount, reason }) => plain(T.refundRequested(amount()), reason),
    refunded: ({ data, amount, reason }) => plain(data.external === true ? T.refundedOutside(amount()) : T.refunded(amount()), reason),
    refund_failed: ({ amount, reason }) => plain(T.refundFailed(amount()), reason),
    cancelled: ({ reason }) => plain(T.cancelled, reason),
    expired: () => plain(T.expired),
};

const isKnown = (type: string): type is StoreOrderEventType => Object.prototype.hasOwnProperty.call(DESCRIBE, type);

/** Olayın cümlesi ve (varsa) altında duran ek yazı (not, neden, kargo bilgisi) */
const describe = (event: Event, currency: string): Described => {
    const type = String(event.type ?? "");
    if (!isKnown(type)) return plain(humanizeEventType(type));
    const data = event.data ?? {};
    const reason = str(data.reason);
    return DESCRIBE[type]({ data, amount: (key = "amountMinor") => money(num(data[key]) ?? 0, currency), reason: reason ? T.reason(reason) : null });
};

export function Timeline({ order, mayWrite }: { order: StoreOrder; mayWrite: boolean }) {
    const events = [...(order.events ?? [])].reverse();
    return (
        <>
            {mayWrite ? (
                <ActionForm action={addOrderNote} className="pfso-note-form">
                    <input type="hidden" name="order" value={order.id} />
                    <TextArea label={T.note} hideLabel name="text" maxLength={2000} required placeholder={T.notePlaceholder} hint={T.noteHint} />
                    <SubmitButton variant="outline" size="sm">
                        {T.addNote}
                    </SubmitButton>
                </ActionForm>
            ) : null}
            {events.length ? (
                <ol className="pfso-timeline">
                    {events.map((event, index) => {
                        const shown = describe(event, order.currency);
                        const who = event.by?.name ? T.by(event.by.name) : T.system;
                        return (
                            <li key={`${event.at}-${index}`} className={shown.note ? "pfso-event is-note" : "pfso-event"}>
                                <p className="pfso-event-text">{shown.text}</p>
                                {shown.detail ? <p className={shown.note ? "pfso-event-note" : "pfso-event-meta"}>{shown.detail}</p> : null}
                                <p className="pfso-event-meta">
                                    <time dateTime={event.at}>{storeDate(event.at, true)}</time> · {who}
                                </p>
                            </li>
                        );
                    })}
                </ol>
            ) : (
                <p className="pfso-muted">{T.empty}</p>
            )}
        </>
    );
}
