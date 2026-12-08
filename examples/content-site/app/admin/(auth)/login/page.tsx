import Link from "next/link";
import { redirect } from "next/navigation";
import { signIn } from "@/app/admin/actions";
import { ActionForm, Input, SubmitButton } from "@/components/admin/ActionForm";
import { ADMIN, getSession } from "@/lib/admin/session";

export default async function LoginPage() {
    if (await getSession()) redirect(ADMIN);
    return (
        <>
            <h1>Sign in</h1>
            <ActionForm action={signIn} className="stack">
                <Input label="Email" name="email" type="email" autoComplete="username" required autoFocus />
                <Input label="Password" name="password" type="password" autoComplete="current-password" required />
                <SubmitButton>Sign in</SubmitButton>
            </ActionForm>
            <p className="auth-links">
                <Link href="/admin/forgot-password">Forgot your password?</Link>
            </p>
        </>
    );
}
