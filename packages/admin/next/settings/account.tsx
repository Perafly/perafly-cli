import type { Metadata } from "next";
import { changePassword, updateAccount } from "../../actions/actions";
import { Notice } from "../../editor/shell/ui";
import { ActionForm, Input, SubmitButton } from "../../panel/components/ActionForm";
import { requireSession } from "../../panel/lib/session";
import { SETTINGS_HOME, SettingsColumn, SettingsHead, SettingsSection } from "../../panel/settings/parts";

export const metadata: Metadata = { title: "Hesabım" };

/* Oturumdaki kişinin kendi hesabı: adı ve parolası. Her rol açar; kişi yalnız kendi hesabını değiştirir. */
export default async function AccountPage() {
    const { session } = await requireSession();
    const who = [session.user?.email, session.role?.label].filter(Boolean).join(" · ");
    return (
        <SettingsColumn>
            <SettingsHead crumbs={[SETTINGS_HOME, { label: "Hesabım" }]} title="Hesabım" description={who || undefined} />
            <SettingsSection title="Bilgileriniz">
                <ActionForm action={updateAccount} className="pft-form">
                    <Input label="Adınız" name="name" type="text" autoComplete="name" maxLength={120} required defaultValue={session.user?.name ?? ""} hint="Siteyi düzenleyen diğer kişiler bu adı görür." />
                    <div className="pft-form-foot">
                        <SubmitButton className="pfs-btn pfs-btn-dark pfs-btn-upper">Kaydet</SubmitButton>
                    </div>
                </ActionForm>
            </SettingsSection>
            <SettingsSection title="Parola">
                <Notice kind="info">Parolanızı değiştirdiğinizde başka cihazlardaki oturumlarınız kapanır.</Notice>
                <ActionForm action={changePassword} className="pft-form">
                    <Input label="Şu anki parola" name="currentPassword" type="password" autoComplete="current-password" required />
                    <Input label="Yeni parola" name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={200} required hint="En az 8 karakter." />
                    <Input label="Yeni parola (tekrar)" name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={200} required />
                    <div className="pft-form-foot">
                        <SubmitButton className="pfs-btn pfs-btn-dark pfs-btn-upper">Parolayı değiştir</SubmitButton>
                    </div>
                </ActionForm>
            </SettingsSection>
        </SettingsColumn>
    );
}
