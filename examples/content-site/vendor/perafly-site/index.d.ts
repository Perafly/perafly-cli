import { G as Grants, C as ContentAction, H as HookEvent } from './client-Dd2pDLUX.js';
export { A as Actor, B as Block, a as BlockType, b as ClientOptions, c as Collection, d as CollectionClient, e as ContentRecord, D as DEFAULT_API_URL, F as FetchInit, f as Field, g as FieldItem, h as FieldSettings, i as FieldType, j as Fields, k as Filter, l as FilterOperator, m as HookEventType, I as ImageValue, n as Invitation, L as LinkValue, o as ListQuery, M as MediaAccess, P as Page, p as PeraflyClient, R as ReadOptions, q as RecordStatus, r as RequestContext, s as Revision, t as RevisionDetail, u as Role, v as RoleRef, w as Rule, S as SINGLE, x as Session, y as SingleClient, z as SiteUser, E as StorageObject, J as StoragePage, K as SystemFields, T as TokenSource, W as WriteOptions, N as createClient } from './client-Dd2pDLUX.js';
export { D as DEFAULT_STUDIO_ORIGIN, S as StudioOptions, c as connectStudio } from './studio-DDnV9XJ3.js';

/** The API's error body (RFC 9457). `code` is the stable part: branch on it, not on `title` */
interface Problem {
    status: number;
    code: string;
    type?: string;
    title?: string;
    detail?: string;
    instance?: string;
    requestId?: string;
    /** Path of the rejected field on `validation_error` (`features[2].title`) */
    field?: string;
    /** The limit that was reached on `plan_limit_*` and `role_limit` */
    limit?: number;
    [extra: string]: unknown;
}
/**
 * Every failed request throws this. `status` is 0 when the request never got an answer (`code: "network_error"`).
 *
 * ```ts
 * try { await posts.update(id, data) }
 * catch (error) { if (error instanceof PeraflyError && error.code === "validation_error") show(error.field) }
 * ```
 */
declare class PeraflyError extends Error {
    readonly name = "PeraflyError";
    readonly status: number;
    readonly code: string;
    readonly field: string | undefined;
    readonly detail: string | undefined;
    readonly requestId: string | undefined;
    /** Seconds to wait before trying again (429) */
    readonly retryAfter: number | undefined;
    readonly problem: Problem;
    constructor(problem: Problem, retryAfter?: number, cause?: unknown);
}
/** `true` for a Perafly error, optionally with one of the given codes */
declare const isPeraflyError: (error: unknown, ...codes: string[]) => error is PeraflyError;

declare const EDIT_ATTRIBUTE = "data-pf";
interface EditTarget {
    collection: string;
    /** A record id (`rec_…`) or `single` */
    record: string;
    /** Field path inside the record: `title`, `seo.description`, `sections[0].heading` */
    field: string;
}
/** `fieldPath("sections", 0, "heading")` → `sections[0].heading` */
declare const fieldPath: (...segments: (string | number)[]) => string;
declare const formatTarget: (target: EditTarget) => string;
/** Reads a `data-pf` value; `null` unless it is exactly `collection:record:field` */
declare const parseTarget: (value: unknown) => EditTarget | null;
type EditProps = {
    "data-pf"?: string;
};
/**
 * Props that mark an element as editable in Studio. Spread them on the element that shows the field.
 *
 * ```tsx
 * const edit = editable("posts", post);
 * <h1 {...edit("title")}>{post.title}</h1>
 * <p {...edit("sections", 0, "heading")}>…</p>
 * ```
 *
 * `record` is a record, its id, or `"single"`. With no record (not created yet) or `enabled: false` nothing is rendered.
 */
declare const editable: (collection: string, record: string | {
    id: string;
} | null | undefined, enabled?: boolean) => (...path: (string | number)[]) => EditProps;

/**
 * The actions that apply in a collection: its own row if it has one, otherwise `*`.
 * A collection's own row replaces `*` for that collection (an empty row closes it).
 */
declare const actionsFor: (grants: Grants | null | undefined, collection: string) => readonly ContentAction[];
/** What a session may do, from `session.grants`. The server decides; use these to show or hide controls */
declare const can: (grants: Grants | null | undefined, collection: string, action: ContentAction) => boolean;
/** `write`: upload, move, delete. Otherwise: list and download */
declare const canMedia: (grants: Grants | null | undefined, write?: boolean) => boolean;
declare const canManageUsers: (grants: Grants | null | undefined) => boolean;
/**
 * Whether `holder` holds every right that `wanted` gives: the rule behind `grant_exceeds_own`. Nobody can create,
 * change, delete or hand out a role that `covers(session.grants, role.grants)` is false for.
 *
 * Content is compared for every collection named on either side and for all the others (`*`), because a collection's
 * own row can narrow `*` as well as widen it: a holder with `{ "*": ["read"], secrets: [] }` does not cover
 * `{ "*": ["read"] }`, which would open `secrets`.
 */
declare const covers: (holder: Grants | null | undefined, wanted: Grants | null | undefined) => boolean;

/** Hooks older (or newer) than this many seconds are rejected */
declare const SIGNATURE_TOLERANCE_SECONDS = 300;
/**
 * Checks a change hook's `Perafly-Signature` header (`t=<unix seconds>,v1=<HMAC-SHA256(secret, "<t>.<raw body>")>`).
 * `body` must be the raw request text, not a re-serialized object. The comparison is constant-time (WebCrypto).
 */
declare const verifySignature: (secret: string, body: string, header: string | null | undefined, options?: {
    tolerance?: number;
    now?: number;
}) => Promise<boolean>;
/** The hook's body as an event; `null` when it is not one */
declare const parseHookEvent: <T = Record<string, unknown>>(body: string) => HookEvent<T> | null;

export { ContentAction, EDIT_ATTRIBUTE, type EditProps, type EditTarget, Grants, HookEvent, PeraflyError, type Problem, SIGNATURE_TOLERANCE_SECONDS, actionsFor, can, canManageUsers, canMedia, covers, editable, fieldPath, formatTarget, isPeraflyError, parseHookEvent, parseTarget, verifySignature };
