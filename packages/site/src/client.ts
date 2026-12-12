import { PeraflyError, type Problem } from "./errors";
import type {
    Analytics, AnalyticsRange, CheckoutInput, CheckoutResult, Collection, ContentRecord, Fields, Filter, Grants, Invitation, ListQuery, Page, Revision,
    RevisionDetail, Role, Session, SiteUser, StorageObject, StoragePage, StoreOrder, StoreSettings
} from "./types";

export const DEFAULT_API_URL = "https://api.perafly.com";

/** The record reference of a `kind: "single"` collection */
export const SINGLE = "single";

type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

/** `fetch` options plus the two keys Next.js reads; other runtimes ignore them */
export type FetchInit = RequestInit & { next?: { revalidate?: number | false; tags?: string[] } };

/** What a request is about, for `ClientOptions.init` */
export interface RequestContext {
    method: Method;
    /** Path under `/v1/projects/{project}` */
    path: string;
    /** Set on record and schema requests */
    collection?: string;
    /** The request reads the draft view */
    draft: boolean;
}

export type TokenSource = string | null | undefined | (() => string | null | undefined | Promise<string | null | undefined>);

export interface ClientOptions {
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

export interface ReadOptions {
    /** Read the draft view (`true`) or the published view (`false`) whatever the client's default is */
    draft?: boolean;
    init?: FetchInit;
}

export interface WriteOptions {
    /** Publish in the same request (collections with `drafts: true`; needs the right to publish) */
    publish?: boolean;
    init?: FetchInit;
}

interface CallOptions {
    query?: Record<string, string | number | boolean | undefined>;
    body?: unknown;
    /** `false`: send no credential (login and the password endpoints) */
    auth?: boolean;
    collection?: string;
    draft?: boolean;
    init?: FetchInit;
}

export interface CollectionClient<T = Fields> {
    list(query?: ListQuery, options?: ReadOptions): Promise<Page<ContentRecord<T>>>;
    /** Every page, up to `max` records (default 1000). Each page is one request */
    all(query?: Omit<ListQuery, "cursor"> & { max?: number }, options?: ReadOptions): Promise<ContentRecord<T>[]>;
    /** First match or `null` */
    first(query?: Omit<ListQuery, "limit" | "cursor">, options?: ReadOptions): Promise<ContentRecord<T> | null>;
    /** The record, or `null` when it does not exist (or is not published, in the published view) */
    get(id: string, options?: ReadOptions): Promise<ContentRecord<T> | null>;
    create(data: Partial<T>, options?: WriteOptions): Promise<ContentRecord<T>>;
    /** Partial: a top-level field is replaced whole; `null` removes it */
    update(id: string, data: Partial<{ [K in keyof T]: T[K] | null }>, options?: WriteOptions): Promise<ContentRecord<T>>;
    delete(id: string): Promise<void>;
    publish(id: string): Promise<ContentRecord<T>>;
    unpublish(id: string): Promise<ContentRecord<T>>;
    revisions(id: string): Promise<Revision[]>;
    revision(id: string, revision: string): Promise<RevisionDetail<T>>;
    /** Writes the revision into the draft; does not publish */
    restore(id: string, revision: string): Promise<ContentRecord<T>>;
}

export interface SingleClient<T = Fields> {
    /** The record, or `null` before its first write (or first publish, in the published view) */
    get(options?: ReadOptions): Promise<ContentRecord<T> | null>;
    /** Creates the record on first use */
    save(data: Partial<{ [K in keyof T]: T[K] | null }>, options?: WriteOptions): Promise<ContentRecord<T>>;
    delete(): Promise<void>;
    publish(): Promise<ContentRecord<T>>;
    unpublish(): Promise<ContentRecord<T>>;
    revisions(): Promise<Revision[]>;
    revision(revision: string): Promise<RevisionDetail<T>>;
    restore(revision: string): Promise<ContentRecord<T>>;
}

export interface PeraflyClient {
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
        login(email: string, password: string): Promise<Session & { token: string }>;
        logout(): Promise<void>;
        me(): Promise<Session>;
        update(changes: { name?: string; currentPassword?: string; newPassword?: string }): Promise<Session>;
        /** Always resolves, whether the account exists or not */
        forgotPassword(email: string): Promise<void>;
        /** Finishes an invitation or a reset with the `pfi_…` token from the link */
        setPassword(input: { token: string; password: string; name?: string }): Promise<Session & { token: string }>;
        /** A read-only, one-hour token for the site's draft preview endpoint */
        preview(): Promise<{ token: string; expiresAt: string }>;
    };
    readonly users: {
        list(): Promise<SiteUser[]>;
        get(id: string): Promise<SiteUser>;
        /** Without `password` the user is invited by email and `setPasswordUrl` is returned once */
        create(input: { email: string; role: string; name?: string; password?: string; locale?: "en" | "tr" }): Promise<Invitation>;
        update(id: string, changes: { name?: string; role?: string; disabled?: boolean }): Promise<SiteUser>;
        delete(id: string): Promise<void>;
        passwordLink(id: string): Promise<{ setPasswordUrl: string; expiresAt: string }>;
    };
    /** The site's traffic summary: a session whose role has `analytics`, or a team key with `usage.read` */
    analytics(options?: { range?: AnalyticsRange }): Promise<Analytics>;
    /** The store (backend docs/API.md §24) */
    readonly store: {
        /**
         * Places an order from the browser with the publishable key and returns the payment page. Prices, discount and
         * shipping are worked out on the server; stock is held for 30 minutes
         */
        checkout(input: CheckoutInput): Promise<CheckoutResult>;
        /** The order for the thank-you page; `token` is the view token from `checkout` (or the return address) */
        order(id: string, token: string): Promise<StoreOrder>;
        /** Store settings (never the payment key): a site session or a team key */
        settings(): Promise<StoreSettings>;
        /** Changes currency, shipping, the order email or the return paths: a team key, or a session with the `users` permission */
        updateSettings(changes: { currency?: StoreSettings["currency"]; shipping?: StoreSettings["shipping"]; orderEmail?: string | null; successPath?: string; cancelPath?: string }): Promise<StoreSettings>;
        /** Marks a paid order as shipped and emails the customer (unless `notify: false`) */
        fulfill(id: string, input?: { carrier?: string; trackingNumber?: string; trackingUrl?: string; notify?: boolean }): Promise<StoreOrder>;
    };
    readonly roles: {
        list(): Promise<Role[]>;
        create(input: { name: string; label?: string; grants: Partial<Grants> }): Promise<Role>;
        /** `role`: the role's name or `rol_…` id */
        update(role: string, changes: { label?: string; grants?: Partial<Grants> }): Promise<Role>;
        delete(role: string): Promise<void>;
    };
    /** Project storage (`public/…`, `private/…`) */
    readonly media: {
        list(query?: { prefix?: string; limit?: number; cursor?: string }): Promise<StoragePage>;
        /** Uploads and overwrites. `path` starts with `public/` or `private/` */
        upload(path: string, body: Blob | ArrayBuffer | ArrayBufferView | string, options?: { contentType?: string }): Promise<StorageObject>;
        /** The object and a download address signed for 15 minutes */
        file(path: string): Promise<StorageObject & { downloadUrl: string }>;
        move(input: { from: string; to: string; overwrite?: boolean }): Promise<{ moved: number }>;
        delete(target: { path: string } | { prefix: string }): Promise<{ deleted: number }>;
    };
    /** The same project and settings with another site session token */
    withToken(token: TokenSource): PeraflyClient;
    /** Any other endpoint under `/v1/projects/{project}` */
    request<R = unknown>(method: Method, path: string, options?: { query?: Record<string, string | number | boolean | undefined>; body?: unknown; init?: FetchInit }): Promise<R>;
}

