import Link from "next/link";
import { setPassword } from "@/app/admin/actions";
import { ActionForm, Input, SubmitButton } from "@/components/admin/ActionForm";

/*
 * Where invitation and reset links land, once the project knows about this page:
 *
 *   perafly studio --set-password-path /admin/set-password
 *
 * The link is `https://<site>/admin/set-password?token=pfi_…`. The token is a one-time credential: it goes back to
 * the server in the form and nowhere else (the panel sends `Referrer-Policy: no-referrer`, see next.config.ts).
 */
const TOKEN = /^pfi_[0-9A-Za-z]{16,128}$/;

export default async function SetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
    const { token } = await searchParams;
    if (typeof token !== "string" || !TOKEN.test(token)) {
        return (
            <>
                <h1>This link is not valid</h1>
                <p className="muted">Open the link from your email again, or ask for a new one.</p>
                <p className="auth-links">
                    <Link href="/admin/forgot-password">Send me a new link</Link>
                </p>
            </>
        );
    }
    return (
        <>
            <h1>Choose your password</h1>
            <ActionForm action={setPassword} className="stack">
                <input type="hidden" name="token" value={token} />
                <Input label="Your name" name="name" type="text" autoComplete="name" hint="Optional. Shown to the other people who edit this site." />
                <Input label="Password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={200} required hint="At least 8 characters." />
                <Input label="Password again" name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={200} required />
                <SubmitButton>Save and sign in</SubmitButton>
            </ActionForm>
            <p className="auth-links">
                <Link href="/admin/forgot-password">The link does not work? Ask for a new one</Link>
            </p>
        </>
    );
}
