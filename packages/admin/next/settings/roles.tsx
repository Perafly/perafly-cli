import type { Metadata } from "next";
import { canManageUsers, covers } from "@perafly/site";
import { LinkButton, Notice } from "../../editor/shell/ui";
import { NoAccess } from "../../panel/components/NoAccess";
import { describeGrants } from "../../panel/lib/grants";
import { readableCollections } from "../../panel/lib/load";
import { requireSession } from "../../panel/lib/session";
import { SETTINGS_HOME, SettingsColumn, SettingsCrumbs, SettingsHead, SettingsSection } from "../../panel/settings/parts";

export const metadata: Metadata = { title: "Roller" };

/** Rol formu işini bitirince buraya döner ve ne olduğunu adresle söyler (../../actions/actions.ts `saveRole`, `deleteRole`) */
const DONE: Record<string, string> = { created: "Rol oluşturuldu.", saved: "Rol kaydedildi.", deleted: "Rol silindi." };

const CRUMBS = [SETTINGS_HOME, { label: "Roller" }];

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
                <NoAccess what="rolleri görüp değiştirebilir" />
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
                title="Roller"
                description="Bir rol, ona sahip kişilerin hangi içerikte neler yapabileceğini belirler."
                actions={
                    <>
                        <LinkButton href="/admin/settings/roles/new" upper>
                            Yeni rol
                        </LinkButton>
                        <LinkButton href="/admin/settings/users" variant="outline" upper>
                            Kullanıcılar
                        </LinkButton>
                    </>
                }
            />
            {notice ? <Notice kind="ok">{notice}</Notice> : null}
            <SettingsSection title="Tüm roller">
                <ul className="pft-rows">
                    {roles.map((role) => {
                        const open = !role.system && covers(session.grants, role.grants);
                        return (
                            <li key={role.id} className="pft-row">
                                <div className="pft-row-main">
                                    <p className="pft-row-title">
                                        {role.label}{" "}
                                        <span className="pft-muted">
                                            · {role.userCount} kişi
                                            {role.system ? " · yerleşik" : ""}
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
                                        <LinkButton href={`/admin/settings/roles/${role.name}`} variant="outline" size="sm" upper aria-label={`${role.label} rolünü düzenle`}>
                                            Düzenle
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
