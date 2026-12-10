import type { Metadata } from "next";
import { canManageUsers, covers, type Role, type SiteUser } from "@perafly/site";
import { inviteUser, updateUser } from "../../actions/actions";
import { LinkButton, Notice } from "../../editor/shell/ui";
import { ActionForm, Input, Select, SubmitButton } from "../../panel/components/ActionForm";
import { NoAccess } from "../../panel/components/NoAccess";
import { requireSession } from "../../panel/lib/session";
import { SETTINGS_HOME, SettingsColumn, SettingsCrumbs, SettingsHead, SettingsSection } from "../../panel/settings/parts";

export const metadata: Metadata = { title: "Kullanıcılar" };

const STATUS: Record<SiteUser["status"], string> = { invited: "Davet edildi", active: "Etkin", disabled: "Kapalı" };

/** Son giriş: "9 Ara 2026 14:32", Türkiye saatiyle */
const WHEN = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" });

/** Dairedeki baş harfler: adın ilk ve son sözcüğünden, ad yoksa e-postadan */
const initials = (user: SiteUser): string => {
    const first = (text: string): string => Array.from(text)[0] ?? "";
    const words = user.name.trim().split(/\s+/).filter(Boolean);
    const letters = words.length ? `${first(words[0])}${words.length > 1 ? first(words[words.length - 1]) : ""}` : first(user.email);
    return letters.toLocaleUpperCase("tr");
};

const CRUMBS = [SETTINGS_HOME, { label: "Kullanıcılar" }];

/*
 * Bu panele (ve Stüdyo'ya) girebilen kişiler. Projenin site kullanıcılarıdır: yalnız bu projede vardırlar ve
 * yalnız rollerinin izin verdiğini yapabilirler.
 *
 * Kimse sahip olduğundan fazlasını veremez. `covers(mine, role.grants)` API'nin uyguladığı kuraldır; sayfa da yalnız
 * bu kullanıcının verebileceği rolleri sunar, rolü kendisininkinden geniş olan kişiler için denetim göstermez.
 *
 * Başvuru panelin izinler sayfası gibi dizilir: başta düğmeler, sonra kişilerin satırları (daire, ad ve e-posta, sağda
 * rol, altında satırın işlemleri), en altta davet formu.
 */
