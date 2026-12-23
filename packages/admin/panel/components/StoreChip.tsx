/*
 * Mağazanın durum çipleri: sipariş, ödeme, gönderim, görünürlük, indirim, iade, kanca teslimi ve uzantı durumları ile
 * dikkat işaretleri. Adı ve tonu sözleşmenin değerinden gelir (../lib/storeLabels.ts `chipOf`); bilinmeyen bir değer
 * olduğu gibi, nötr tonda görünür. Görünüş kayıt durumunun çipidir (`pfc-status`, ../styles/fields.css).
 *
 *   <StoreChip kind="paymentStatus" value={order.paymentStatus} />
 *   <StoreChips chips={[["paymentStatus", order.paymentStatus], ["fulfillmentStatus", order.fulfillmentStatus]]} />
 */
import { UI_LANG } from "../../i18n";
import { chipOf, type ChipKind } from "../lib/storeLabels";
import "../styles/fields.css";
import "../styles/kit.css";

export function StoreChip({ kind, value }: { kind: ChipKind; value: string | null | undefined }) {
    if (!value) return null;
    const chip = chipOf(kind, value, UI_LANG);
    return <span className={chip.tone === "neutral" ? "pfc-status" : `pfc-status pfk-tone-${chip.tone}`}>{chip.label}</span>;
}

export function StoreChips({ chips }: { chips: readonly (readonly [ChipKind, string | null | undefined])[] }) {
    const shown = chips.filter(([, value]) => Boolean(value));
    if (!shown.length) return null;
    return (
        <span className="pfk-chips">
            {shown.map(([kind, value]) => (
                <StoreChip key={`${kind}:${value}`} kind={kind} value={value} />
            ))}
        </span>
    );
}
