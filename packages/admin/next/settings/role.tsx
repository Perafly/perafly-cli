import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { canManageUsers, covers } from "@perafly/site";
import { deleteRole, saveRole } from "../../actions/actions";
import { LinkButton, Notice } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import { ActionForm, Input, SubmitButton } from "../../panel/components/ActionForm";
import { GrantsEditor } from "../../panel/components/GrantsEditor";
import { NoAccess } from "../../panel/components/NoAccess";
import { readableCollections } from "../../panel/lib/load";
import { requireSession } from "../../panel/lib/session";
import { SETTINGS_HOME, SettingsColumn, SettingsCrumbs, SettingsHead, SettingsSection } from "../../panel/settings/parts";

const T = texts({
    tr: {
        roles: "Roller",
        create: "Yeni rol",
        role: (name: string) => `Rol: ${name}`,
        what: "rolleri görüp değiştirebilir",
        description: "Bu role sahip kişilerin hangi içerikte neler yapabileceğini seçin.",
        system: "Yerleşik yönetici rolü değiştirilemez.",
        wider: "Bu rolde sizin rolünüzde olmayan izinler var; bu yüzden onu değiştiremezsiniz.",
        section: "Rol",
        name: "Kısa ad",
        nameHint: "Küçük harf (Türkçe karakter olmadan), rakam, - ve _ kullanın; harfle başlasın. Sonradan değiştirilemez.",
        label: "Görünen ad",
        labelHint: "Kişilerin listelerde gördüğü ad.",
        save: "Kaydet",
        createRole: "Rolü oluştur",
        cancel: "Vazgeç",
        deleteTitle: "Rolü sil",
        inUse: (count: number) => `${count} kişi bu role sahip. Rolü silmeden önce onlara başka bir rol verin.`,
        delete: "Sil",
        deleteText: "Bu rol kalıcı olarak silinir.",
        deleteRole: "Bu rolü sil",
    },
    en: {
        roles: "Roles",
        create: "New role",
        role: (name: string) => `Role: ${name}`,
        what: "see and change roles",
        description: "Choose what the people who have this role can do in each type of content.",
        system: "The built-in admin role can't be changed.",
        wider: "This role has permissions your own role doesn't have, so you can't change it.",
        section: "Role",
        name: "Short name",
        nameHint: "Use lowercase letters (no accented letters), digits, - and _; start with a letter. It can't be changed later.",
        label: "Display name",
        labelHint: "The name people see in lists.",
        save: "Save",
        createRole: "Create role",
        cancel: "Cancel",
        deleteTitle: "Delete role",
        inUse: (count: number) =>
            count === 1 ? "1 person has this role. Give them another role before deleting it." : `${count} people have this role. Give them another role before deleting it.`,
        delete: "Delete",
        deleteText: "This role will be deleted permanently.",
        deleteRole: "Delete this role",
    },
});

type Props = { params: Promise<{ role: string }> };

const ROLES = { label: T.roles, href: "/admin/settings/roles" };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { role } = await params;
    return { title: role === "new" ? T.create : T.role(role) };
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
                <NoAccess what={T.what} />
            </SettingsColumn>
        );
    }
    const { role: name } = await params;
    const [roles, collections] = await Promise.all([perafly.roles.list(), readableCollections()]);
    const role = name === "new" ? null : roles.find((entry) => entry.name === name);
    if (role === undefined) notFound();
    // API'nin kaydı reddedeceği yerde salt okunur: yerleşik rol ve bu kullanıcıdan fazla izni olan her rol
    const locked = role !== null && (role.system || !covers(session.grants, role.grants));
    const title = role ? role.label : T.create;

    return (
        <SettingsColumn>
            <SettingsHead crumbs={[SETTINGS_HOME, ROLES, { label: title }]} title={title} description={T.description} />
            {role && locked ? <Notice kind="info">{role.system ? T.system : T.wider}</Notice> : null}
            <SettingsSection title={T.section}>
                <ActionForm action={saveRole} className="pft-form" key={role?.id ?? "new"}>
                    {role ? (
                        <input type="hidden" name="role" value={role.name} />
                    ) : (
                        <Input label={T.name} name="name" type="text" required pattern="[a-z][a-z0-9_\-]{0,31}" maxLength={32} hint={T.nameHint} autoCapitalize="none" spellCheck={false} />
                    )}
                    <Input label={T.label} name="label" type="text" maxLength={80} defaultValue={role?.label ?? ""} hint={T.labelHint} disabled={locked} />
                    <GrantsEditor grants={role?.grants ?? null} collections={collections.map((collection) => ({ name: collection.name, label: collection.label || collection.name }))} disabled={locked} />
                    {locked ? null : (
                        <div className="pft-form-foot">
                            <SubmitButton className="pfs-btn pfs-btn-dark pfs-btn-upper">{role ? T.save : T.createRole}</SubmitButton>
                            <LinkButton href={ROLES.href} variant="outline" upper>
                                {T.cancel}
                            </LinkButton>
                        </div>
                    )}
                </ActionForm>
            </SettingsSection>
            {role && !locked ? (
                <SettingsSection title={T.deleteTitle}>
                    {role.userCount > 0 ? (
                        <Notice kind="info">{T.inUse(role.userCount)}</Notice>
                    ) : (
                        <details className="pft-danger">
                            <summary className="pfs-btn pfs-btn-danger pfs-btn-upper">{T.delete}</summary>
                            <div className="pft-danger-body">
                                <p>{T.deleteText}</p>
                                <ActionForm action={deleteRole}>
                                    <input type="hidden" name="role" value={role.name} />
                                    <SubmitButton className="pfs-btn pfs-btn-danger pfs-btn-solid">{T.deleteRole}</SubmitButton>
                                </ActionForm>
                            </div>
                        </details>
                    )}
                </SettingsSection>
            ) : null}
        </SettingsColumn>
    );
}
