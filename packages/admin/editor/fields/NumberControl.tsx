"use client";

/*
 * Sayı. Girdi kişinin yazdığını taslak olarak tutar: kutu boşaltılıp yeniden yazılabilsin, "1," gibi yarım bir sayı
 * silinmesin. `onChange` yalnız sınırların içindeki sonlu bir sayıyla çağrılır; girdiden çıkınca taslak sınıra ve
 * adıma oturtulur, sayı değilse belgedeki değere döner. Ok tuşları adım adım artırır (Shift ile on adım).
 *
 * Sayı girdisi yerine metin girdisi: virgüllü ondalık da yazılabilsin, panel kaydırılırken fare tekeri değeri
 * değiştirmesin (components/admin/FieldInput.tsx ile aynı karar).
 */
import { useState, type KeyboardEvent } from "react";
import type { NumberField } from "../../core/types";
import { Box, Shell, describedBy, helpId, type ControlProps } from "./shared";
import { texts } from "../../i18n";

const T = texts({
  tr: { atLeast: (min: number) => `en az ${min}`, atMost: (max: number) => `en çok ${max}`, number: "bir sayı" },
  en: { atLeast: (min: number) => `at least ${min}`, atMost: (max: number) => `at most ${max}`, number: "a number" },
});

const NUMBER = /^[-+]?(?:\d+[.,]?\d*|[.,]\d+)$/;

/** Taslağın sayısı; sayı değilse `null` */
const parse = (draft: string): number | null => {
  const text = draft.trim();
  if (!NUMBER.test(text)) return null;
  const number = Number(text.replace(",", "."));
  return Number.isFinite(number) ? number : null;
};

const format = (number: number | null): string => (number === null ? "" : String(number));

/** Ondalık hane sayısı: 0.1 adımla toplanan sayının kayan nokta artığı ("0.30000000000000004") atılsın */
const decimals = (number: number): number => (String(number).split(".")[1] ?? "").length;

export function NumberControl({ field, value, onChange, id }: ControlProps<NumberField>) {
  const current = typeof value === "number" && Number.isFinite(value) ? value : null;
  const [draft, setDraft] = useState(() => format(current));
  const [shown, setShown] = useState(current);

  // Değer dışarıdan değişti (geri alma, başka blok): taslak onu gösterir. Kişinin kendi yazdığının yankısı taslağı
  // ellemez; "1.50" yazan kişinin kutusu "1.5"e dönmez
  if (shown !== current) {
    setShown(current);
    if (parse(draft) !== current) setDraft(format(current));
  }

  const { min, max } = field;
  const step = field.step !== undefined && field.step > 0 ? field.step : undefined;
  const inRange = (number: number) => number >= (min ?? -Infinity) && number <= (max ?? Infinity);

  /** Sayıyı adıma (en küçük değerden sayılarak) ve sınırlara oturtur */
  const settle = (number: number): number => {
    let next = number;
    if (step !== undefined) {
      const base = min ?? 0;
      next = base + Math.round((next - base) / step) * step;
      next = Number(next.toFixed(Math.max(decimals(step), decimals(base))));
    }
    return Math.min(max ?? Infinity, Math.max(min ?? -Infinity, next));
  };

  const commit = (number: number) => {
    setDraft(format(number));
    if (number !== current) onChange(number);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      const typed = parse(draft);
      if (typed !== null) commit(settle(typed));
      return;
    }
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const by = (step ?? 1) * (event.shiftKey ? 10 : 1) * (event.key === "ArrowUp" ? 1 : -1);
    commit(settle((parse(draft) ?? current ?? min ?? 0) + by));
  };

  const typed = parse(draft);
  const invalid = draft.trim() !== "" && (typed === null || !inRange(typed));
  const range = min !== undefined && max !== undefined ? `${min}–${max}` : min !== undefined ? T.atLeast(min) : max !== undefined ? T.atMost(max) : T.number;
  // Eksi işareti gerekmiyorsa telefonda rakam klavyesi açılır
  const integer = step === undefined || Number.isInteger(step);
  const inputMode = min !== undefined && min >= 0 ? (integer ? "numeric" : "decimal") : "text";

  return (
    <Shell id={id} field={field} labelFor={id} aside={invalid ? <span className="pfe-count pfe-note">{range}</span> : null}>
      <Box invalid={invalid}>
        <input
          id={id}
          type="text"
          role="spinbutton"
          inputMode={inputMode}
          className="pfe-input pfe-number"
          value={draft}
          autoComplete="off"
          spellCheck={false}
          aria-valuenow={current ?? undefined}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy(helpId(id, field))}
          onChange={(event) => {
            const next = event.target.value;
            setDraft(next);
            const number = parse(next);
            if (number !== null && inRange(number) && number !== current) onChange(number);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => {
            const number = parse(draft);
            if (number === null) setDraft(format(current));
            else commit(settle(number));
          }}
        />
      </Box>
    </Shell>
  );
}
