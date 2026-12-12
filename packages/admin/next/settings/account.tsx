import type { Metadata } from "next";
import { changePassword, updateAccount } from "../../actions/actions";
import { Notice } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import { ActionForm, Input, SubmitButton } from "../../panel/components/ActionForm";
import { requireSession } from "../../panel/lib/session";
import { SETTINGS_HOME, SettingsColumn, SettingsHead, SettingsSection } from "../../panel/settings/parts";

const T = texts({
    tr: {
        title: "Hesabım",
        details: "Bilgileriniz",
        name: "Adınız",
        nameHint: "Siteyi düzenleyen diğer kişiler bu adı görür.",
        save: "Kaydet",
        password: "Parola",
        sessions: "Parolanızı değiştirdiğinizde başka cihazlardaki oturumlarınız kapanır.",
        current: "Şu anki parola",
        next: "Yeni parola",
        nextHint: "En az 8 karakter.",
        confirm: "Yeni parola (tekrar)",
        change: "Parolayı değiştir",
    },
    en: {
        title: "My account",
        details: "Your details",
        name: "Your name",
        nameHint: "Other people who edit the site see this name.",
        save: "Save",
        password: "Password",
        sessions: "When you change your password, you're signed out on your other devices.",
        current: "Current password",
        next: "New password",
        nextHint: "At least 8 characters.",
        confirm: "New password (again)",
        change: "Change password",
    },
});

export const metadata: Metadata = { title: T.title };

/* Oturumdaki kişinin kendi hesabı: adı ve parolası. Her rol açar; kişi yalnız kendi hesabını değiştirir. */
export default async function AccountPage() {
    const { session } = await requireSession();
    const who = [session.user?.email, session.role?.label].filter(Boolean).join(" · ");
    return (
        <SettingsColumn>
            <SettingsHead crumbs={[SETTINGS_HOME, { label: T.title }]} title={T.title} description={who || undefined} />
            <SettingsSection title={T.details}>
                <ActionForm action={updateAccount} className="pft-form">
                    <Input label={T.name} name="name" type="text" autoComplete="name" maxLength={120} required defaultValue={session.user?.name ?? ""} hint={T.nameHint} />
                    <div className="pft-form-foot">
                        <SubmitButton className="pfs-btn pfs-btn-dark pfs-btn-upper">{T.save}</SubmitButton>
                    </div>
                </ActionForm>
            </SettingsSection>
            <SettingsSection title={T.password}>
                <Notice kind="info">{T.sessions}</Notice>
                <ActionForm action={changePassword} className="pft-form">
                    <Input label={T.current} name="currentPassword" type="password" autoComplete="current-password" required />
                    <Input label={T.next} name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={200} required hint={T.nextHint} />
                    <Input label={T.confirm} name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={200} required />
                    <div className="pft-form-foot">
                        <SubmitButton className="pfs-btn pfs-btn-dark pfs-btn-upper">{T.change}</SubmitButton>
                    </div>
                </ActionForm>
            </SettingsSection>
        </SettingsColumn>
    );
}
