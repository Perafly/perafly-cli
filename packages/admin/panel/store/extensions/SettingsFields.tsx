"use client";

/*
 * Uzantının ayar formunun alanları, uzantının kendi şemasından (`settingsSchema`): yazı, adres, e-posta, seçim, çoklu
 * seçim (onay kutusu grubu) ve onay kutusu. Etiketler ve seçenek adları sunucuda arayüzün diline çevrilip gelir. Hatadan
 * sonra kişinin yazdıkları formun cevabından okunur (`useFormAnswer`): React formu işlemden sonra sıfırlar. Girdilerin
 * adı `setting.<ad>`'dır; sunucu ../../../actions/storeExtensions.ts `connectExtension` aynı şemayla okur.
 */
import { useId } from "react";
import { cx } from "../../../editor/shell/ui";
import { texts } from "../../../i18n";
import { Input, Select, useFormAnswer } from "../../components/ActionForm";

const T = texts({
    tr: { none: "Seçilmedi", required: "zorunlu" },
    en: { none: "Not selected", required: "required" },
});

export interface SettingsFieldView {
    /** Formdaki ad (`setting.url`) */
    input: string;
    type: "text" | "url" | "email" | "select" | "multiselect" | "checkbox";
    label: string;
    help?: string;
    required: boolean;
    options: readonly { value: string; label: string }[];
    /** Kayıtlı değer */
    initial: string | readonly string[] | boolean;
}

function Choices({ field, disabled }: { field: SettingsFieldView; disabled?: boolean }) {
    const answer = useFormAnswer();
    const helpId = useId();
    const typed = answer.values?.[field.input];
    const picked = new Set(typed !== undefined ? typed.split(",").filter(Boolean) : Array.isArray(field.initial) ? field.initial : []);
    const invalid = answer.field === field.input;
    return (
        <fieldset className="pfd-choices" aria-describedby={field.help ? helpId : undefined}>
            <legend className="pfc-label">
                {field.label}
                {field.required ? <span className="pfc-req"> ({T.required})</span> : null}
            </legend>
            <div className="pfd-choice-list">
                {field.options.map((option, index) => (
                    <label key={option.value} className="pfc-check">
                        <input
                            type="checkbox"
                            name={field.input}
                            value={option.value}
                            defaultChecked={picked.has(option.value)}
                            disabled={disabled}
                            aria-invalid={invalid && index === 0 ? true : undefined}
                        />
                        <span className="pfc-check-label">{option.label}</span>
                    </label>
                ))}
            </div>
            {field.help ? (
                <span className="pfc-help" id={helpId}>
                    {field.help}
                </span>
            ) : null}
        </fieldset>
    );
}

function Toggle({ field, disabled }: { field: SettingsFieldView; disabled?: boolean }) {
    const answer = useFormAnswer();
    const helpId = useId();
    const typed = answer.values?.[field.input];
    const on = typed !== undefined ? typed !== "" : field.initial === true;
    return (
        <div className="pfc-field">
            <label className="pfc-check">
                <input type="checkbox" name={field.input} value="on" defaultChecked={on} disabled={disabled} aria-describedby={field.help ? helpId : undefined} aria-invalid={answer.field === field.input || undefined} />
                <span className="pfc-check-label">{field.label}</span>
            </label>
            {field.help ? (
                <span className="pfc-help" id={helpId}>
                    {field.help}
                </span>
            ) : null}
        </div>
    );
}

export function SettingsFields({ fields, disabled }: { fields: readonly SettingsFieldView[]; disabled?: boolean }) {
    return (
        <div className={cx("pfd-fields", disabled && "is-disabled")}>
            {fields.map((field) => {
                const label = field.required && field.type !== "checkbox" ? `${field.label} (${T.required})` : field.label;
                if (field.type === "multiselect") return <Choices key={field.input} field={field} disabled={disabled} />;
                if (field.type === "checkbox") return <Toggle key={field.input} field={field} disabled={disabled} />;
                if (field.type === "select") {
                    const value = typeof field.initial === "string" ? field.initial : "";
                    return (
                        <Select key={field.input} name={field.input} label={label} hint={field.help} defaultValue={value} required={field.required} disabled={disabled}>
                            {field.required && value ? null : <option value="">{T.none}</option>}
                            {field.options.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </Select>
                    );
                }
                return (
                    <Input
                        key={field.input}
                        name={field.input}
                        label={label}
                        hint={field.help}
                        type={field.type}
                        defaultValue={typeof field.initial === "string" ? field.initial : ""}
                        required={field.required}
                        disabled={disabled}
                        autoComplete="off"
                        spellCheck={false}
                        inputMode={field.type === "url" ? "url" : field.type === "email" ? "email" : undefined}
                        maxLength={2000}
                    />
                );
            })}
        </div>
    );
}
