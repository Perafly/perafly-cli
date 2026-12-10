import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { canManageUsers, covers } from "@perafly/site";
import { deleteRole, saveRole } from "../../actions/actions";
import { LinkButton, Notice } from "../../editor/shell/ui";
import { ActionForm, Input, SubmitButton } from "../../panel/components/ActionForm";
import { GrantsEditor } from "../../panel/components/GrantsEditor";
import { NoAccess } from "../../panel/components/NoAccess";
import { readableCollections } from "../../panel/lib/load";
import { requireSession } from "../../panel/lib/session";
import { SETTINGS_HOME, SettingsColumn, SettingsCrumbs, SettingsHead, SettingsSection } from "../../panel/settings/parts";

type Props = { params: Promise<{ role: string }> };

const ROLES = { label: "Roller", href: "/admin/settings/roles" };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { role } = await params;
    return { title: role === "new" ? "Yeni rol" : `Rol: ${role}` };
}

/*
 * Tek bir rol: yeni bir rol (`/admin/settings/roles/new`) ya da adıyla var olan bir rol. Kaydetmek ve silmek Roller'e
 * döner; sonucu orası gösterir (../../actions/actions.ts `saveRole`, `deleteRole`).
 */
export default async function RolePage({ params }: Props) {
    const { perafly, session } = await requireSession();
    if (!canManageUsers(session.grants)) {
        return (
            <SettingsColumn>
                <SettingsCrumbs crumbs={[SETTINGS_HOME, ROLES]} />
                <NoAccess what="rolleri görüp değiştirebilir" />
            </SettingsColumn>
        );
    }
    const { role: name } = await params;
    const [roles, collections] = await Promise.all([perafly.roles.list(), readableCollections()]);
    const role = name === "new" ? null : roles.find((entry) => entry.name === name);
    if (role === undefined) notFound();
    // API'nin kaydı reddedeceği yerde salt okunur: yerleşik rol ve bu kullanıcıdan fazla izni olan her rol
    const locked = role !== null && (role.system || !covers(session.grants, role.grants));
    const title = role ? role.label : "Yeni rol";

    return (
        <SettingsColumn>
            <SettingsHead crumbs={[SETTINGS_HOME, ROLES, { label: title }]} title={title} description="Bu role sahip kişilerin hangi içerikte neler yapabileceğini seçin." />
            {role && locked ? <Notice kind="info">{role.system ? "Yerleşik yönetici rolü değiştirilemez." : "Bu rolde sizin rolünüzde olmayan izinler var; bu yüzden onu değiştiremezsiniz."}</Notice> : null}
            <SettingsSection title="Rol">
                <ActionForm action={saveRole} className="pft-form" key={role?.id ?? "new"}>
                    {role ? (
                        <input type="hidden" name="role" value={role.name} />
                    ) : (
                        <Input
                            label="Kısa ad"
                            name="name"
                            type="text"
                            required
                            pattern="[a-z][a-z0-9_\-]{0,31}"
                            maxLength={32}
                            hint="Küçük harf (Türkçe karakter olmadan), rakam, - ve _ kullanın; harfle başlasın. Sonradan değiştirilemez."
                            autoCapitalize="none"
                            spellCheck={false}
                        />
                    )}
                    <Input label="Görünen ad" name="label" type="text" maxLength={80} defaultValue={role?.label ?? ""} hint="Kişilerin listelerde gördüğü ad." disabled={locked} />
                    <GrantsEditor grants={role?.grants ?? null} collections={collections.map((collection) => ({ name: collection.name, label: collection.label || collection.name }))} disabled={locked} />
                    {locked ? null : (
                        <div className="pft-form-foot">
                            <SubmitButton className="pfs-btn pfs-btn-dark pfs-btn-upper">{role ? "Kaydet" : "Rolü oluştur"}</SubmitButton>
                            <LinkButton href={ROLES.href} variant="outline" upper>
                                Vazgeç
                            </LinkButton>
                        </div>
                    )}
                </ActionForm>
            </SettingsSection>
            {role && !locked ? (
                <SettingsSection title="Rolü sil">
                    {role.userCount > 0 ? (
                        <Notice kind="info">{role.userCount} kişi bu role sahip. Rolü silmeden önce onlara başka bir rol verin.</Notice>
                    ) : (
                        <details className="pft-danger">
                            <summary className="pfs-btn pfs-btn-danger pfs-btn-upper">Sil</summary>
                            <div className="pft-danger-body">
                                <p>Bu rol kalıcı olarak silinir.</p>
                                <ActionForm action={deleteRole}>
                                    <input type="hidden" name="role" value={role.name} />
                                    <SubmitButton className="pfs-btn pfs-btn-danger pfs-btn-solid">Bu rolü sil</SubmitButton>
                                </ActionForm>
                            </div>
                        </details>
                    )}
                </SettingsSection>
            ) : null}
        </SettingsColumn>
    );
}