const segment = (value: string, what: string): string => {
    if (typeof value !== "string" || value === "") throw new TypeError(`@perafly/site: ${what} is required`);
    return encodeURIComponent(value);
};

const filterEntries = (filter: Record<string, Filter> | undefined): [string, string][] => {
    const out: [string, string][] = [];
    for (const [field, condition] of Object.entries(filter || {})) {
        if (condition === undefined || condition === null) continue;
        if (typeof condition !== "object") {
            out.push([`filter[${field}]`, String(condition)]);
            continue;
        }
        for (const [operator, value] of Object.entries(condition)) {
            if (value === undefined || value === null) continue;
            out.push([`filter[${field}][${operator}]`, Array.isArray(value) ? value.map(String).join(",") : String(value)]);
        }
    }
    return out;
};

const toQuery = (entries: [string, string | number | boolean | undefined][]): string => {
    const parts = entries.filter(([, value]) => value !== undefined && value !== "").map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    return parts.length ? `?${parts.join("&")}` : "";
};

const listEntries = (query: ListQuery): [string, string | number | undefined][] => [
    ...filterEntries(query.filter),
    ["sort", Array.isArray(query.sort) ? query.sort.join(",") : query.sort],
    ["limit", query.limit],
    ["cursor", query.cursor]
];

