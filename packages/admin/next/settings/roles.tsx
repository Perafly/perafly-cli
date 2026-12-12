import type { Metadata } from "next";
import { canManageUsers, covers } from "@perafly/site";
import { LinkButton, Notice } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import { NoAccess } from "../../panel/components/NoAccess";
import { describeGrants } from "../../panel/lib/grants";
import { readableCollections } from "../../panel/lib/load";
import { requireSession } from "../../panel/lib/session";
import { SETTINGS_HOME, SettingsColumn, SettingsCrumbs, SettingsHead, SettingsSection } from "../../panel/settings/parts";

const T = texts({
    tr: {
        title: "Roller",
        done: { created: "Rol oluşturuldu.", saved: "Rol kaydedildi.", deleted: "Rol silindi." } as Record<string, string>,
        what: "rolleri görüp değiştirebilir",
        description: "Bir rol, ona sahip kişilerin hangi içerikte neler yapabileceğini belirler.",
        create: "Yeni rol",
        users: "Kullanıcılar",
        all: "Tüm roller",
        people: (count: number) => `· ${count} kişi`,
        builtin: " · yerleşik",
        editOf: (label: string) => `${label} rolünü düzenle`,
        edit: "Düzenle",
    },
    en: {
        title: "Roles",
        done: { created: "Role created.", saved: "Role saved.", deleted: "Role deleted." },
        what: "see and change roles",
        description: "A role sets what the people who have it can do in each type of content.",
        create: "New role",
        users: "Users",
        all: "All roles",
        people: (count: number) => `· ${count} ${count === 1 ? "person" : "people"}`,
        builtin: " · built-in",
        editOf: (label: string) => `Edit the ${label} role`,
        edit: "Edit",
    },
});

export const metadata: Metadata = { title: T.title };

/** Rol formu işini bitirince buraya döner ve ne olduğunu adresle söyler (../../actions/actions.ts `saveRole`, `deleteRole`) */
const DONE = T.done;

const CRUMBS = [SETTINGS_HOME, { label: T.title }];

/*
 * Roller kod değil, veridir: her biri, sahiplerinin hangi içerikte ne yapabileceğini, medyayla ve kullanıcılarla ne
 * yapabileceğini sayar. Yerleşik `admin` rolü her şeye sahiptir ve değiştirilemez; öbür her rol burada biçimlenir.
 * Kişi yalnız kendi rolünün kapsadığı bir rolü açıp değiştirebilir (`covers`); öbürleri listede görünür, açılmaz.
 */
export default async function RolesPage({ searchParams }: { searchParams: Promise<{ done?: string | string[] }> }) {
    const { perafly, session } = await requireSession();
    if (!canManageUsers(session.grants)) {
        return (
            <SettingsColumn>
                <SettingsCrumbs crumbs={CRUMBS} />
                <NoAccess what={T.what} />
            </SettingsColumn>
        );
    }
    const [roles, collections, { done }] = await Promise.all([perafly.roles.list(), readableCollections(), searchParams]);
    const labels = Object.fromEntries(collections.map((collection) => [collection.name, collection.label || collection.name]));
    const notice = typeof done === "string" ? DONE[done] : undefined;
    return (
        <SettingsColumn>
            <SettingsHead
                crumbs={CRUMBS}
                title={T.title}
                description={T.description}
                actions={
                    <>
                        <LinkButton href="/admin/settings/roles/new" upper>
                            {T.create}
                        </LinkButton>
                        <LinkButton href="/admin/settings/users" variant="outline" upper>
                            {T.users}
                        </LinkButton>
                    </>
                }
            />
            {notice ? <Notice kind="ok">{notice}</Notice> : null}
            <SettingsSection title={T.all}>
                <ul className="pft-rows">
                    {roles.map((role) => {
                        const open = !role.system && covers(session.grants, role.grants);
                        return (
                            <li key={role.id} className="pft-row">
                                <div className="pft-row-main">
                                    <p className="pft-row-title">
                                        {role.label}{" "}
                                        <span className="pft-muted">
                                            {T.people(role.userCount)}
                                            {role.system ? T.builtin : ""}
                                        </span>
                                    </p>
                                    <ul className="pft-grant-lines">
                                        {describeGrants(role.grants, labels).map((line) => (
                                            <li key={line}>{line}</li>
                                        ))}
                                    </ul>
                                </div>
                                {open ? (
                                    <div className="pft-row-side">
                                        <LinkButton href={`/admin/settings/roles/${role.name}`} variant="outline" size="sm" upper aria-label={T.editOf(role.label)}>
                                            {T.edit}
                                        </LinkButton>
                                    </div>
                                ) : null}
                            </li>
                        );
                    })}
                </ul>
            </SettingsSection>
        </SettingsColumn>
    );
}