export default async function UsersPage() {
    const { perafly, session } = await requireSession();
    if (!canManageUsers(session.grants)) {
        return (
            <SettingsColumn>
                <SettingsCrumbs crumbs={CRUMBS} />
                <NoAccess what="kişi davet edip rollerini değiştirebilir" />
            </SettingsColumn>
        );
    }
    const [users, roles] = await Promise.all([perafly.users.list(), perafly.roles.list()]);
    const byId = new Map<string, Role>(roles.map((role) => [role.id, role]));
    const assignable = roles.filter((role) => covers(session.grants, role.grants));
    const manageable = (user: SiteUser): boolean => user.id !== session.user?.id && (!user.role || covers(session.grants, byId.get(user.role.id)?.grants));

    return (
        <SettingsColumn>
            <SettingsHead
                crumbs={CRUMBS}
                title="Kullanıcılar"
                description="Bu panele ve Stüdyo'ya girebilen kişiler. Her kişi yalnız rolünün izin verdiğini yapabilir."
                actions={
                    <>
                        {/* Aynı sayfadaki davet formuna gider: düz bağlantı, tarayıcı odağın başlangıcını da oraya taşır */}
                        <a className="pfs-btn pfs-btn-dark pfs-btn-upper" href="#davet">
                            Kişi davet et
                        </a>
                        <LinkButton href="/admin/settings/roles" variant="outline" upper>
                            Roller
                        </LinkButton>
                    </>
                }
            />

            {/* Her kişiye bir form: düğmeleri ne yapılacağını söyler (`intent`), satır tek bir yanıt gösterir */}
            <SettingsSection title={`Kişiler (${users.length})`}>
                <ul className="pft-people">
                    {users.map((user) => {
                        const self = user.id === session.user?.id;
                        const who = (
                            <>
                                <span className="pft-avatar" aria-hidden="true">
                                    {initials(user)}
                                </span>
                                <div className="pft-person-main">
                                    <p className="pft-row-title">
                                        {user.name || user.email}
                                        {self ? <span className="pft-muted"> (siz)</span> : null}
                                    </p>
                                    <p className="pft-row-text">
                                        {user.name ? `${user.email} · ` : null}
                                        {STATUS[user.status]} ·{" "}
                                        {user.lastLoginAt ? (
                                            <>
                                                Son giriş <time dateTime={user.lastLoginAt}>{WHEN.format(new Date(user.lastLoginAt))}</time>
                                            </>
                                        ) : (
                                            "Hiç girmedi"
                                        )}
                                    </p>
                                </div>
                            </>
                        );
                        return (
                            <li key={user.id}>
                                {manageable(user) ? (
                                    <ActionForm action={updateUser} className="pft-person">
                                        <input type="hidden" name="user" value={user.id} />
                                        {who}
                                        <div className="pft-person-side">
                                            <Select name="role" defaultValue={user.role?.name ?? ""} aria-label={`${user.email} için rol`}>
                                                {user.role ? null : <option value="">Rol yok</option>}
                                                {/* Kişinin kendi rolü, bu kullanıcı onu veremese de listede kalır */}
                                                {user.role && !assignable.some((role) => role.id === user.role?.id) ? <option value={user.role.name}>{user.role.label}</option> : null}
                                                {assignable.map((role) => (
                                                    <option key={role.id} value={role.name}>
                                                        {role.label}
                                                    </option>
                                                ))}
                                            </Select>
                                        </div>
                                        <div className="pft-person-tools">
                                            <SubmitButton name="intent" value="role" className="pfs-btn pfs-btn-outline pfs-btn-sm pfs-btn-upper">
                                                Rolü değiştir
                                            </SubmitButton>
                                            <SubmitButton name="intent" value={user.status === "disabled" ? "enable" : "disable"} className="pfs-btn pfs-btn-ghost pfs-btn-sm pfs-btn-upper">
                                                {user.status === "disabled" ? "Girişi aç" : "Girişi kapat"}
                                            </SubmitButton>
                                            <details className="pft-danger">
                                                <summary className="pfs-btn pfs-btn-danger pfs-btn-sm pfs-btn-upper">Sil</summary>
                                                <div className="pft-danger-body">
                                                    <p>Bu kişinin hesabı kalıcı olarak silinir ve bir daha giriş yapamaz.</p>
                                                    <SubmitButton name="intent" value="delete" className="pfs-btn pfs-btn-danger pfs-btn-solid pfs-btn-sm">
                                                        {user.email} kullanıcısını sil
                                                    </SubmitButton>
                                                </div>
                                            </details>
                                        </div>
                                    </ActionForm>
                                ) : (
                                    <div className="pft-person">
                                        {who}
                                        <div className="pft-person-side">{user.role?.label ?? <span className="pft-muted">Rol yok</span>}</div>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            </SettingsSection>

            <SettingsSection title="Davet gönder" id="davet">
                <Notice kind="info">Davet ettiğiniz kişiye, parolasını belirleyeceği bir bağlantı e-postayla gider. Bağlantı 7 gün geçerlidir.</Notice>
                <ActionForm action={inviteUser} className="pft-form-grid">
                    <Input label="E-posta" name="email" type="email" required />
                    <Input label="Ad (isteğe bağlı)" name="name" type="text" />
                    <Select label="Rol" name="role" required>
                        <option value="" disabled>
                            Seçin…
                        </option>
                        {assignable.map((role) => (
                            <option key={role.id} value={role.name}>
                                {role.label}
                            </option>
                        ))}
                    </Select>
                    <Select label="E-postanın dili" name="locale" defaultValue="tr">
                        <option value="tr">Türkçe</option>
                        <option value="en">English</option>
                    </Select>
                    <div className="pft-form-foot">
                        <SubmitButton className="pfs-btn pfs-btn-dark pfs-btn-upper">Davet gönder</SubmitButton>
                    </div>
                </ActionForm>
            </SettingsSection>
        </SettingsColumn>
    );
}
