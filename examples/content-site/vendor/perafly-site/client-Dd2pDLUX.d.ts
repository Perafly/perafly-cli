type Fields = Record<string, unknown>;
/** `image` field value */
interface ImageValue {
    /** A path on the site (`/_files/…` for storage) or an `https://` address */
    src: string;
    alt?: string;
    width?: number;
    height?: number;
}
/** `link` field value */
interface LinkValue {
    /** A path on the site, a fragment, or an `https:`, `http:`, `mailto:`, `tel:` address */
    href: string;
    label?: string;
    newTab?: boolean;
}
/** One entry of a `blocks` field: `type` is the block's name, the rest are its fields */
type Block<Name extends string = string, F = Fields> = {
    type: Name;
} & F;
type RecordStatus = "draft" | "published" | "changed";
interface SystemFields {
    id: string;
    createdAt: string;
    updatedAt: string;
    /** Only in collections with `drafts: true` */
    _status?: RecordStatus;
    /** Only in collections with `drafts: true` */
    _publishedAt?: string | null;
}
type ContentRecord<T = Fields> = T & SystemFields;
interface Page<T> {
    data: T[];
    nextCursor: string | null;
}
type FilterOperator = "eq" | "ne" | "gt" | "gte" | "lt" | "lte" | "in";
type FilterScalar = string | number | boolean;
type Filter = FilterScalar | {
    [Op in FilterOperator]?: FilterScalar | FilterScalar[];
};
interface ListQuery {
    /** Indexed fields and `id`, `createdAt`, `updatedAt`. `{ slug: "hello" }` or `{ price: { gte: 10 } }` */
    filter?: Record<string, Filter>;
    /** `"-createdAt"` or up to two fields: `["-pinned", "title"]` */
    sort?: string | string[];
    /** 1–100, default 50 */
    limit?: number;
    cursor?: string;
}
type FieldType = "text" | "number" | "boolean" | "date" | "select" | "json" | "file" | "relation" | "richtext" | "image" | "link" | "object" | "list" | "blocks";
interface FieldSettings {
    maxLength?: number;
    min?: number;
    max?: number;
    integer?: boolean;
    /** `select` */
    options?: string[];
    /** `relation`: the target collection's name */
    collection?: string;
    /** `object` */
    fields?: Field[];
    /** `list` */
    item?: FieldItem;
    /** `blocks` */
    blocks?: BlockType[];
    /** `list`, `blocks` */
    maxItems?: number;
}
interface Field extends FieldSettings {
    name: string;
    type: FieldType;
    label?: string;
    help?: string;
    required: boolean;
    indexed?: boolean;
}
type FieldItem = FieldSettings & {
    type: FieldType;
};
interface BlockType {
    name: string;
    label?: string;
    fields: Field[];
}
type Rule = "public" | "secret";
interface Collection {
    id: string;
    name: string;
    label: string | null;
    kind: "list" | "single";
    drafts: boolean;
    fields: Field[];
    /** Not returned to a site session */
    rules?: Record<"read" | "create" | "update" | "delete", Rule>;
    /** Not returned to a site session */
    hook?: {
        path: string;
        events: string[];
    } | null;
    recordCount: number;
    createdAt: string;
    updatedAt: string;
}
interface Actor {
    kind: string;
    name: string;
}
interface Revision {
    id: string;
    createdAt: string;
    by: Actor;
    size: number;
}
type RevisionDetail<T = Fields> = Revision & {
    record: T;
};
type ContentAction = "read" | "create" | "update" | "delete" | "publish";
type MediaAccess = "none" | "read" | "write";
interface Grants {
    /** Collection name or `*`. A collection's own row replaces `*` for that collection */
    content: Record<string, ContentAction[]>;
    media: MediaAccess;
    /** Manages site users and roles */
    users: boolean;
}
interface RoleRef {
    id: string;
    name: string;
    label: string;
}
interface Role extends RoleRef {
    /** The built-in `admin` role: cannot be changed or deleted */
    system: boolean;
    grants: Grants;
    userCount: number;
    createdAt: string;
    updatedAt: string;
}
interface SiteUser {
    id: string;
    email: string;
    name: string;
    /** Every user has a role: one that people still have cannot be deleted (`role_in_use`). `null` is for the case that it is gone all the same */
    role: RoleRef | null;
    status: "invited" | "active" | "disabled";
    lastLoginAt: string | null;
    createdAt: string;
}
interface Session {
    /** Only in the answer that opens the session (login, set password) */
    token?: string;
    expiresAt: string;
    /** `user`: a site user. `team`: a Perafly team member in Studio. `preview`: read-only draft preview */
    kind: "user" | "team" | "preview";
    /** `null` in a preview session. A team member has no user id */
    user: {
        id: string | null;
        email: string;
        name: string;
    } | null;
    /** The site user's role; `null` for a team member (the grants come from the team role) and in a preview session */
    role: RoleRef | null;
    grants: Grants;
    project: {
        id: string;
        name: string;
        url: string;
        previewPath: string | null;
    };
}
interface Invitation {
    user: SiteUser;
    /** Returned once, when the user was created without a password */
    setPasswordUrl?: string;
    expiresAt?: string;
}
interface StorageObject {
    /** Starts with `public/` or `private/` */
    path: string;
    size: number;
    contentType: string;
    /** Public address; `null` under `private/` */
    url: string | null;
    updatedAt: string;
    updatedBy: Actor | null;
}
interface StoragePage {
    data: StorageObject[];
    /** One level of folders under the prefix */
    folders: string[];
    nextCursor: string | null;
    usage: {
        bytes: number;
        limit: number | null;
    };
}
type HookEventType = "record.created" | "record.updated" | "record.deleted" | "record.published" | "record.unpublished";
/** Body of the change hook Perafly sends to the site (docs/API.md §20.4) */
interface HookEvent<T = Fields> {
    id: string;
    type: HookEventType;
    createdAt: string;
    project: {
        id: string;
        name: string;
    };
    collection: string;
    /** Only `{ id }` on `record.deleted` and `record.unpublished` */
    record: {
        id: string;
    } & Partial<T> & Partial<SystemFields>;
}

