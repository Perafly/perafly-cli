import type { Metadata } from "next";
import { Link } from "../../editor/shell/Link";
import { setPassword } from "../../actions/actions";
import { ActionForm, Input, SubmitButton } from "../../panel/components/ActionForm";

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
    return { title: usable((await searchParams).token) ? "Parolanızı belirleyin" : "Bağlantı geçerli değil" };
}

export default async function SetPasswordPage({ searchParams }: Props) {
    const { token } = await searchParams;
    if (!usable(token)) {
        return (
            <>
                <h1 className="pfu-title">Bu bağlantı geçerli değil</h1>
                <p className="pfu-text">E-postanızdaki bağlantıyı yeniden açın ya da yeni bir bağlantı isteyin.</p>
                <p className="pfu-links">
                    <Link href="/admin/forgot-password">Yeni bağlantı iste</Link>
                </p>
            </>
        );
    }
    return (
        <>
            <h1 className="pfu-title">Parolanızı belirleyin</h1>
            <ActionForm action={setPassword} className="pfu-form">
                <input type="hidden" name="token" value={token} />
                <Input label="Adınız" name="name" type="text" autoComplete="name" hint="İsteğe bağlı. Siteyi düzenleyen diğer kişiler görür." />
                <Input label="Parola" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={200} required hint="En az 8 karakter." />
                <Input label="Parola (tekrar)" name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={200} required />
                <SubmitButton className="pfs-btn pfs-btn-dark pfs-btn-lg pfs-btn-block">Kaydet ve giriş yap</SubmitButton>
            </ActionForm>
            <p className="pfu-links">
                <Link href="/admin/forgot-password">Bağlantı çalışmıyor mu? Yenisini isteyin</Link>
            </p>
        </>
    );
}
