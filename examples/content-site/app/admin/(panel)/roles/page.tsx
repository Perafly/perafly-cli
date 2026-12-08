import type { Metadata } from "next";
import Link from "next/link";
import { canManageUsers, covers } from "@perafly/site";
import { NoAccess } from "@/components/admin/NoAccess";
import { describeGrants } from "@/lib/admin/grants";
import { requireSession } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Roles" };

/*
 * Roles are data, not code: each one lists what its people may do in which collection, with media, and with users.
 * The built-in `admin` role holds everything and cannot be changed; every other role can be shaped here.
 */
export default async function RolesPage() {
    const { perafly, session } = await requireSession();
    if (!canManageUsers(session.grants)) return <NoAccess what="see and change roles" />;
    const roles = await perafly.roles.list();
    return (
        <>
            <header className="admin-header">
                <h1>Roles</h1>
                <Link className="button" href="/admin/roles/new">
                    New role
                </Link>
            </header>
            <ul className="card-list">
                {roles.map((role) => {
                    const open = !role.system && covers(session.grants, role.grants);
                    return (
                        <li key={role.id} className="card">
                            <p>
                                <strong>{open ? <Link href={`/admin/roles/${role.name}`}>{role.label}</Link> : role.label}</strong>{" "}
                                <span className="muted">
                                    {role.userCount} {role.userCount === 1 ? "person" : "people"}
                                    {role.system ? " · built in" : ""}
                                </span>
                            </p>
                            <ul className="grant-lines">
                                {describeGrants(role.grants).map((line) => (
                                    <li key={line}>{line}</li>
                                ))}
                            </ul>
                        </li>
                    );
                })}
            </ul>
        </>
    );
}
