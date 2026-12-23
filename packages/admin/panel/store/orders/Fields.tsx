"use client";

/*
 * Siparişler ekranlarının küçük form girdileri: çok satırlı yazı (paylaşılan) ve onay kutusu. İkisi de panelin sabit form girdileri
 * gibidir (../../components/ActionForm.tsx `Input`): hatadan sonra kişinin yazdığı ya da seçtiği kalır (React formu
 * işlemden sonra sıfırlar; değer formun cevabından okunur), alanı adlandıran hata alanı işaretler.
 */
import { useId } from "react";
import { useFormAnswer } from "../../components/ActionForm";
import "../../styles/fields.css";

/** Etiketli çok satırlı yazı alanı (paylaşılan alan: ../../components/TextArea.tsx) */
export { TextArea } from "../../components/TextArea";

/**
 * Onay kutusu. İşaretsiz kutu formda hiç yoktur: hatadan sonraki cevapta adı yoksa kişi kutuyu boş bırakmıştır (cevap
 * varken, `values` gönderilen her şeydir).
 */
export function CheckBox({ label, name, defaultChecked = false, hint, disabled }: { label: string; name: string; defaultChecked?: boolean; hint?: string; disabled?: boolean }) {
    const answer = useFormAnswer();
    const hintId = useId();
    const on = answer.values ? answer.values[name] === "on" : defaultChecked;
    return (
        <span className="pfso-check">
            <label className="pfc-check">
                <input key={String(on)} type="checkbox" name={name} defaultChecked={on} disabled={disabled} aria-describedby={hint ? hintId : undefined} />
                <span className="pfc-check-label">{label}</span>
            </label>
            {hint ? (
                <span className="pfc-help" id={hintId}>
                    {hint}
                </span>
            ) : null}
        </span>
    );
}
