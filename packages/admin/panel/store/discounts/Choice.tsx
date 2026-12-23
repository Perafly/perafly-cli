"use client";

/*
 * İndirim düzenleyicisinin seçimleri: tek seçimli düğme grubu (kod ya da kendiliğinden, tür, kapsam) ve onay kutusu.
 * Gerçek `radio` ve `checkbox` girdileridir: JavaScript'siz gönderilir. Hatadan sonra kişinin seçtiği yeniden görünür
 * (`useFormAnswer`); React formu işlemden sonra sıfırlar ve girdiler varsayılanlarını o yanıttan alır.
 *
 * Seçime bağlı bölümlerin görünüp gizlenmesi CSS'tedir (./discounts.css `:has()`): JavaScript gerekmez.
 */
import { useId } from "react";
import { useFormAnswer } from "../../components/ActionForm";
import "./discounts.css";

export interface ChoiceOption {
    value: string;
    label: string;
    help?: string;
}

/** Tek seçimli grup; `legend` grubun adıdır (ekran okuyucu onu okur) */
export function Choice({ name, legend, options, defaultValue, hint }: { name: string; legend: string; options: readonly ChoiceOption[]; defaultValue: string; hint?: string }) {
    const answer = useFormAnswer();
    const hintId = useId();
    const value = answer.values?.[name] ?? defaultValue;
    const invalid = answer.field === name;
    return (
        <fieldset className="pfsd-choice" aria-describedby={hint ? hintId : undefined}>
            <legend className="pfc-label">{legend}</legend>
            <div className="pfsd-choice-options">
                {options.map((option) => (
                    <label key={option.value} className="pfsd-choice-option">
                        <input type="radio" name={name} value={option.value} defaultChecked={option.value === value} aria-invalid={invalid || undefined} />
                        <span className="pfsd-choice-text">
                            <span className="pfsd-choice-label">{option.label}</span>
                            {option.help ? <span className="pfc-help">{option.help}</span> : null}
                        </span>
                    </label>
                ))}
            </div>
            {hint ? (
                <span className="pfc-help" id={hintId}>
                    {hint}
                </span>
            ) : null}
        </fieldset>
    );
}

/** Onay kutusu ve açıklaması; işaretliyse `on` gönderilir */
export function Check({ name, label, help, defaultChecked }: { name: string; label: string; help?: string; defaultChecked: boolean }) {
    const answer = useFormAnswer();
    const helpId = useId();
    const checked = answer.values ? answer.values[name] === "on" : defaultChecked;
    return (
        <label className="pfsd-check">
            <input type="checkbox" name={name} defaultChecked={checked} aria-describedby={help ? helpId : undefined} aria-invalid={answer.field === name || undefined} />
            <span className="pfsd-choice-text">
                <span className="pfsd-choice-label">{label}</span>
                {help ? (
                    <span className="pfc-help" id={helpId}>
                        {help}
                    </span>
                ) : null}
            </span>
        </label>
    );
}
