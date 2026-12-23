"use client";

/*
 * A quantity with a button on each side. The field takes typing too; a value outside `min`–`max` is pulled back in
 * when the field loses focus, so the customer is never left with a quantity that cannot be bought.
 */
import { useEffect, useId, useState } from "react";
import { useShop } from "./StoreProvider";

export function QuantityStepper({
    value,
    min = 1,
    max,
    onChange,
    label,
    disabled = false,
    describedBy
}: {
    value: number;
    min?: number;
    max: number;
    onChange: (value: number) => void;
    /** The field's accessible name: "Adet", or "Seramik Kupa adedi" in the cart */
    label: string;
    disabled?: boolean;
    describedBy?: string;
}) {
    const { t } = useShop();
    const id = useId();
    const [draft, setDraft] = useState(String(value));
    useEffect(() => setDraft(String(value)), [value]);
    const top = Math.max(min, max);
    const commit = (raw: string) => {
        const n = Number.parseInt(raw, 10);
        const next = Number.isFinite(n) ? Math.min(Math.max(n, min), top) : value;
        setDraft(String(next));
        if (next !== value) onChange(next);
    };
    return (
        <div className="stepper">
            <button type="button" className="stepper-button" onClick={() => onChange(Math.max(min, value - 1))} disabled={disabled || value <= min} aria-label={t.product.decrease} aria-controls={id}>
                <span aria-hidden="true">−</span>
            </button>
            <input
                id={id}
                className="stepper-input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                aria-label={label}
                aria-describedby={describedBy}
                value={draft}
                disabled={disabled}
                onChange={(event) => setDraft(event.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
                onBlur={(event) => commit(event.target.value)}
                onKeyDown={(event) => {
                    if (event.key === "Enter") {
                        event.preventDefault();
                        commit(event.currentTarget.value);
                    }
                }}
            />
            <button type="button" className="stepper-button" onClick={() => onChange(Math.min(top, value + 1))} disabled={disabled || value >= top} aria-label={t.product.increase} aria-controls={id}>
                <span aria-hidden="true">+</span>
            </button>
        </div>
    );
}
