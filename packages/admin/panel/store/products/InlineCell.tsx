"use client";

/*
 * Ürün listesinin satır içi fiyat ve stok girdisi: tablo hücresinde küçük bir form. Enter kaydeder; JavaScript'le
 * değer değişince yanında onay düğmesi görünür, Escape yazılanı geri alır. JavaScript'siz düğme hep görünür ve form düz
 * gönderilir. Cevap hücrenin içinde okunur (hata `role="alert"`, başarı ekran okuyucuya).
 *
 * Kaydedilince sayfa yeni değerle yeniden çizilir; üst bileşen `key`'i değerle verir, girdi yeni değerle baştan kurulur.
 * Stokta işlem sayfanın çizildiği andaki değeri bekler (`expected`): arada değiştiyse API reddeder.
 */
import { useActionState, useEffect, useId, useState } from "react";
import { Icon } from "../../../editor/icons";
import { cx } from "../../../editor/shell/ui";
import { UI_LOCALE } from "../../../i18n";
import { IDLE, type FormState } from "../../lib/state";
import "./products.css";

type Action = (state: FormState, form: FormData) => Promise<FormState>;

/** Para biriminin simgesi (önce mi sonra mı yazıldığı), arayüzün dilinde */
const symbolOf = (currency: string): { symbol: string; after: boolean } => {
    try {
        const parts = new Intl.NumberFormat(UI_LOCALE, { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(1);
        const index = parts.findIndex((part) => part.type === "currency");
        return { symbol: parts[index]?.value ?? currency, after: index > parts.findIndex((part) => part.type === "integer") };
    } catch {
        return { symbol: currency, after: true };
    }
};

export interface InlineNumberProps {
    action: Action;
    /** Formun gizli girdileri (ürün, varyant, beklenen stok) */
    hidden: Readonly<Record<string, string>>;
    /** Girdinin adı (`price`, `stock`) */
    name: string;
    defaultValue: string;
    /** Girdinin ekran okuyucu adı ("Fiyat: Kupa") */
    label: string;
    saveLabel: string;
    /** Tutar girdisi: para birimi; verilmezse tamsayı */
    currency?: string;
}

export function InlineNumber({ action, hidden, name, defaultValue, label, saveLabel, currency }: InlineNumberProps) {
    const [state, submit, pending] = useActionState(action, IDLE);
    const [value, setValue] = useState(state.values?.[name] ?? defaultValue);
    const [enhanced, setEnhanced] = useState(false);
    useEffect(() => setEnhanced(true), []);
    const errorId = useId();
    const affix = currency ? symbolOf(currency) : null;
    const invalid = Boolean(state.error);
    const changed = value.trim() !== defaultValue;
    return (
        <form action={submit} className={cx("pfp-inline", !currency && "pfp-inline-stock")}>
            {Object.entries(hidden).map(([key, entry]) => (
                <input key={key} type="hidden" name={key} value={entry} />
            ))}
            <span className={cx("pfs-field", "pfs-field-sm", invalid && "is-invalid")}>
                {affix && !affix.after ? (
                    <span className="pfp-inline-symbol" aria-hidden="true">
                        {affix.symbol}
                    </span>
                ) : null}
                <input
                    type="text"
                    name={name}
                    className="pfs-input"
                    inputMode={currency ? "decimal" : "numeric"}
                    autoComplete="off"
                    value={value}
                    pattern={currency ? "\\d{1,9}([.,]\\d{1,2})?" : "\\d{1,10}"}
                    aria-label={label}
                    aria-invalid={invalid || undefined}
                    aria-describedby={invalid ? errorId : undefined}
                    onChange={(event) => setValue(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === "Escape" && changed) {
                            event.preventDefault();
                            event.stopPropagation();
                            setValue(defaultValue);
                        }
                    }}
                />
                {affix && affix.after ? (
                    <span className="pfp-inline-symbol" aria-hidden="true">
                        {affix.symbol}
                    </span>
                ) : null}
            </span>
            <button type="submit" className="pfs-ibtn pfs-ibtn-sm" aria-label={saveLabel} hidden={enhanced && !changed && !pending} disabled={pending} aria-busy={pending || undefined}>
                <Icon name="check" size={16} />
            </button>
            <span className="pfs-vh" aria-live="polite">
                {state.notice ?? ""}
            </span>
            {state.error ? (
                <span id={errorId} className="pfp-inline-error" role="alert">
                    {state.error}
                </span>
            ) : null}
        </form>
    );
}
