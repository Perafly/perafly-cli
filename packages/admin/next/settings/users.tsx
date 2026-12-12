import type { Metadata } from "next";
import { canManageUsers, covers, type Role, type SiteUser } from "@perafly/site";
import { inviteUser, updateUser } from "../../actions/actions";
import { LinkButton, Notice } from "../../editor/shell/ui";
import { UI_LANG, dateFormat, texts, upper } from "../../i18n";
import { ActionForm, Input, Select, SubmitButton } from "../../panel/components/ActionForm";
import { NoAccess } from "../../panel/components/NoAccess";
import { requireSession } from "../../panel/lib/session";
import { SETTINGS_HOME, SettingsColumn, SettingsCrumbs, SettingsHead, SettingsSection } from "../../panel/settings/parts";

const T = texts({
    tr: {
        title: "Kullanıcılar",
        status: { invited: "Davet edildi", active: "Etkin", disabled: "Kapalı" } as Record<SiteUser["status"], string>,
        what: "kişi davet edip rollerini değiştirebilir",
        description: "Bu panele girebilen kişiler. Her kişi yalnız rolünün izin verdiğini yapabilir.",
        invite: "Kişi davet et",
        roles: "Roller",
        people: (count: number) => `Kişiler (${count})`,
        you: " (siz)",
        lastLogin: "Son giriş",
        never: "Hiç girmedi",
        roleOf: (email: string) => `${email} için rol`,
        noRole: "Rol yok",
        changeRole: "Rolü değiştir",
        enable: "Girişi aç",
        disable: "Girişi kapat",
        delete: "Sil",
        deleteText: "Bu kişinin hesabı kalıcı olarak silinir ve bir daha giriş yapamaz.",
        deleteUser: (email: string) => `${email} kullanıcısını sil`,
        send: "Davet gönder",
        inviteText: "Davet ettiğiniz kişiye, parolasını belirleyeceği bir bağlantı e-postayla gider. Bağlantı 7 gün geçerlidir.",
        email: "E-posta",
        name: "Ad (isteğe bağlı)",
        role: "Rol",
        choose: "Seçin…",
        locale: "E-postanın dili",
    },
    en: {
        title: "Users",
        status: { invited: "Invited", active: "Active", disabled: "Disabled" },
        what: "invite people and change their roles",
        description: "People who can sign in to this panel. Each person can only do what their role allows.",
        invite: "Invite someone",
        roles: "Roles",
        people: (count: number) => `People (${count})`,
        you: " (you)",
        lastLogin: "Last sign-in",
        never: "Never signed in",
        roleOf: (email: string) => `Role for ${email}`,
        noRole: "No role",
        changeRole: "Change role",
        enable: "Allow sign-in",
        disable: "Block sign-in",
        delete: "Delete",
        deleteText: "This person's account will be deleted permanently and they won't be able to sign in again.",
        deleteUser: (email: string) => `Delete ${email}`,
        send: "Send invitation",
        inviteText: "The person you invite gets an email with a link to set their password. The link is valid for 7 days.",
        email: "Email",
        name: "Name (optional)",
        role: "Role",
        choose: "Choose…",
        locale: "Email language",
    },
});

export const metadata: Metadata = { title: T.title };

const STATUS = T.status;

/** Son giriş: "9 Ara 2026 14:32", arayüzün saat dilimiyle (varsayılan Türkiye saati) */
const WHEN = dateFormat({ dateStyle: "medium", timeStyle: "short" });

/** Dairedeki baş harfler: adın ilk ve son sözcüğünden, ad yoksa e-postadan */
const initials = (user: SiteUser): string => {
    const first = (text: string): string => Array.from(text)[0] ?? "";
    const words = user.name.trim().split(/\s+/).filter(Boolean);
    const letters = words.length ? `${first(words[0])}${words.length > 1 ? first(words[words.length - 1]) : ""}` : first(user.email);
    return upper(letters);
};