/** Per-call options over shared ones: `next.tags` add up, and an explicit `no-store` drops shared caching */
const mergeInit = (shared: FetchInit | undefined, own: FetchInit | undefined): FetchInit => {
    const out: FetchInit = { ...shared, ...own };
    if (own?.cache === "no-store") delete out.next;
    else if (shared?.next || own?.next) {
        const tags = [...new Set([...(shared?.next?.tags || []), ...(own?.next?.tags || [])])];
        out.next = { ...shared?.next, ...own?.next, ...(tags.length ? { tags } : {}) };
    }
    return out;
};

const toBlob = (body: Blob | ArrayBuffer | ArrayBufferView | string, contentType: string | undefined): Blob => {
    if (typeof Blob !== "undefined" && body instanceof Blob) return contentType && body.type !== contentType ? body.slice(0, body.size, contentType) : body;
    // A view may cover part of a larger buffer: copy exactly its bytes
    const part = ArrayBuffer.isView(body) ? new Uint8Array(body.buffer, body.byteOffset, body.byteLength).slice() : (body as ArrayBuffer | string);
    return new Blob([part], contentType ? { type: contentType } : undefined);
};

/**
 * A client for one project. Stateless: it keeps no session and writes no cookie.
 *
 * ```ts
 * const perafly = createClient({ project: "prj_…", key: process.env.PERAFLY_SECRET_KEY });
 * const posts = await perafly.collection<Post>("posts").list({ sort: "-createdAt", limit: 10 });
 * const home = await perafly.single<Home>("home").get();
 * ```
 */
