import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { canManageUsers, covers } from "@perafly/site";
import { deleteRole, saveRole } from "@/app/admin/actions";
import { ActionForm, Input, SubmitButton } from "@/components/admin/ActionForm";
import { GrantsEditor } from "@/components/admin/GrantsEditor";
import { NoAccess } from "@/components/admin/NoAccess";
import { readableCollections } from "@/lib/admin/load";
import { requireSession } from "@/lib/admin/session";

type Props = { params: Promise<{ role: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { role } = await params;
    return { title: role === "new" ? "New role" : `Role: ${role}` };
}

/* One role: a new one (`/admin/roles/new`) or an existing one by its name. */
export default async function RolePage({ params }: Props) {
    const { perafly, session } = await requireSession();
    if (!canManageUsers(session.grants)) return <NoAccess what="see and change roles" />;
    const { role: name } = await params;
    const [roles, collections] = await Promise.all([perafly.roles.list(), readableCollections()]);
    const role = name === "new" ? null : roles.find((entry) => entry.name === name);
    if (role === undefined) notFound();
    // Read-only when the API would refuse the save: the built-in role, and any role that holds more than this user does
    const locked = Boolean(role) && (role!.system || !covers(session.grants, role!.grants));

    return (
        <>
            <header className="admin-header">
                <div>
                    <p className="crumb">
                        <Link href="/admin/roles">Roles</Link>
                    </p>
                    <h1>{role ? role.label : "New role"}</h1>
                </div>
            </header>
            {locked ? <p className="muted">{role!.system ? "The built-in admin role cannot be changed." : "This role holds rights you do not have, so you cannot change it."}</p> : null}
            <ActionForm action={saveRole} className="stack" key={role?.id ?? "new"}>
                {role ? (
                    <input type="hidden" name="role" value={role.name} />
                ) : (
                    <Input
                        label="Name"
                        name="name"
                        type="text"
                        required
                        pattern="[a-z][a-z0-9_\-]{0,31}"
                        maxLength={32}
                        hint="Lowercase letters, digits, - and _. It cannot be changed later."
                        autoCapitalize="none"
                        spellCheck={false}
                    />
                )}
                <Input label="Label" name="label" type="text" maxLength={80} defaultValue={role?.label ?? ""} hint="The name people see." disabled={locked} />
                <GrantsEditor grants={role?.grants ?? null} collections={collections.map((collection) => ({ name: collection.name, label: collection.label || collection.name }))} disabled={locked} />
                {locked ? null : (
                    <div className="form-actions">
                        <SubmitButton>{role ? "Save" : "Create role"}</SubmitButton>
                    </div>
                )}
            </ActionForm>
            {role && !locked ? (
                <section className="record-more">
                    {role.userCount > 0 ? (
                        <p className="muted">
                            {role.userCount} {role.userCount === 1 ? "person has" : "people have"} this role. Give them another one before you delete it.
                        </p>
                    ) : (
                        <details className="danger">
                            <summary>Delete</summary>
                            <ActionForm action={deleteRole}>
                                <input type="hidden" name="role" value={role.name} />
                                <SubmitButton className="button button-danger">Delete this role</SubmitButton>
                            </ActionForm>
                        </details>
                    )}
                </section>
            ) : null}
        </>
    );
}
