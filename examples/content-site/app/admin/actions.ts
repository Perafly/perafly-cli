"use server";

/*
 * Everything the admin panel does, as Server Actions.
 *
 * Each action runs on the server, takes the session token from the `HttpOnly` cookie (lib/admin/session.ts) and calls
 * the open API as that user. The API decides what the user's role allows; an action never checks grants itself and
 * never uses the project's secret key. The browser only ever sees the form and the answer.
 *
 * An action answers with a `FormState` (an error to show, or a notice) or redirects.
 */
import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { SINGLE, isPeraflyError, type Fields } from "@perafly/site";
import { collectionTag } from "@perafly/site/next";
import { failure } from "@/lib/admin/errors";
import { fieldLabel, recordBody, submittedValues, topLevelField, type FormValues } from "@/lib/admin/fields";
import { grantsFromForm } from "@/lib/admin/grants";
import { ADMIN, LOGIN, endSession, getSession, requireSession, startSession, visitor } from "@/lib/admin/session";
import type { FormState } from "@/lib/admin/state";

/* ─── Helpers ─── */

const text = (form: FormData, name: string): string => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() : "";
};

/** A password as typed: spaces at the ends are part of it */
const password = (form: FormData, name: string): string => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
};

/** Fields that are never sent back to the page */
const PRIVATE = new Set(["password", "confirm", "currentPassword", "newPassword", "token"]);

/** What the person typed, to show the form again after an error */
const typed = (form: FormData): FormValues => {
    const out: FormValues = {};
    for (const [name, value] of form.entries()) {
        if (typeof value === "string" && !name.startsWith("$") && !PRIVATE.has(name)) out[name] = value;
    }
    return out;
};

/** An API error as a form answer. Anything else (a bug, a redirect) is thrown on by `failure` */
const fail = (error: unknown, values?: FormValues, overrides: Record<string, string> = {}): FormState => {
    const { message, field } = failure(error);
    const code = (error as { code?: string }).code;
    return { error: (code && overrides[code]) || message, field: topLevelField(field), values };
};

const MIN_PASSWORD = 8;

/* ─── Signing in and out ─── */

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
    const email = text(form, "email");
    const secret = password(form, "password");
    if (!email || !secret) return { error: "Enter your email and password.", values: { email } };
    let session;
    try {
        session = await visitor().auth.login(email, secret);
    } catch (error) {
        return fail(error, { email });
    }
    await startSession(session);
    redirect(ADMIN);
}

export async function signOut(): Promise<void> {
    const current = await getSession();
    // Ends the session on the API too, so the token is worthless even if a copy of the cookie exists somewhere
    await current?.perafly.auth.logout().catch(() => undefined);
    await endSession();
    redirect(LOGIN);
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
    const email = text(form, "email");
    if (!email) return { error: "Enter your email." };
    try {
        await visitor().auth.forgotPassword(email);
    } catch (error) {
        return fail(error, { email });
    }
    // The same answer whether the address is a user or not: the page must not reveal who has an account
    return { notice: "If that address belongs to a user, an email with a link is on its way." };
}

/** Finishes an invitation or a reset: the link's token (`pfi_…`) plus the new password opens a session */
export async function setPassword(_: FormState, form: FormData): Promise<FormState> {
    const name = text(form, "name");
    const secret = password(form, "password");
    if (secret.length < MIN_PASSWORD) return { error: `Use at least ${MIN_PASSWORD} characters.`, field: "password", values: { name } };
    if (secret !== password(form, "confirm")) return { error: "The two passwords are not the same.", field: "confirm", values: { name } };
    let session;
    try {
        session = await visitor().auth.setPassword({ token: text(form, "token"), password: secret, ...(name ? { name } : {}) });
    } catch (error) {
        return fail(error, { name });
    }
    await startSession(session);
    redirect(ADMIN);
}

/* ─── Content ─── */

/**
 * The record form. `record` is a record id, `single`, or `new`; `intent` is the button that was pressed:
 *
 *   save       saves the fields. With drafts that is the draft, and visitors see nothing new; without, it is live
 *   publish    saves the fields and makes the record live (for a role that may publish but not edit, the form has
 *              no fields in it, and the saved draft goes live as it is)
 *   unpublish  takes the record off the site and keeps it as a draft
 *   delete     removes the record
 *
 * One form and one action, so the page has one answer to show: the one about the last thing that was done.
 */
