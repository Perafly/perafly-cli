import type { Metadata } from "next";
import { Link } from "../../editor/shell/Link";
import { setPassword } from "../../actions/actions";
import { texts } from "../../i18n";
import { ActionForm, Input, SubmitButton } from "../../panel/components/ActionForm";

const T = texts({
    tr: {
        title: "Parolanızı belirleyin",
        invalidMeta: "Bağlantı geçerli değil",
        invalid: "Bu bağlantı geçerli değil",
        invalidText: "E-postanızdaki bağlantıyı yeniden açın ya da yeni bir bağlantı isteyin.",
        request: "Yeni bağlantı iste",
        name: "Adınız",
        nameHint: "İsteğe bağlı. Siteyi düzenleyen diğer kişiler görür.",
        password: "Parola",
        passwordHint: "En az 8 karakter.",
        confirm: "Parola (tekrar)",
        save: "Kaydet ve giriş yap",
        broken: "Bağlantı çalışmıyor mu? Yenisini isteyin",
    },
    en: {
        title: "Set your password",
        invalidMeta: "Link not valid",
        invalid: "This link isn't valid",
        invalidText: "Open the link in your email again, or request a new one.",
        request: "Request a new link",
        name: "Your name",
        nameHint: "Optional. Other people who edit the site will see it.",
        password: "Password",
        passwordHint: "At least 8 characters.",
        confirm: "Password (again)",
        save: "Save and sign in",
        broken: "Link not working? Request a new one",
    },
});

/*
 * Davet ve parola sıfırlama bağlantılarının açtığı sayfa; proje bu sayfayı şöyle öğrenir:
 *
 *   perafly studio --set-password-path /admin/set-password
 *
 * Bağlantı `https://<site>/admin/set-password?token=pfi_…` biçimindedir. Belirteç tek kullanımlık bir kimlik
 * bilgisidir: yalnız formla sunucuya geri gider, başka hiçbir yere (panel başvuran olarak yalnız sitenin kökünü gönderir: `Referrer-Policy: strict-origin`,
 * bkz. next.config.ts).
 */
const TOKEN = /^pfi_[0-9A-Za-z]{16,128}$/;

type Props = { searchParams: Promise<{ token?: string | string[] }> };

const usable = (token: string | string[] | undefined): token is string => typeof token === "string" && TOKEN.test(token);

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
    return { title: usable((await searchParams).token) ? T.title : T.invalidMeta };
}

export default async function SetPasswordPage({ searchParams }: Props) {
    const { token } = await searchParams;
    if (!usable(token)) {
        return (
            <>
                <h1 className="pfu-title">{T.invalid}</h1>
                <p className="pfu-text">{T.invalidText}</p>
                <p className="pfu-links">
                    <Link href="/admin/forgot-password">{T.request}</Link>
                </p>
            </>
        );
    }
    return (
        <>
            <h1 className="pfu-title">{T.title}</h1>
            <ActionForm action={setPassword} className="pfu-form">
                <input type="hidden" name="token" value={token} />
                <Input label={T.name} name="name" type="text" autoComplete="name" hint={T.nameHint} />
                <Input label={T.password} name="password" type="password" autoComplete="new-password" minLength={8} maxLength={200} required hint={T.passwordHint} />
                <Input label={T.confirm} name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={200} required />
                <SubmitButton className="pfs-btn pfs-btn-dark pfs-btn-lg pfs-btn-block">{T.save}</SubmitButton>
            </ActionForm>
            <p className="pfu-links">
                <Link href="/admin/forgot-password">{T.broken}</Link>
            </p>
        </>
    );
}
