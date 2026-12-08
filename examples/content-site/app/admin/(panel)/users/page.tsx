import type { Metadata } from "next";
import { canManageUsers, covers, type Role, type SiteUser } from "@perafly/site";
import { inviteUser, updateUser } from "@/app/admin/actions";
import { ActionForm, Input, Select, SubmitButton } from "@/components/admin/ActionForm";
import { NoAccess } from "@/components/admin/NoAccess";
import { requireSession } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Users" };

const STATUS: Record<SiteUser["status"], string> = { invited: "Invited", active: "Active", disabled: "Disabled" };

/*
 * The people who can sign in to this panel (and to Studio). They are the project's site users: they exist only in
 * this project and can do only what their role grants.
 *
 * Nobody can hand out more than they hold. `covers(mine, role.grants)` is the rule the API applies, so the page offers
 * only the roles this user may give, and no controls for people whose role is above theirs.
 */
export default async function UsersPage() {
    const { perafly, session } = await requireSession();
    if (!canManageUsers(session.grants)) return <NoAccess what="invite people and change their roles" />;
    const [users, roles] = await Promise.all([perafly.users.list(), perafly.roles.list()]);
    const byId = new Map<string, Role>(roles.map((role) => [role.id, role]));
    const assignable = roles.filter((role) => covers(session.grants, role.grants));
    const manageable = (user: SiteUser): boolean => user.id !== session.user?.id && (!user.role || covers(session.grants, byId.get(user.role.id)?.grants));

    return (
        <>
            <header className="admin-header">
                <h1>Users</h1>
            </header>

            <section className="panel">
                <h2>Invite someone</h2>
                <p className="muted">They get an email with a link to choose their password. The link works for 7 days.</p>
                <ActionForm action={inviteUser} className="inline-form">
                    <Input label="Email" name="email" type="email" required />
                    <Input label="Name" name="name" type="text" />
                    <Select label="Role" name="role" required>
                        <option value="" disabled>
                            Choose…
                        </option>
                        {assignable.map((role) => (
                            <option key={role.id} value={role.name}>
                                {role.label}
                            </option>
                        ))}
                    </Select>
                    <Select label="Email language" name="locale" defaultValue="en">
                        <option value="en">English</option>
                        <option value="tr">Türkçe</option>
                    </Select>
                    <SubmitButton>Send invitation</SubmitButton>
                </ActionForm>
            </section>

            {/* One form per person: its buttons say what to do (`intent`), and the row shows one answer */}
            <div className="table-wrap">
                <table className="table">
                    <thead>
                        <tr>
                            <th>Person</th>
                            <th>Status</th>
                            <th>Last sign-in</th>
                            <th>Role</th>
                        </tr>
                    </thead>
                    <tbody>
                        {users.map((user) => (
                            <tr key={user.id}>
                                <td>
                                    <strong>{user.name || user.email}</strong>
                                    {user.id === session.user?.id ? <span className="muted"> (you)</span> : null}
                                    {user.name ? (
                                        <>
                                            <br />
                                            <span className="muted">{user.email}</span>
                                        </>
                                    ) : null}
                                </td>
                                <td>
                                    <span className={`status status-${user.status}`}>{STATUS[user.status]}</span>
                                </td>
                                <td>{user.lastLoginAt ? <time dateTime={user.lastLoginAt}>{user.lastLoginAt.slice(0, 10)}</time> : <span className="muted">Never</span>}</td>
                                <td>
                                    {manageable(user) ? (
                                        <ActionForm action={updateUser} className="row-form">
                                            <input type="hidden" name="user" value={user.id} />
                                            <Select name="role" defaultValue={user.role?.name ?? ""} aria-label={`Role of ${user.email}`}>
                                                {user.role ? null : <option value="">No role</option>}
                                                {/* The person's own role stays in the list even when this user could not hand it out */}
                                                {user.role && !assignable.some((role) => role.id === user.role?.id) ? <option value={user.role.name}>{user.role.label}</option> : null}
                                                {assignable.map((role) => (
                                                    <option key={role.id} value={role.name}>
                                                        {role.label}
                                                    </option>
                                                ))}
                                            </Select>
                                            <SubmitButton name="intent" value="role" className="button button-secondary">
                                                Change role
                                            </SubmitButton>
                                            <SubmitButton name="intent" value={user.status === "disabled" ? "enable" : "disable"} className="link-button">
                                                {user.status === "disabled" ? "Allow sign-in" : "Stop sign-in"}
                                            </SubmitButton>
                                            <details className="danger">
                                                <summary>Delete</summary>
                                                <SubmitButton name="intent" value="delete" className="button button-danger">
                                                    Delete {user.email}
                                                </SubmitButton>
                                            </details>
                                        </ActionForm>
                                    ) : (
                                        (user.role?.label ?? <span className="muted">No role</span>)
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </>
    );
}
