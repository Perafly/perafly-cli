import type { Metadata } from "next";
import { Link } from "../../editor/shell/Link";
import { requestPasswordReset } from "../../actions/actions";
import { texts } from "../../i18n";
import { ActionForm, Input, SubmitButton } from "../../panel/components/ActionForm";

const T = texts({
    tr: {
        meta: "Parolanızı mı unuttunuz?",
        title: "Parolanızı sıfırlayın",
        text: "E-posta adresinizi yazın; yeni bir parola belirlemeniz için size bir bağlantı gönderelim. Bağlantı bir saat geçerlidir.",
        email: "E-posta",
        send: "Bağlantıyı gönder",
        back: "Giriş sayfasına dön",
    },
    en: {
        meta: "Forgot your password?",
        title: "Reset your password",
        text: "Enter your email address and we'll send you a link to set a new password. The link is valid for one hour.",
        email: "Email",
        send: "Send link",
        back: "Back to sign in",
    },
});

export const metadata: Metadata = { title: T.meta };

/* Parola belirleme bağlantısı ister. Cevap, adres kimin olursa olsun aynıdır (`requestPasswordReset`). */
export default function ForgotPasswordPage() {
    return (
        <>
            <h1 className="pfu-title">{T.title}</h1>
            <p className="pfu-text">{T.text}</p>
            <ActionForm action={requestPasswordReset} className="pfu-form">
                <Input label={T.email} name="email" type="email" autoComplete="username" required autoFocus />
                <SubmitButton className="pfs-btn pfs-btn-dark pfs-btn-lg pfs-btn-block">{T.send}</SubmitButton>
            </ActionForm>
            <p className="pfu-links">
                <Link href="/admin/login">{T.back}</Link>
            </p>
        </>
    );
}