declare const DEFAULT_API_URL = "https://api.perafly.com";
/** The record reference of a `kind: "single"` collection */
declare const SINGLE = "single";
type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
/** `fetch` options plus the two keys Next.js reads; other runtimes ignore them */
type FetchInit = RequestInit & {
    next?: {
        revalidate?: number | false;
        tags?: string[];
    };
};
/** What a request is about, for `ClientOptions.init` */
interface RequestContext {
    method: Method;
    /** Path under `/v1/projects/{project}` */
    path: string;
    /** Set on record and schema requests */
    collection?: string;
    /** The request reads the draft view */
    draft: boolean;
}
type TokenSource = string | null | undefined | (() => string | null | undefined | Promise<string | null | undefined>);
interface ClientOptions {
    /** Project id (`prj_…`) or name */
    project: string;
    /** Project key: publishable (`pfp_…`, safe in the browser) or secret (`pfk_…`, server only) */
    key?: string;
    /** Site session token (`pfu_…`); used instead of `key` when it resolves to a value */
    token?: TokenSource;
    /** API origin, without `/v1`. Default `https://api.perafly.com` */
    baseUrl?: string;
    /**
     * Read the draft view by default. Needs a site session or the secret key. A collection without drafts returns its
     * records as they are, so one client can read every collection
     */
    draft?: boolean;
    /** Default: the global `fetch`, looked up on every call */
    fetch?: typeof fetch;
    /** Extra `fetch` options for every request, or per request (cache, `next.tags`, `signal`) */
    init?: FetchInit | ((request: RequestContext) => FetchInit | undefined);
}
interface ReadOptions {
    /** Read the draft view (`true`) or the published view (`false`) whatever the client's default is */
    draft?: boolean;
    init?: FetchInit;
}
interface WriteOptions {
    /** Publish in the same request (collections with `drafts: true`; needs the right to publish) */
    publish?: boolean;
    init?: FetchInit;
}
interface CollectionClient<T = Fields> {
    list(query?: ListQuery, options?: ReadOptions): Promise<Page<ContentRecord<T>>>;
    /** Every page, up to `max` records (default 1000). Each page is one request */
    all(query?: Omit<ListQuery, "cursor"> & {
        max?: number;
    }, options?: ReadOptions): Promise<ContentRecord<T>[]>;
    /** First match or `null` */
    first(query?: Omit<ListQuery, "limit" | "cursor">, options?: ReadOptions): Promise<ContentRecord<T> | null>;
    /** The record, or `null` when it does not exist (or is not published, in the published view) */
    get(id: string, options?: ReadOptions): Promise<ContentRecord<T> | null>;
    create(data: Partial<T>, options?: WriteOptions): Promise<ContentRecord<T>>;
    /** Partial: a top-level field is replaced whole; `null` removes it */
    update(id: string, data: Partial<{
        [K in keyof T]: T[K] | null;
    }>, options?: WriteOptions): Promise<ContentRecord<T>>;
    delete(id: string): Promise<void>;
    publish(id: string): Promise<ContentRecord<T>>;
    unpublish(id: string): Promise<ContentRecord<T>>;
    revisions(id: string): Promise<Revision[]>;
    revision(id: string, revision: string): Promise<RevisionDetail<T>>;
    /** Writes the revision into the draft; does not publish */
    restore(id: string, revision: string): Promise<ContentRecord<T>>;
}
interface SingleClient<T = Fields> {
    /** The record, or `null` before its first write (or first publish, in the published view) */
    get(options?: ReadOptions): Promise<ContentRecord<T> | null>;
    /** Creates the record on first use */
    save(data: Partial<{
        [K in keyof T]: T[K] | null;
    }>, options?: WriteOptions): Promise<ContentRecord<T>>;
    delete(): Promise<void>;
    publish(): Promise<ContentRecord<T>>;
    unpublish(): Promise<ContentRecord<T>>;
    revisions(): Promise<Revision[]>;
    revision(revision: string): Promise<RevisionDetail<T>>;
    restore(revision: string): Promise<ContentRecord<T>>;
}
interface PeraflyClient {
    readonly project: string;
    /** Records are read in the draft view by default */
    readonly draft: boolean;
    collection<T = Fields>(name: string): CollectionClient<T>;
    single<T = Fields>(name: string): SingleClient<T>;
    /** Schema. A site session sees the collections it can read */
    readonly collections: {
        list(): Promise<Collection[]>;
        get(name: string): Promise<Collection>;
    };
    /** Site-user sign-in. The API sets no cookie: where the token lives is up to you */
    readonly auth: {
        login(email: string, password: string): Promise<Session & {
            token: string;
        }>;
        logout(): Promise<void>;
        me(): Promise<Session>;
        update(changes: {
            name?: string;
            currentPassword?: string;
            newPassword?: string;
        }): Promise<Session>;
        /** Always resolves, whether the account exists or not */
        forgotPassword(email: string): Promise<void>;
        /** Finishes an invitation or a reset with the `pfi_…` token from the link */
        setPassword(input: {
            token: string;
            password: string;
            name?: string;
        }): Promise<Session & {
            token: string;
        }>;
        /** A read-only, one-hour token for the site's draft preview endpoint */
        preview(): Promise<{
            token: string;
            expiresAt: string;
        }>;
    };
    readonly users: {
        list(): Promise<SiteUser[]>;
        get(id: string): Promise<SiteUser>;
        /** Without `password` the user is invited by email and `setPasswordUrl` is returned once */
        create(input: {
            email: string;
            role: string;
            name?: string;
            password?: string;
            locale?: "en" | "tr";
        }): Promise<Invitation>;
        update(id: string, changes: {
            name?: string;
            role?: string;
            disabled?: boolean;
        }): Promise<SiteUser>;
        delete(id: string): Promise<void>;
        passwordLink(id: string): Promise<{
            setPasswordUrl: string;
            expiresAt: string;
        }>;
    };
    readonly roles: {
        list(): Promise<Role[]>;
        create(input: {
            name: string;
            label?: string;
            grants: Partial<Grants>;
        }): Promise<Role>;
        /** `role`: the role's name or `rol_…` id */
        update(role: string, changes: {
            label?: string;
            grants?: Partial<Grants>;
        }): Promise<Role>;
        delete(role: string): Promise<void>;
    };
    /** Project storage (`public/…`, `private/…`) */
    readonly media: {
        list(query?: {
            prefix?: string;
            limit?: number;
            cursor?: string;
        }): Promise<StoragePage>;
        /** Uploads and overwrites. `path` starts with `public/` or `private/` */
        upload(path: string, body: Blob | ArrayBuffer | ArrayBufferView | string, options?: {
            contentType?: string;
        }): Promise<StorageObject>;
        /** The object and a download address signed for 15 minutes */
        file(path: string): Promise<StorageObject & {
            downloadUrl: string;
        }>;
        move(input: {
            from: string;
            to: string;
            overwrite?: boolean;
        }): Promise<{
            moved: number;
        }>;
        delete(target: {
            path: string;
        } | {
            prefix: string;
        }): Promise<{
            deleted: number;
        }>;
    };
    /** The same project and settings with another site session token */
    withToken(token: TokenSource): PeraflyClient;
    /** Any other endpoint under `/v1/projects/{project}` */
    request<R = unknown>(method: Method, path: string, options?: {
        query?: Record<string, string | number | boolean | undefined>;
        body?: unknown;
        init?: FetchInit;
    }): Promise<R>;
}
/**
 * A client for one project. Stateless: it keeps no session and writes no cookie.
 *
 * ```ts
 * const perafly = createClient({ project: "prj_…", key: process.env.PERAFLY_SECRET_KEY });
 * const posts = await perafly.collection<Post>("posts").list({ sort: "-createdAt", limit: 10 });
 * const home = await perafly.single<Home>("home").get();
 * ```
 */
declare const createClient: (options: ClientOptions) => PeraflyClient;

export { type Actor as A, type Block as B, type ContentAction as C, DEFAULT_API_URL as D, type StorageObject as E, type FetchInit as F, type Grants as G, type HookEvent as H, type ImageValue as I, type StoragePage as J, type SystemFields as K, type LinkValue as L, type MediaAccess as M, createClient as N, type Page as P, type ReadOptions as R, SINGLE as S, type TokenSource as T, type WriteOptions as W, type BlockType as a, type ClientOptions as b, type Collection as c, type CollectionClient as d, type ContentRecord as e, type Field as f, type FieldItem as g, type FieldSettings as h, type FieldType as i, type Fields as j, type Filter as k, type FilterOperator as l, type HookEventType as m, type Invitation as n, type ListQuery as o, type PeraflyClient as p, type RecordStatus as q, type RequestContext as r, type Revision as s, type RevisionDetail as t, type Role as u, type RoleRef as v, type Rule as w, type Session as x, type SingleClient as y, type SiteUser as z };