export const createClient = (options: ClientOptions): PeraflyClient => {
    const project = segment(options.project, "project");
    const base = (options.baseUrl || DEFAULT_API_URL).replace(/\/+$/, "");
    const key = options.key || undefined;
    const draftDefault = options.draft === true;
    if (key?.startsWith("pfk_") && typeof window !== "undefined" && typeof document !== "undefined") {
        throw new Error("@perafly/site: the secret key (pfk_…) must stay on the server. Use the publishable key (pfp_…) or a site session in the browser.");
    }
    const doFetch: typeof fetch = (input, init) => (options.fetch || globalThis.fetch)(input, init);

    const credential = async (): Promise<string | undefined> => {
        const token = typeof options.token === "function" ? await options.token() : options.token;
        return token || key;
    };

    const fail = async (response: Response): Promise<never> => {
        let problem: Problem = { status: response.status, code: "http_error", title: response.statusText || `HTTP ${response.status}` };
        try {
            const body: unknown = await response.json();
            if (body && typeof body === "object" && typeof (body as Problem).code === "string") problem = { ...(body as Problem), status: response.status };
        } catch {
            // Not the API's own answer (a proxy's page): the status is all there is
        }
        const seconds = Number(response.headers.get("retry-after"));
        throw new PeraflyError(problem, Number.isFinite(seconds) && seconds > 0 ? seconds : undefined);
    };

    const send = async (url: string, init: FetchInit): Promise<Response> => {
        try {
            return await doFetch(url, init);
        } catch (cause) {
            throw new PeraflyError({ status: 0, code: "network_error", title: "Network error", detail: cause instanceof Error ? cause.message : String(cause) }, undefined, cause);
        }
    };

    const call = async <R>(method: Method, path: string, o: CallOptions = {}): Promise<R> => {
        const draft = o.draft === true;
        const context: RequestContext = { method, path, draft, ...(o.collection ? { collection: o.collection } : {}) };
        const shared = typeof options.init === "function" ? options.init(context) : options.init;
        const headers = new Headers(shared?.headers);
        new Headers(o.init?.headers).forEach((value, name) => headers.set(name, value));
        headers.set("Accept", "application/json");
        if (o.body !== undefined) headers.set("Content-Type", "application/json");
        const bearer = o.auth === false ? undefined : await credential();
        if (bearer) headers.set("Authorization", `Bearer ${bearer}`);
        else headers.delete("Authorization");
        const query = toQuery(Object.entries({ ...o.query, ...(draft ? { draft: true } : {}) }));
        const response = await send(`${base}/v1/projects/${project}${path}${query}`, {
            ...mergeInit(shared, o.init), method, headers, ...(o.body === undefined ? {} : { body: JSON.stringify(o.body) })
        });
        if (!response.ok) return fail(response);
        if (response.status === 204 || response.status === 202) return undefined as R;
        const text = await response.text();
        if (!text) return undefined as R;
        try {
            return JSON.parse(text) as R;
        } catch (cause) {
            // A 2xx that is not JSON did not come from the API (a proxy or a captive portal answered)
            throw new PeraflyError({ status: response.status, code: "invalid_response", title: "The answer is not JSON" }, undefined, cause);
        }
    };

    const draftOf = (o: ReadOptions | undefined) => o?.draft ?? draftDefault;
    const missing = (error: unknown): null => {
        if (error instanceof PeraflyError && error.code === "record_not_found") return null;
        throw error;
    };

    /** Record endpoints shared by list and single collections; `ref` is a record id or `single` */
    const record = <T>(name: string) => {
        const root = `/data/${segment(name, "collection")}`;
        const at = (ref: string, tail = "") => `${root}/${segment(ref, "record")}${tail}`;
        return {
            root,
            get: (ref: string, o?: ReadOptions) =>
                call<ContentRecord<T>>("GET", at(ref), { collection: name, draft: draftOf(o), init: o?.init }).catch(missing),
            update: (ref: string, data: unknown, o?: WriteOptions) =>
                call<ContentRecord<T>>("PATCH", at(ref), { collection: name, body: data, query: { publish: o?.publish || undefined }, init: o?.init }),
            delete: (ref: string) => call<void>("DELETE", at(ref), { collection: name }),
            publish: (ref: string) => call<ContentRecord<T>>("POST", at(ref, "/publish"), { collection: name }),
            unpublish: (ref: string) => call<ContentRecord<T>>("POST", at(ref, "/unpublish"), { collection: name }),
            revisions: async (ref: string) => (await call<{ data: Revision[] }>("GET", at(ref, "/revisions"), { collection: name, init: { cache: "no-store" } })).data,
            revision: (ref: string, revision: string) =>
                call<RevisionDetail<T>>("GET", at(ref, `/revisions/${segment(revision, "revision")}`), { collection: name, init: { cache: "no-store" } }),
            restore: (ref: string, revision: string) => call<ContentRecord<T>>("POST", at(ref, `/revisions/${segment(revision, "revision")}/restore`), { collection: name })
        };
    };

    const collection = <T = Fields>(name: string): CollectionClient<T> => {
        const r = record<T>(name);
        const list = (query: ListQuery = {}, o?: ReadOptions) =>
            call<Page<ContentRecord<T>>>("GET", r.root, { collection: name, draft: draftOf(o), query: Object.fromEntries(listEntries(query)), init: o?.init });
        return {
            list,
            all: async ({ max = 1000, ...query } = {}, o) => {
                const out: ContentRecord<T>[] = [];
                let cursor: string | undefined;
                do {
                    const page = await list({ ...query, limit: Math.min(query.limit ?? 100, max - out.length), cursor }, o);
                    out.push(...page.data);
                    cursor = page.nextCursor || undefined;
                } while (cursor && out.length < max);
                return out;
            },
            first: async (query = {}, o) => (await list({ ...query, limit: 1 }, o)).data[0] ?? null,
            get: r.get,
            create: (data, o) => call<ContentRecord<T>>("POST", r.root, { collection: name, body: data, query: { publish: o?.publish || undefined }, init: o?.init }),
            update: r.update,
            delete: r.delete,
            publish: r.publish,
            unpublish: r.unpublish,
            revisions: r.revisions,
            revision: r.revision,
            restore: r.restore
        };
    };

    const single = <T = Fields>(name: string): SingleClient<T> => {
        const r = record<T>(name);
        return {
            get: (o) => r.get(SINGLE, o),
            save: (data, o) => r.update(SINGLE, data, o),
            delete: () => r.delete(SINGLE),
            publish: () => r.publish(SINGLE),
            unpublish: () => r.unpublish(SINGLE),
            revisions: () => r.revisions(SINGLE),
            revision: (revision) => r.revision(SINGLE, revision),
            restore: (revision) => r.restore(SINGLE, revision)
        };
    };

    // Sessions, users and roles are never cached by a framework's fetch cache
    const fresh: FetchInit = { cache: "no-store" };

    return {
        project: options.project,
        draft: draftDefault,
        collection,
        single,
        collections: {
            list: async () => (await call<{ data: Collection[] }>("GET", "/collections")).data,
            get: (name) => call<Collection>("GET", `/collections/${segment(name, "collection")}`, { collection: name })
        },
        auth: {
            login: (email, password) => call("POST", "/auth/login", { body: { email, password }, auth: false, init: fresh }),
            logout: () => call("POST", "/auth/logout", { init: fresh }),
            me: () => call("GET", "/auth/me", { init: fresh }),
            update: (changes) => call("PATCH", "/auth/me", { body: changes, init: fresh }),
            forgotPassword: (email) => call("POST", "/auth/password/forgot", { body: { email }, auth: false, init: fresh }),
            setPassword: (input) => call("POST", "/auth/password/set", { body: input, auth: false, init: fresh }),
            preview: () => call("POST", "/auth/preview", { init: fresh })
        },
        users: {
            list: async () => (await call<{ data: SiteUser[] }>("GET", "/users", { init: fresh })).data,
            get: (id) => call("GET", `/users/${segment(id, "user")}`, { init: fresh }),
            create: (input) => call("POST", "/users", { body: input, init: fresh }),
            update: (id, changes) => call("PATCH", `/users/${segment(id, "user")}`, { body: changes, init: fresh }),
            delete: (id) => call("DELETE", `/users/${segment(id, "user")}`, { init: fresh }),
            passwordLink: (id) => call("POST", `/users/${segment(id, "user")}/password-link`, { init: fresh })
        },
        analytics: (o = {}) => call("GET", "/analytics", { query: o.range ? { range: o.range } : {}, init: fresh }),
        store: {
            checkout: (input) => call("POST", "/store/checkout", { body: input, init: fresh }),
            order: (id, token) => call("GET", `/store/orders/${segment(id, "order")}`, { query: { token }, auth: false, init: fresh }),
            settings: () => call("GET", "/store/settings", { init: fresh }),
            updateSettings: (changes) => call("PATCH", "/store/settings", { body: changes, init: fresh }),
            fulfill: (id, input = {}) => call("POST", `/store/orders/${segment(id, "order")}/fulfill`, { body: input, init: fresh })
        },
        roles: {
            list: async () => (await call<{ data: Role[] }>("GET", "/roles", { init: fresh })).data,
            create: (input) => call("POST", "/roles", { body: input, init: fresh }),
            update: (role, changes) => call("PATCH", `/roles/${segment(role, "role")}`, { body: changes, init: fresh }),
            delete: (role) => call("DELETE", `/roles/${segment(role, "role")}`, { init: fresh })
        },
        media: {
            list: (query = {}) => call("GET", "/storage", { query, init: fresh }),
            upload: async (path, body, o = {}) => {
                const blob = toBlob(body, o.contentType);
                const contentType = o.contentType || blob.type || undefined;
                const ticket = await call<{ uploadUrl: string; method: "PUT" }>("POST", "/storage/uploads", {
                    body: { path, size: blob.size, ...(contentType ? { contentType } : {}) }, init: fresh
                });
                // The upload address is signed: no credential goes with the file
                const response = await send(ticket.uploadUrl, { method: ticket.method, body: blob, ...(contentType ? { headers: { "Content-Type": contentType } } : {}) });
                if (!response.ok) return fail(response);
                return (await response.json()) as StorageObject;
            },
            file: (path) => call("GET", "/storage/file", { query: { path }, init: fresh }),
            move: (input) => call("POST", "/storage/move", { body: input, init: fresh }),
            delete: (target) => call("DELETE", "/storage", { query: { ...target }, init: fresh })
        },
        withToken: (token) => createClient({ ...options, token }),
        request: (method, path, o = {}) => call(method, path.startsWith("/") ? path : `/${path}`, o)
    };
};
