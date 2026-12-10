import type { Metadata } from "next";
import { Link } from "../../editor/shell/Link";
import { redirect } from "next/navigation";
import { signIn } from "../../actions/actions";
import { ActionForm, Input, SubmitButton } from "../../panel/components/ActionForm";
import { ADMIN, getSession } from "../../panel/lib/session";

export const metadata: Metadata = { title: "Giriş yap" };

/* Oturum açma. Oturumu olan doğrudan panele gider; işlem (`signIn`) başarıda panele yönlendirir, hatada formda söyler. */
export default async function LoginPage() {
    if (await getSession()) redirect(ADMIN);
    return (
        <>
            <h1 className="pfu-title">Giriş yap</h1>
            <p className="pfu-text">Siteyi düzenlemek için e-posta adresiniz ve parolanızla girin.</p>
            <ActionForm action={signIn} className="pfu-form">
                <Input label="E-posta" name="email" type="email" autoComplete="username" required autoFocus />
                <Input label="Parola" name="password" type="password" autoComplete="current-password" required />
                <SubmitButton className="pfs-btn pfs-btn-dark pfs-btn-lg pfs-btn-block">Giriş yap</SubmitButton>
            </ActionForm>
            <p className="pfu-links">
                <Link href="/admin/forgot-password">Parolanızı mı unuttunuz?</Link>
            </p>
        </>
    );
}
