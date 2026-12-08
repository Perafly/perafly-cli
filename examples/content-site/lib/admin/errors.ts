/*
 * What to tell the person when the API says no. The API's `code` is the stable part of an error; the sentences are
 * this panel's own.
 */
import { isPeraflyError } from "@perafly/site";

const MESSAGES: Record<string, string> = {
    invalid_credentials: "The email or password is not right.",
    password_token_invalid: "This link is no longer valid. Ask for a new one.",
    rate_limited: "Too many attempts. Wait a little and try again.",
    unauthorized: "Your session has ended. Sign in again.",
    forbidden: "Your role does not allow this.",
    grant_exceeds_own: "You can only hand out rights that your own role has.",
    cannot_change_self: "You cannot change your own role or status, or delete yourself.",
    user_exists: "Someone with this email is already a user.",
    user_not_found: "This user no longer exists.",
    plan_limit_site_users: "The project's plan does not allow more site users.",
    role_exists: "A role with this name already exists.",
    role_not_found: "This role no longer exists.",
    role_in_use: "People still have this role. Give them another one first.",
    role_system: "The built-in admin role cannot be changed.",
    role_limit: "The project has as many roles as it can hold.",
    collection_not_found: "This collection does not exist, or your role cannot read it.",
    record_not_found: "This record no longer exists.",
    relation_not_found: "The record this field points to does not exist.",
    record_too_large: "The record is too large.",
    plan_limit_records: "The project's plan does not allow more records.",
    data_quota_exceeded: "The project has used up its data requests for this month.",
    drafts_disabled: "This collection has no drafts: every save is live.",
    network_error: "The API could not be reached. Try again."
};

export interface Failure {
    message: string;
    /** The field the API rejected (`title`, `cover.src`), on a validation error */
    field?: string;
}

/**
 * Turns an API error into something to show. Anything that is not an API error is a bug (or Next.js's own redirect
 * signal) and is thrown again.
 */
export const failure = (error: unknown): Failure => {
    if (!isPeraflyError(error)) throw error;
    if (error.code === "validation_error") return { message: error.detail || "This value was not accepted.", field: error.field };
    if (error.code === "rate_limited" && error.retryAfter) return { message: `Too many attempts. Try again in ${Math.ceil(error.retryAfter / 60)} min.` };
    return { message: MESSAGES[error.code] ?? "Something went wrong. Try again." };
};
