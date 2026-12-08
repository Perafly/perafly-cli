/* Shapes of the open API (docs/API.md §20, §23). Field values are what the API stores, not editor state. */

export type Fields = Record<string, unknown>;

/** `image` field value */
export interface ImageValue {
    /** A path on the site (`/_files/…` for storage) or an `https://` address */
    src: string;
    alt?: string;
    width?: number;
    height?: number;
}

/** `link` field value */
export interface LinkValue {
    /** A path on the site, a fragment, or an `https:`, `http:`, `mailto:`, `tel:` address */
    href: string;
    label?: string;
    newTab?: boolean;
}

/** One entry of a `blocks` field: `type` is the block's name, the rest are its fields */
export type Block<Name extends string = string, F = Fields> = { type: Name } & F;

export type RecordStatus = "draft" | "published" | "changed";

export interface SystemFields {
    id: string;
    createdAt: string;
    updatedAt: string;
    /** Only in collections with `drafts: true` */
    _status?: RecordStatus;
    /** Only in collections with `drafts: true` */
    _publishedAt?: string | null;
}

export type ContentRecord<T = Fields> = T & SystemFields;

export interface Page<T> {
    data: T[];
    nextCursor: string | null;
}

export type FilterOperator = "eq" | "ne" | "gt" | "gte" | "lt" | "lte" | "in";
type FilterScalar = string | number | boolean;
export type Filter = FilterScalar | { [Op in FilterOperator]?: FilterScalar | FilterScalar[] };

export interface ListQuery {
    /** Indexed fields and `id`, `createdAt`, `updatedAt`. `{ slug: "hello" }` or `{ price: { gte: 10 } }` */
    filter?: Record<string, Filter>;
    /** `"-createdAt"` or up to two fields: `["-pinned", "title"]` */
    sort?: string | string[];
    /** 1–100, default 50 */
    limit?: number;
    cursor?: string;
}

/* ─── Schema ─── */

export type FieldType =
    | "text" | "number" | "boolean" | "date" | "select" | "json" | "file" | "relation"
    | "richtext" | "image" | "link" | "object" | "list" | "blocks";

export interface FieldSettings {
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

export interface Field extends FieldSettings {
    name: string;
    type: FieldType;
    label?: string;
    help?: string;
    required: boolean;
    indexed?: boolean;
}

export type FieldItem = FieldSettings & { type: FieldType };

export interface BlockType {
    name: string;
    label?: string;
    fields: Field[];
}

export type Rule = "public" | "secret";

export interface Collection {
    id: string;
    name: string;
    label: string | null;
    kind: "list" | "single";
    drafts: boolean;
    fields: Field[];
    /** Not returned to a site session */
    rules?: Record<"read" | "create" | "update" | "delete", Rule>;
    /** Not returned to a site session */
    hook?: { path: string; events: string[] } | null;
    recordCount: number;
    createdAt: string;
    updatedAt: string;
}

/* ─── Revisions ─── */

export interface Actor {
    kind: string;
    name: string;
}

export interface Revision {
    id: string;
    createdAt: string;
    by: Actor;
    size: number;
}

export type RevisionDetail<T = Fields> = Revision & { record: T };

/* ─── Site users and roles ─── */

export type ContentAction = "read" | "create" | "update" | "delete" | "publish";
export type MediaAccess = "none" | "read" | "write";

export interface Grants {
    /** Collection name or `*`. A collection's own row replaces `*` for that collection */
    content: Record<string, ContentAction[]>;
    media: MediaAccess;
    /** Manages site users and roles */
    users: boolean;
}

export interface RoleRef {
    id: string;
    name: string;
    label: string;
}

export interface Role extends RoleRef {
    /** The built-in `admin` role: cannot be changed or deleted */
    system: boolean;
    grants: Grants;
    userCount: number;
    createdAt: string;
    updatedAt: string;
}

export interface SiteUser {
    id: string;
    email: string;
    name: string;
    /** Every user has a role: one that people still have cannot be deleted (`role_in_use`). `null` is for the case that it is gone all the same */
    role: RoleRef | null;
    status: "invited" | "active" | "disabled";
    lastLoginAt: string | null;
    createdAt: string;
}

export interface Session {
    /** Only in the answer that opens the session (login, set password) */
    token?: string;
    expiresAt: string;
    /** `user`: a site user. `team`: a Perafly team member in Studio. `preview`: read-only draft preview */
    kind: "user" | "team" | "preview";
    /** `null` in a preview session. A team member has no user id */
    user: { id: string | null; email: string; name: string } | null;
    /** The site user's role; `null` for a team member (the grants come from the team role) and in a preview session */
    role: RoleRef | null;
    grants: Grants;
    project: { id: string; name: string; url: string; previewPath: string | null };
}

export interface Invitation {
    user: SiteUser;
    /** Returned once, when the user was created without a password */
    setPasswordUrl?: string;
    expiresAt?: string;
}

/* ─── Storage ─── */

export interface StorageObject {
    /** Starts with `public/` or `private/` */
    path: string;
    size: number;
    contentType: string;
    /** Public address; `null` under `private/` */
    url: string | null;
    updatedAt: string;
    updatedBy: Actor | null;
}

export interface StoragePage {
    data: StorageObject[];
    /** One level of folders under the prefix */
    folders: string[];
    nextCursor: string | null;
    usage: { bytes: number; limit: number | null };
}

/* ─── Change hook ─── */

export type HookEventType = "record.created" | "record.updated" | "record.deleted" | "record.published" | "record.unpublished";

/** Body of the change hook Perafly sends to the site (docs/API.md §20.4) */
export interface HookEvent<T = Fields> {
    id: string;
    type: HookEventType;
    createdAt: string;
    project: { id: string; name: string };
    collection: string;
    /** Only `{ id }` on `record.deleted` and `record.unpublished` */
    record: { id: string } & Partial<T> & Partial<SystemFields>;
}
