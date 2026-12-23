"use client";

/*
 * Etiketli çok satırlı yazı alanı: panelin sabit form girdileri gibi (./ActionForm.tsx `Input`, `Select`) hatadan sonra
 * kişinin yazdığını gösterir. React formu işlemden sonra sıfırlar; bu yüzden varsayılan değer formun cevabından okunur
 * (`useFormAnswer`) ve hata o alanı adlandırıyorsa alan işaretlenir. Gerçek bir `textarea`dır: JavaScript'siz de gönderilir.
 *
 * Mağaza ayarları (../store/settings/Controls.tsx), siparişler (../store/orders/Fields.tsx) ve kategori paneli
 * (../store/products/CategorySheet.tsx) bunu kullanır.
 */
import { useId, type ComponentProps } from "react";
import { cx } from "../../editor/shell/ui";
import { useFormAnswer } from "./ActionForm";
import "../styles/fields.css";

export type TextAreaProps = {
    label: string;
    name: string;
    hint?: string;
    defaultValue?: string;
    /** Etiket yalnız ekran okuyucuya */
    hideLabel?: boolean;
    /** Alanın çerçevesine eklenen sınıf (`pfs-field-sm`, ekranın kendi sınıfı) */
    fieldClassName?: string;
} & Omit<ComponentProps<"textarea">, "name" | "defaultValue">;

export function TextArea({ label, name, hint, defaultValue = "", hideLabel, fieldClassName, rows = 3, className, ...rest }: TextAreaProps) {
    const answer = useFormAnswer();
    const hintId = useId();
    const invalid = answer.field === name;
    return (
        <label className="pfc-field">
            <span className={hideLabel ? "pfs-vh" : "pfc-label"}>{label}</span>
            {/* `pfs-field-multi`: çerçeve satır sayısı kadar uzar (yoksa tek satırlık girdinin 44 pikseline sıkışır) */}
            <span className={cx("pfs-field", "pfs-field-multi", fieldClassName, invalid && "is-invalid", rest.disabled && "is-disabled")}>
                <textarea
                    name={name}
                    rows={rows}
                    defaultValue={answer.values?.[name] ?? defaultValue}
                    aria-invalid={invalid || undefined}
                    aria-describedby={hint ? hintId : undefined}
                    {...rest}
                    className={cx("pfs-input", className)}
                />
            </span>
            {hint ? (
                <span className="pfc-help" id={hintId}>
                    {hint}
                </span>
            ) : null}
        </label>
    );
}
