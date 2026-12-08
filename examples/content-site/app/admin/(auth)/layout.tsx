import type { Metadata } from "next";
import type { ReactNode } from "react";
import { isConfigured } from "@/lib/content";
import "../admin.css";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

/* The pages a person sees before signing in: sign-in, forgotten password, and the page an invitation link opens. */
export default function AuthLayout({ children }: { children: ReactNode }) {
    return (
        <main className="auth">
            <div className="auth-card">
                {isConfigured() ? (
                    children
                ) : (
                    <p>
                        This site is not connected to a Perafly project yet. See <code>.env.example</code>.
                    </p>
                )}
            </div>
        </main>
    );
}