const CRUMBS = [SETTINGS_HOME, { label: T.title }];

/*
 * Bu panele girebilen kişiler. Projenin site kullanıcılarıdır: yalnız bu projede vardırlar ve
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
                <NoAccess what={T.what} />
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
                title={T.title}
                description={T.description}
                actions={
                    <>
                        {/* Aynı sayfadaki davet formuna gider: düz bağlantı, tarayıcı odağın başlangıcını da oraya taşır */}
                        <a className="pfs-btn pfs-btn-dark pfs-btn-upper" href="#davet">
                            {T.invite}
                        </a>
                        <LinkButton href="/admin/settings/roles" variant="outline" upper>
                            {T.roles}
                        </LinkButton>
                    </>
                }
            />

            {/* Her kişiye bir form: düğmeleri ne yapılacağını söyler (`intent`), satır tek bir yanıt gösterir */}
            <SettingsSection title={T.people(users.length)}>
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
                                        {self ? <span className="pft-muted">{T.you}</span> : null}
                                    </p>
                                    <p className="pft-row-text">
                                        {user.name ? `${user.email} · ` : null}
                                        {STATUS[user.status]} ·{" "}
                                        {user.lastLoginAt ? (
                                            <>
                                                {T.lastLogin} <time dateTime={user.lastLoginAt}>{WHEN.format(new Date(user.lastLoginAt))}</time>
                                            </>
                                        ) : (
                                            T.never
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
                                            <Select name="role" defaultValue={user.role?.name ?? ""} aria-label={T.roleOf(user.email)}>
                                                {user.role ? null : <option value="">{T.noRole}</option>}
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
                                                {T.changeRole}
                                            </SubmitButton>
                                            <SubmitButton name="intent" value={user.status === "disabled" ? "enable" : "disable"} className="pfs-btn pfs-btn-ghost pfs-btn-sm pfs-btn-upper">
                                                {user.status === "disabled" ? T.enable : T.disable}
                                            </SubmitButton>
                                            <details className="pft-danger">
                                                <summary className="pfs-btn pfs-btn-danger pfs-btn-sm pfs-btn-upper">{T.delete}</summary>
                                                <div className="pft-danger-body">
                                                    <p>{T.deleteText}</p>
                                                    <SubmitButton name="intent" value="delete" className="pfs-btn pfs-btn-danger pfs-btn-solid pfs-btn-sm">
                                                        {T.deleteUser(user.email)}
                                                    </SubmitButton>
                                                </div>
                                            </details>
                                        </div>
                                    </ActionForm>
                                ) : (
                                    <div className="pft-person">
                                        {who}
                                        <div className="pft-person-side">{user.role?.label ?? <span className="pft-muted">{T.noRole}</span>}</div>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            </SettingsSection>

            <SettingsSection title={T.send} id="davet">
                <Notice kind="info">{T.inviteText}</Notice>
                <ActionForm action={inviteUser} className="pft-form-grid">
                    <Input label={T.email} name="email" type="email" required />
                    <Input label={T.name} name="name" type="text" />
                    <Select label={T.role} name="role" required>
                        <option value="" disabled>
                            {T.choose}
                        </option>
                        {assignable.map((role) => (
                            <option key={role.id} value={role.name}>
                                {role.label}
                            </option>
                        ))}
                    </Select>
                    {/* İki dil de sunulur; öndeğer panelin dilidir. Dillerin adları kendi dillerinde yazılır */}
                    <Select label={T.locale} name="locale" defaultValue={UI_LANG}>
                        <option value="tr">Türkçe</option>
                        <option value="en">English</option>
                    </Select>
                    <div className="pft-form-foot">
                        <SubmitButton className="pfs-btn pfs-btn-dark pfs-btn-upper">{T.send}</SubmitButton>
                    </div>
                </ActionForm>
            </SettingsSection>
        </SettingsColumn>
    );
}
