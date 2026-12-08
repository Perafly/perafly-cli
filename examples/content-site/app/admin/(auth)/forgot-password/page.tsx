import Link from "next/link";
import { requestPasswordReset } from "@/app/admin/actions";
import { ActionForm, Input, SubmitButton } from "@/components/admin/ActionForm";

export default function ForgotPasswordPage() {
    return (
        <>
            <h1>Reset your password</h1>
            <p className="muted">Enter your email and we will send you a link to choose a new password. The link works for one hour.</p>
            <ActionForm action={requestPasswordReset} className="stack">
                <Input label="Email" name="email" type="email" autoComplete="username" required autoFocus />
                <SubmitButton>Send the link</SubmitButton>
            </ActionForm>
            <p className="auth-links">
                <Link href="/admin/login">Back to sign in</Link>
            </p>
        </>
    );
}
