import type { Metadata } from "next";
import { Link } from "../../editor/shell/Link";
import { redirect } from "next/navigation";
import { signIn } from "../../actions/actions";
import { texts } from "../../i18n";
import { ActionForm, Input, SubmitButton } from "../../panel/components/ActionForm";
import { ADMIN, getSession } from "../../panel/lib/session";

const T = texts({
    tr: {
        title: "Giriş yap",
        text: "Siteyi düzenlemek için e-posta adresiniz ve parolanızla girin.",
        email: "E-posta",
        password: "Parola",
        forgot: "Parolanızı mı unuttunuz?",
    },
    en: {
        title: "Sign in",
        text: "Sign in with your email address and password to edit the site.",
        email: "Email",
        password: "Password",
        forgot: "Forgot your password?",
    },
});

export const metadata: Metadata = { title: T.title };

/* Oturum açma. Oturumu olan doğrudan panele gider; işlem (`signIn`) başarıda panele yönlendirir, hatada formda söyler. */
export default async function LoginPage() {
    if (await getSession()) redirect(ADMIN);
    return (
        <>
            <h1 className="pfu-title">{T.title}</h1>
            <p className="pfu-text">{T.text}</p>
            <ActionForm action={signIn} className="pfu-form">
                <Input label={T.email} name="email" type="email" autoComplete="username" required autoFocus />
                <Input label={T.password} name="password" type="password" autoComplete="current-password" required />
                <SubmitButton className="pfs-btn pfs-btn-dark pfs-btn-lg pfs-btn-block">{T.title}</SubmitButton>
            </ActionForm>
            <p className="pfu-links">
                <Link href="/admin/forgot-password">{T.forgot}</Link>
            </p>
        </>
    );
}
