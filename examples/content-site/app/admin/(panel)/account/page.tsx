import type { Metadata } from "next";
import { changePassword, updateAccount } from "@/app/admin/actions";
import { ActionForm, Input, SubmitButton } from "@/components/admin/ActionForm";
import { requireSession } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
    const { session } = await requireSession();
    return (
        <>
            <header className="admin-header">
                <h1>Account</h1>
            </header>
            <section className="panel">
                <h2>You</h2>
                <p className="muted">
                    {session.user?.email} · {session.role?.label}
                </p>
                <ActionForm action={updateAccount} className="stack">
                    <Input label="Name" name="name" type="text" autoComplete="name" maxLength={120} required defaultValue={session.user?.name ?? ""} />
                    <SubmitButton>Save</SubmitButton>
                </ActionForm>
            </section>
            <section className="panel">
                <h2>Password</h2>
                <p className="muted">Changing it signs you out everywhere else.</p>
                <ActionForm action={changePassword} className="stack">
                    <Input label="Current password" name="currentPassword" type="password" autoComplete="current-password" required />
                    <Input label="New password" name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={200} required hint="At least 8 characters." />
                    <Input label="New password again" name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={200} required />
                    <SubmitButton>Change password</SubmitButton>
                </ActionForm>
            </section>
        </>
    );
}
