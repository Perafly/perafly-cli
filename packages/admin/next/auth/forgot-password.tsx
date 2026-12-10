import type { Metadata } from "next";
import { Link } from "../../editor/shell/Link";
import { requestPasswordReset } from "../../actions/actions";
import { ActionForm, Input, SubmitButton } from "../../panel/components/ActionForm";

export const metadata: Metadata = { title: "Parolanızı mı unuttunuz?" };

/* Parola belirleme bağlantısı ister. Cevap, adres kimin olursa olsun aynıdır (`requestPasswordReset`). */
export default function ForgotPasswordPage() {
    return (
        <>
            <h1 className="pfu-title">Parolanızı sıfırlayın</h1>
            <p className="pfu-text">E-posta adresinizi yazın; yeni bir parola belirlemeniz için size bir bağlantı gönderelim. Bağlantı bir saat geçerlidir.</p>
            <ActionForm action={requestPasswordReset} className="pfu-form">
                <Input label="E-posta" name="email" type="email" autoComplete="username" required autoFocus />
                <SubmitButton className="pfs-btn pfs-btn-dark pfs-btn-lg pfs-btn-block">Bağlantıyı gönder</SubmitButton>
            </ActionForm>
            <p className="pfu-links">
                <Link href="/admin/login">Giriş sayfasına dön</Link>
            </p>
        </>
    );
}
