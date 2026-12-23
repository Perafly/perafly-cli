/*
 * Mağaza ayarları sayfalarının ortak parçaları (../../../next/settings/store/*): pencereli işlemden dönüşün iletisi,
 * formun altındaki "Kaydet", adres sorgusunun okunması ve salt okunur bilgi satırı. Sunucuda çizilirler.
 */
import type { ReactNode } from "react";
import { Notice } from "../../../editor/shell/ui";
import { texts } from "../../../i18n";
import { ActionForm, SubmitButton } from "../../components/ActionForm";
import { ConfirmSubmit } from "../../components/ConfirmSubmit";
import type { FormState } from "../../lib/state";
import "../../styles/list.css";
import "./settings.css";

const T = texts({
    tr: { saved: "Kaydedildi.", deleted: "Silindi.", save: "Kaydet" },
    en: { saved: "Saved.", deleted: "Deleted.", save: "Save" },
});

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Adres sorgusunda tek değer */
export const queryValue = (query: Record<string, string | string[] | undefined>, name: string): string | null => {
    const value = query[name];
    const first = Array.isArray(value) ? value[0] : value;
    return typeof first === "string" && first !== "" ? first : null;
};

/** Pencereli işlemden dönüş (`?done=saved|deleted`): ekran okuyucuya da okunan ileti */
export function DoneNotice({ done }: { done: string | null }) {
    if (done !== "saved" && done !== "deleted") return null;
    return (
        <div className="pfss-done">
            <Notice kind="ok">{done === "saved" ? T.saved : T.deleted}</Notice>
        </div>
    );
}

/** Formun "Kaydet"i: yalnız değişiklik varken açık; rol yazamıyorsa hiç yok */
export function SaveFoot({ mayEdit, form }: { mayEdit: boolean; form?: string }) {
    if (!mayEdit) return null;
    return (
        <div className="pft-section pft-form-foot">
            <SubmitButton whenChanged form={form}>
                {T.save}
            </SubmitButton>
        </div>
    );
}

/**
 * Yan pencerenin alt satırı: düzenlenen ögede solda "Sil" (kendi formu: formlar iç içe olamaz), sağda pencerenin formunu
 * gönderen "Kaydet" (`form` ile bağlı; JavaScript'siz de çalışır).
 */
export function SheetActions({ form, remove }: { form: string; remove?: { action: (state: FormState, form: FormData) => Promise<FormState>; name: string; value: string; confirm: string; label: string } }) {
    return (
        <>
            {remove ? (
                <ActionForm action={remove.action} className="pfss-sheet-delete">
                    <input type="hidden" name={remove.name} value={remove.value} />
                    <ConfirmSubmit message={remove.confirm} variant="danger">
                        {remove.label}
                    </ConfirmSubmit>
                </ActionForm>
            ) : null}
            <SubmitButton form={form}>{T.save}</SubmitButton>
        </>
    );
}

/** Boş liste: kısa başlık, tek cümle ve (yazabilen role) ekleme düğmesi */
export function EmptyList({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
    return (
        <div className="pfc-empty">
            <p className="pfc-empty-title">{title}</p>
            <p className="pfc-empty-text">{text}</p>
            {action ? <div className="pfc-empty-action">{action}</div> : null}
        </div>
    );
}

/** Salt okunur satır: başlık, açıklama ve sağda değer */
export function InfoRow({ title, text, side }: { title: string; text?: ReactNode; side?: ReactNode }) {
    return (
        <li className="pft-row">
            <div className="pft-row-main">
                <p className="pft-row-title">{title}</p>
                {text ? <p className="pft-row-text">{text}</p> : null}
            </div>
            {side !== undefined ? <div className="pft-row-side">{side}</div> : null}
        </li>
    );
}
