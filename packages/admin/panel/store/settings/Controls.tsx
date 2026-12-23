"use client";

/*
 * Mağaza ayarları formlarının girdileri: anahtar (onay kutusu), seçenek düğmeleri ve çok satırlı yazı. Panelin sabit
 * form girdileri gibi (../../components/ActionForm.tsx `Input`, `Select`) hatadan sonra kişinin yazdığını gösterirler:
 * React formu işlemden sonra sıfırlar, bu yüzden varsayılan değer formun yanıtından okunur (`useFormAnswer`). Hepsi
 * gerçek form girdisidir: JavaScript'siz de gönderilir.
 *
 * `Check`: onay kutusu; `toggle` ile anahtar görünüşünde (başvuru panelin satır sonundaki anahtarı), rolü `switch`.
 * İşaretsiz kutu formla gelmez: hatadan sonra yanıtta adı yoksa kişi işareti kaldırmıştır.
 */
import { useId, type ComponentProps } from "react";
import { Icon } from "../../../editor/icons";
import { cx } from "../../../editor/shell/ui";
import { useFormAnswer } from "../../components/ActionForm";
import { TextArea as SharedTextArea, type TextAreaProps } from "../../components/TextArea";
import "../../styles/fields.css";
import "./settings.css";

export function Check({ name, label, hint, defaultChecked = false, disabled, toggle, value = "on" }: { name: string; label: string; hint?: string; defaultChecked?: boolean; disabled?: boolean; toggle?: boolean; value?: string }) {
    const answer = useFormAnswer();
    const hintId = useId();
    const checked = answer.values ? answer.values[name] !== undefined : defaultChecked;
    return (
        <div className={cx("pfss-check", toggle && "is-toggle")}>
            <label className="pfc-check">
                <input
                    key={String(checked)}
                    type="checkbox"
                    name={name}
                    value={value}
                    defaultChecked={checked}
                    disabled={disabled}
                    role={toggle ? "switch" : undefined}
                    aria-describedby={hint ? hintId : undefined}
                    aria-invalid={answer.field === name || undefined}
                    className={toggle ? "pfss-switch" : undefined}
                />
                <span className="pfc-check-label">{label}</span>
            </label>
            {hint ? (
                <span className="pfc-help" id={hintId}>
                    {hint}
                </span>
            ) : null}
        </div>
    );
}

export interface ChoiceOption {
    value: string;
    label: string;
    hint?: string;
}

/** Seçenek düğmeleri: başlıklı bir küme, her seçeneğin altında isteğe bağlı açıklaması */
export function Choice({ name, legend, options, defaultValue, disabled, hint }: { name: string; legend: string; options: readonly ChoiceOption[]; defaultValue: string; disabled?: boolean; hint?: string }) {
    const answer = useFormAnswer();
    const id = useId();
    const value = answer.values?.[name] ?? defaultValue;
    return (
        <fieldset className="pfss-choice" aria-describedby={hint ? `${id}-hint` : undefined}>
            <legend className="pfc-label">{legend}</legend>
            {options.map((option, index) => (
                <label key={`${option.value}-${value}`} className="pfss-choice-row">
                    <input
                        type="radio"
                        name={name}
                        value={option.value}
                        defaultChecked={option.value === value}
                        disabled={disabled}
                        aria-invalid={(answer.field === name && index === 0) || undefined}
                        aria-describedby={option.hint ? `${id}-${index}` : undefined}
                    />
                    <span className="pfss-choice-text">
                        <span className="pfc-check-label">{option.label}</span>
                        {option.hint ? (
                            <span className="pfc-help" id={`${id}-${index}`}>
                                {option.hint}
                            </span>
                        ) : null}
                    </span>
                </label>
            ))}
            {hint ? (
                <span className="pfc-help" id={`${id}-hint`}>
                    {hint}
                </span>
            ) : null}
        </fieldset>
    );
}

/** Tablo hücresindeki etiketsiz girdi (ağırlık sınırı, oran, ad); adını `aria-label` verir */
export function CellInput({ name, defaultValue = "", className, ...rest }: { name: string; defaultValue?: string; "aria-label": string } & Omit<ComponentProps<"input">, "name" | "defaultValue">) {
    const answer = useFormAnswer();
    const invalid = answer.field === name;
    return (
        <span className={cx("pfs-field", "pfs-field-sm", invalid && "is-invalid", rest.disabled && "is-disabled")}>
            <input name={name} defaultValue={answer.values?.[name] ?? defaultValue} aria-invalid={invalid || undefined} {...rest} className={cx("pfs-input", className)} />
        </span>
    );
}

/** Tablo hücresindeki etiketsiz seçim kutusu (ülke) */
export function CellSelect({ name, defaultValue = "", children, ...rest }: { name: string; defaultValue?: string; "aria-label": string } & Omit<ComponentProps<"select">, "name" | "defaultValue">) {
    const answer = useFormAnswer();
    const value = answer.values?.[name] ?? defaultValue;
    return (
        <span className="pfs-select-wrap is-block">
            <select key={value} name={name} defaultValue={value} aria-invalid={answer.field === name || undefined} {...rest} className="pfs-select">
                {children}
            </select>
            <Icon name="chevronDown" size={14} />
        </span>
    );
}

/** Çok satırlı yazı (adres, teslim alma açıklaması, seçim listesinin seçenekleri): paylaşılan alan, ayarların görünüşüyle */
export function TextArea({ fieldClassName, ...props }: TextAreaProps) {
    return <SharedTextArea {...props} fieldClassName={cx("pfss-area", fieldClassName)} />;
}
