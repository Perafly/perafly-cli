/*
 * The admin panel's session.
 *
 * The people who use /admin are the project's site users (Perafly accounts are not involved). Signing in gives a
 * session token (`pfu_…`). This file decides where it lives:
 *
 *   - in an `HttpOnly` cookie, so no script in the browser can read it;
 *   - scoped to `/admin`, so the public pages and their API routes never receive it;
 *   - `SameSite=Lax`, so another site cannot make the browser send it with a form post.
 *
 * Every call the panel makes carries that token and nothing else. The project's secret key is never used here: it
 * would skip the user's role. With the token, the API itself refuses what the role does not grant, so the checks in
 * the pages (`can`, `covers`) only decide what to show.
 */
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient, isPeraflyError, type PeraflyClient, type Session } from "@perafly/site";

export const ADMIN = "/admin";
export const LOGIN = "/admin/login";

const COOKIE = "pf_admin";
const TOKEN = /^pfu_[0-9A-Za-z]{40}$/;

const client = (token?: string): PeraflyClient => {
    const project = process.env.PERAFLY_PROJECT_ID;
    if (!project) throw new Error("PERAFLY_PROJECT_ID is not set. See .env.example.");
    // Sessions, users and content being edited are never served from a cache
    return createClient({ project, baseUrl: process.env.PERAFLY_API_URL || undefined, token, init: { cache: "no-store" } });
};

/** A client with no credential: only signing in and the password links work with it */
export const visitor = (): PeraflyClient => client();

export interface AdminSession {
    /** Calls the API as the signed-in user */
    perafly: PeraflyClient;
    session: Session;
}

/**
 * The signed-in user, or `null`. Asked once per request: the API is the one that knows whether the token still
 * stands (it ends when the user signs out, is disabled, or changes their password somewhere else).
 */
export const getSession = cache(async (): Promise<AdminSession | null> => {
    const token = (await cookies()).get(COOKIE)?.value;
    if (!token || !TOKEN.test(token)) return null;
    const perafly = client(token);
    try {
        const session = await perafly.auth.me();
        // Studio's team sessions and read-only preview tokens are the same kind of token. Neither is a sign-in here
        return session.kind === "user" ? { perafly, session } : null;
    } catch (error) {
        if (isPeraflyError(error) && (error.status === 401 || error.status === 403)) return null;
        throw error;
    }
});

/** For pages and actions of the panel: the session, or off to the sign-in page */
export const requireSession = async (): Promise<AdminSession> => (await getSession()) ?? redirect(LOGIN);

const cookieOptions = async () => {
    // `Secure` unless this very request arrived over plain http, which is the development server
    const protocol = (await headers()).get("x-forwarded-proto")?.split(",")[0]?.trim();
    return { httpOnly: true, secure: protocol !== "http", sameSite: "lax" as const, path: ADMIN };
};

/** Keeps the token of a session that was just opened (sign-in, set password). Server Actions only */
export const startSession = async (session: { token: string; expiresAt: string }): Promise<void> => {
    (await cookies()).set(COOKIE, session.token, { ...(await cookieOptions()), expires: new Date(session.expiresAt) });
};

/** Forgets the token. The session itself is ended with `auth.logout()` */
export const endSession = async (): Promise<void> => {
    (await cookies()).set(COOKIE, "", { ...(await cookieOptions()), expires: new Date(0) });
};
