"use client";

/*
 * Bir kez gösterilen imza sırrı: uzantı bağlanınca ya da sırrı yenilenince işlemin cevabında gelir
 * (../../../actions/storeExtensions.ts, `FormState.secret`: ../../lib/state.ts). İçinde durduğu formun son cevabını okur; sır yalnız o cevaptadır
 * (sayfa yeniden açılınca görünmez, API onu bir daha vermez). Değer gizli yazılır, "Göster" açar, "Kopyala" panoya alır.
 */
import { texts } from "../../../i18n";
import { useFormAnswer } from "../../components/ActionForm";
import { CopyField } from "../../components/StoreInputs";
import type { FormState } from "../../lib/state";

const T = texts({
    tr: {
        title: "İmza sırrını şimdi kopyalayın",
        text: "Bu sır yalnız bu kez gösterilir. Gönderilen her isteğin imzasını onunla doğrularsınız; kaybederseniz yenisini oluşturun.",
        label: "İmza sırrı",
    },
    en: {
        title: "Copy the signing secret now",
        text: "This secret is shown only this once. Use it to verify the signature of every request sent to you; if you lose it, create a new one.",
        label: "Signing secret",
    },
});

export function SecretPanel() {
    const answer: FormState = useFormAnswer();
    const secret = typeof answer.secret === "string" && answer.secret ? answer.secret : null;
    if (!secret) return null;
    return (
        <div className="pfd-secret" role="region" aria-label={T.title}>
            <p className="pfd-secret-title">{T.title}</p>
            <p className="pfd-secret-text">{T.text}</p>
            <CopyField value={secret} label={T.label} secret />
        </div>
    );
}