export async function submitRecord(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const name = text(form, "collection");
    const ref = text(form, "record");
    const intent = text(form, "intent");
    const list = `${ADMIN}/content/${encodeURIComponent(name)}`;
    const records = perafly.collection<Fields>(name);
    let values: FormValues | undefined;
    // The form can be long: an error says which field it is about, also for the fields that are edited in Studio
    let labels: Record<string, string> = {};
    const named = (answer: FormState): FormState => (answer.field && labels[answer.field] ? { ...answer, fieldLabel: labels[answer.field] } : answer);
    let answer: FormState = {};
    let next: string | undefined;
    try {
        if (intent === "delete") {
            await records.delete(ref);
            updateTag(collectionTag(name));
            next = list;
        } else {
            const collection = await perafly.collections.get(name);
            labels = Object.fromEntries(collection.fields.map((field) => [field.name, fieldLabel(field)]));
            values = submittedValues(collection.fields, form);
            if (intent === "unpublish") {
                await records.unpublish(ref);
                updateTag(collectionTag(name));
                // Unpublishing saves nothing, so the form comes back as it was left: nothing that was typed is lost
                answer = { notice: "Unpublished. The draft is kept.", values };
            } else {
                const current = ref === "new" ? null : await records.get(ref, { draft: collection.drafts });
                if (!current && ref !== "new" && ref !== SINGLE) return { error: "This record no longer exists.", values };
                const result = recordBody(collection.fields, values, current);
                if ("error" in result) return named({ error: result.error.message, field: result.error.field, values });
                const changed = Object.keys(result.body).length > 0;
                const goLive = collection.drafts && intent === "publish";
                if (ref === "new") {
                    if (!changed) return { error: "Fill in at least one field.", values };
                    next = `${list}/${encodeURIComponent((await records.create(result.body, { publish: goLive })).id)}`;
                } else if (changed) {
                    await records.update(ref, result.body, { publish: goLive });
                } else if (goLive && current) {
                    await records.publish(ref);
                } else {
                    return { notice: "Nothing to save." };
                }
                // What visitors see has changed: drop the site's cached copy now instead of waiting for the change hook
                if (!collection.drafts || goLive) updateTag(collectionTag(name));
                answer = { notice: goLive ? "Published." : collection.drafts ? "Draft saved." : "Saved." };
            }
        }
    } catch (error) {
        return named(fail(error, values));
    }
    if (next) redirect(next);
    refresh();
    return answer;
}

/* ─── Users ─── */

export async function inviteUser(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const email = text(form, "email");
    const name = text(form, "name");
    const role = text(form, "role");
    if (!email || !role) return { error: "Enter an email and choose a role.", values: typed(form) };
    try {
        // No password is sent: the API emails the person a link to choose their own. That link also comes back in the
        // answer (`setPasswordUrl`). It is a one-time credential, so this panel neither shows nor logs it.
        await perafly.users.create({ email, role, locale: form.get("locale") === "tr" ? "tr" : "en", ...(name ? { name } : {}) });
    } catch (error) {
        return fail(error, typed(form));
    }
    refresh();
    return { notice: `Invitation sent to ${email}.` };
}

/**
 * A user's row. `intent` is the button that was pressed: `role` (give the role chosen in the row), `disable` and
 * `enable` (stop and allow the person's sign-in), or `delete`. One form per person, so a row shows one answer.
 */
export async function updateUser(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const user = text(form, "user");
    const intent = text(form, "intent");
    let notice: string;
    try {
        if (intent === "delete") {
            await perafly.users.delete(user);
            notice = "User deleted.";
        } else if (intent === "disable" || intent === "enable") {
            await perafly.users.update(user, { disabled: intent === "disable" });
            notice = intent === "disable" ? "This person can no longer sign in." : "This person can sign in again.";
        } else {
            const role = text(form, "role");
            if (!role) return { error: "Choose a role.", field: "role" };
            await perafly.users.update(user, { role });
            notice = "Role changed.";
        }
    } catch (error) {
        return fail(error, typed(form));
    }
    refresh();
    return { notice };
}

/* ─── Roles ─── */

/** Creates a role, or updates the one named in `role`. The grants always go as a whole (lib/admin/grants.ts) */
export async function saveRole(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const existing = text(form, "role");
    const label = text(form, "label");
    try {
        if (existing) {
            const current = (await perafly.roles.list()).find((role) => role.name === existing);
            if (!current) return { error: "This role no longer exists.", values: typed(form) };
            await perafly.roles.update(current.name, { label: label || current.name, grants: grantsFromForm(form, current.grants) });
        } else {
            await perafly.roles.create({ name: text(form, "name"), ...(label ? { label } : {}), grants: grantsFromForm(form, null) });
        }
    } catch (error) {
        return fail(error, typed(form));
    }
    redirect(`${ADMIN}/roles`);
}

export async function deleteRole(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    try {
        await perafly.roles.delete(text(form, "role"));
    } catch (error) {
        return fail(error);
    }
    redirect(`${ADMIN}/roles`);
}

/* ─── The signed-in user's own account ─── */

export async function updateAccount(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const name = text(form, "name");
    if (!name) return { error: "Enter your name.", field: "name" };
    try {
        await perafly.auth.update({ name });
    } catch (error) {
        return fail(error, { name });
    }
    refresh();
    return { notice: "Saved." };
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
    const { perafly } = await requireSession();
    const next = password(form, "newPassword");
    if (next.length < MIN_PASSWORD) return { error: `Use at least ${MIN_PASSWORD} characters.`, field: "newPassword" };
    if (next !== password(form, "confirm")) return { error: "The two passwords are not the same.", field: "confirm" };
    try {
        await perafly.auth.update({ currentPassword: password(form, "currentPassword"), newPassword: next });
    } catch (error) {
        const answer = fail(error, undefined, { invalid_credentials: "The current password is not right." });
        return isPeraflyError(error, "invalid_credentials") ? { ...answer, field: "currentPassword" } : answer;
    }
    return { notice: "Password changed. Your other sessions were signed out." };
}
