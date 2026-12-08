import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { canManageUsers } from "@perafly/site";
import { signOut } from "@/app/admin/actions";
import { requireSession } from "@/lib/admin/session";
import { studioUrl } from "@/lib/studio";
import "../admin.css";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false, follow: false } };

/*
 * The panel's frame. `requireSession()` sends anyone who is not signed in to the sign-in page. Every page and every
 * action calls it again for itself: a layout is not re-rendered on each navigation, so it is not the place to rely
 * on for access. What the navigation offers follows the role's grants; what the API allows is checked by the API.
 */
export default async function PanelLayout({ children }: { children: ReactNode }) {
    const { session } = await requireSession();
    const manages = canManageUsers(session.grants);
    return (
        <div className="admin">
            <aside className="admin-side">
                <Link href="/admin" className="admin-brand">
                    {session.project.name}
                </Link>
                <nav aria-label="Admin">
                    <ul className="admin-nav">
                        <li>
                            <Link href="/admin">Content</Link>
                        </li>
                        {manages ? (
                            <>
                                <li>
                                    <Link href="/admin/users">Users</Link>
                                </li>
                                <li>
                                    <Link href="/admin/roles">Roles</Link>
                                </li>
                            </>
                        ) : null}
                        <li>
                            <Link href="/admin/account">Account</Link>
                        </li>
                    </ul>
                </nav>
                <div className="admin-user">
                    <p>
                        <strong>{session.user?.name || session.user?.email}</strong>
                        <br />
                        <span className="muted">{session.role?.label}</span>
                    </p>
                    <ul className="admin-links">
                        <li>
                            <a href="/">View the site</a>
                        </li>
                        <li>
                            <a href={studioUrl(session.project.id)} target="_blank" rel="noopener noreferrer">
                                Open Studio
                            </a>
                        </li>
                    </ul>
                    <form action={signOut}>
                        <button type="submit" className="link-button">
                            Sign out
                        </button>
                    </form>
                </div>
            </aside>
            <main className="admin-main">{children}</main>
        </div>
    );
}
