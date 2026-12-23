/*
 * Next.js (App Router) adapter: a server client that follows Draft Mode, the change-hook receiver that revalidates
 * cached content, and the endpoint that opens a draft preview. `next` is a peer dependency of this entry only.
 */
import { revalidatePath, revalidateTag } from "next/cache";
import { cookies, draftMode } from "next/headers";
import { createClient, type ClientOptions, type FetchInit, type PeraflyClient, type RequestContext } from "./client";
import { PeraflyError } from "./errors";
import { parseHookEvent, verifySignature } from "./signature";
import type { HookEvent, Session } from "./types";

/** Holds the read-only preview token (`HttpOnly`); set by `previewHandler`, read by `serverClient` */
export const PREVIEW_COOKIE = "perafly_preview";
/** Next.js's own Draft Mode cookie */
const BYPASS_COOKIE = "__prerender_bypass";
/** Tag on every cached read of this package */
export const CONTENT_TAG = "perafly";
/** Tag on every cached read of one collection; the change hook revalidates it */
export const collectionTag = (collection: string): string => `${CONTENT_TAG}:${collection}`;
/**
 * Tag on every cached catalogue read (`store.storefront`, `store.products`, `store.categories`). No store change hook
 * exists yet: stock and price changes reach a cached page within `revalidate`, or call `revalidateTag(STORE_TAG)`
 * yourself. Quote and checkout always read live data
 */
export const STORE_TAG = `${CONTENT_TAG}:store`;

const SITE_TOKEN = /^pfu_[0-9A-Za-z]{40}$/;

const env = (name: string): string | undefined => (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.[name] || undefined;

export interface ServerClientOptions {
    /** Default `PERAFLY_PROJECT_ID` */
    project?: string;
    /** Default `PERAFLY_SECRET_KEY`, then `PERAFLY_PUBLISHABLE_KEY` */
    key?: string;
    /** Default `PERAFLY_API_URL`, then `https://api.perafly.com` */
    baseUrl?: string;
    /**
     * How long published content and the store's catalogue may be served from Next's cache when no change hook arrives, in seconds. `false`
     * keeps it until the hook revalidates it; `0` never caches. Default 60.
     */
    revalidate?: number | false;
}

const cacheInit = (request: RequestContext, revalidate: number | false): FetchInit | undefined => {
    if (request.method !== "GET" || request.draft) return undefined;
    const tag = request.catalog ? STORE_TAG : request.collection ? collectionTag(request.collection) : undefined;
    if (!tag) return undefined;
    if (revalidate === 0) return { cache: "no-store" };
    return { next: { tags: [CONTENT_TAG, tag], revalidate } };
};

/** The preview token, when Draft Mode is on. Cookies are read only then, so static pages stay static */
const previewToken = async (): Promise<string | undefined> => {
    let enabled = false;
    try {
        enabled = (await draftMode()).isEnabled;
    } catch {
        // Outside a request (generateStaticParams, a build script): the published view
        return undefined;
    }
    if (!enabled) return undefined;
    const value = (await cookies()).get(PREVIEW_COOKIE)?.value;
    return value && SITE_TOKEN.test(value) ? value : undefined;
};

/** A preview whose session ended (expired, revoked) shows the published view instead of failing the page */
const previewFetch = (key: string | undefined): typeof fetch => async (input, init) => {
    const response = await globalThis.fetch(input, init);
    if (response.status !== 401 || (init?.method || "GET").toUpperCase() !== "GET") return response;
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    url.searchParams.delete("draft");
    const headers = new Headers(init?.headers);
    if (key) headers.set("Authorization", `Bearer ${key}`);
    else headers.delete("Authorization");
    return globalThis.fetch(url, { ...init, headers });
};

/**
 * The client for Server Components, Route Handlers and Server Actions.
 *
 * ```ts
 * const perafly = await serverClient();
 * const home = await perafly.single<Home>("home").get();
 * ```
 *
 * Normally it reads published content with the project key and tags the reads for the change hook; the store's
 * catalogue reads are tagged `STORE_TAG`. While Draft Mode
 * is on (opened by `previewHandler`) it reads drafts with the visitor's preview token and caches nothing;
 * `perafly.draft` tells which.
 */
export const serverClient = async (options: ServerClientOptions = {}): Promise<PeraflyClient> => {
    const project = options.project || env("PERAFLY_PROJECT_ID");
    if (!project) throw new Error("@perafly/site: PERAFLY_PROJECT_ID is not set (or pass `project`)");
    const key = options.key || env("PERAFLY_SECRET_KEY") || env("PERAFLY_PUBLISHABLE_KEY");
    const baseUrl = options.baseUrl || env("PERAFLY_API_URL");
    const base: ClientOptions = { project, ...(key ? { key } : {}), ...(baseUrl ? { baseUrl } : {}) };
    const token = await previewToken();
    if (token) return createClient({ ...base, token, draft: true, fetch: previewFetch(key), init: { cache: "no-store" } });
    const revalidate = options.revalidate ?? 60;
    return createClient({ ...base, init: (request) => cacheInit(request, revalidate) });
};

/* ─── Change hook ─── */

export interface RevalidateOptions {
    /** Default `PERAFLY_WEBHOOK_SECRET` */
    secret?: string;
    /** Paths to revalidate besides the collection's tag: `(event) => ["/blog"]` */
    paths?: (event: HookEvent) => string[] | void | Promise<string[] | void>;
    /** Runs after revalidation. If it throws, the answer is 500 and Perafly delivers the hook again */
    onEvent?: (event: HookEvent) => void | Promise<void>;
}

const json = (status: number, body: unknown): Response =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/**
 * The `POST` handler for a collection's change hook. Verifies the signature, then revalidates what `serverClient`
 * cached for that collection.
 *
 * ```ts
 * // app/api/perafly/revalidate/route.ts
 * export const POST = revalidateHandler();
 * ```
 */
export const revalidateHandler = (options: RevalidateOptions = {}) => async (request: Request): Promise<Response> => {
    const secret = options.secret || env("PERAFLY_WEBHOOK_SECRET");
    if (!secret) return json(500, { error: "webhook_secret_missing" });
    const body = await request.text();
    if (!(await verifySignature(secret, body, request.headers.get("perafly-signature")))) return json(401, { error: "invalid_signature" });
    const event = parseHookEvent(body);
    if (!event) return json(400, { error: "invalid_event" });
    const tags = [collectionTag(event.collection)];
    // `expire: 0`: the next visitor gets the new content, not a stale copy while it refreshes
    for (const tag of tags) revalidateTag(tag, { expire: 0 });
    const paths = (await options.paths?.(event)) || [];
    for (const path of paths) revalidatePath(path);
    await options.onEvent?.(event);
    return json(200, { revalidated: true, tags, paths });
};

/* ─── Draft preview ─── */

export interface PreviewOptions {
    /** Default `PERAFLY_PROJECT_ID` */
    project?: string;
    /** Default `PERAFLY_API_URL` */
    baseUrl?: string;
}

/** A path on this site, or `/`. Anything that could leave the site (`//host`, `\`, a scheme) is refused */
export const sitePath = (input: string | null | undefined): string => {
    if (typeof input !== "string" || !input.startsWith("/") || input.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(input)) return "/";
    try {
        const url = new URL(input, "http://site.invalid");
        return url.origin === "http://site.invalid" ? url.pathname + url.search + url.hash : "/";
    } catch {
        return "/";
    }
};

const isSecure = (request: Request): boolean => {
    const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    return (forwarded || new URL(request.url).protocol.replace(":", "")) === "https";
};

/**
 * Cookie attributes for a preview that also works inside Studio's frame. There the site is a third party: the cookie
 * must be `SameSite=None; Secure`, and `Partitioned` so browsers that block third-party cookies keep it. Plain http
 * (local development) cannot set those; `Lax` works there because localhost ports are the same site.
 */
const cookieScope = (request: Request) =>
    isSecure(request) ? { httpOnly: true, path: "/", secure: true, sameSite: "none" as const, partitioned: true } : { httpOnly: true, path: "/", secure: false, sameSite: "lax" as const };

const plain = (status: number, message: string): Response =>
    new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });

const redirect = (to: string): Response => new Response(null, { status: 307, headers: { Location: to, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });

/**
 * The `GET` handler Studio opens to show drafts: `?token=<preview token>&to=<path>`. It checks the token with the API
 * (only a read-only `preview` session is accepted), turns Draft Mode on, keeps the token in an `HttpOnly` cookie and
 * redirects to `to`.
 *
 * ```ts
 * // app/api/perafly/preview/route.ts
 * export const GET = previewHandler();
 * ```
 */
export const previewHandler = (options: PreviewOptions = {}) => async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const token = url.searchParams.get("token") || "";
    if (!SITE_TOKEN.test(token)) return plain(401, "This preview link is not valid.");
    const project = options.project || env("PERAFLY_PROJECT_ID");
    if (!project) return plain(500, "PERAFLY_PROJECT_ID is not set.");
    const baseUrl = options.baseUrl || env("PERAFLY_API_URL");
    let session: Session;
    try {
        session = await createClient({ project, token, ...(baseUrl ? { baseUrl } : {}) }).auth.me();
    } catch (error) {
        const refused = error instanceof PeraflyError && (error.status === 401 || error.status === 403);
        return refused ? plain(401, "This preview link has expired. Open the preview again from Studio.") : plain(502, "The preview could not be verified. Try again.");
    }
    // A sign-in token must never arrive in an address: only the read-only kind is accepted here
    if (session.kind !== "preview") return plain(403, "This is not a preview link.");
    const scope = cookieScope(request);
    (await draftMode()).enable();
    const jar = await cookies();
    jar.set({ name: PREVIEW_COOKIE, value: token, expires: new Date(session.expiresAt), ...scope });
    // Next's Draft Mode cookie is not partitioned, so it is lost inside the frame: set it again with our attributes
    const bypass = jar.get(BYPASS_COOKIE)?.value;
    if (bypass) jar.set({ name: BYPASS_COOKIE, value: bypass, ...scope });
    return redirect(sitePath(url.searchParams.get("to")));
};

/**
 * The `GET` handler that leaves the preview: ends the preview session, clears both cookies and redirects to `?to=`.
 *
 * ```ts
 * // app/api/perafly/exit-preview/route.ts
 * export const GET = exitPreviewHandler();
 * ```
 */
export const exitPreviewHandler = (options: PreviewOptions = {}) => async (request: Request): Promise<Response> => {
    const scope = cookieScope(request);
    const jar = await cookies();
    const token = jar.get(PREVIEW_COOKIE)?.value;
    const project = options.project || env("PERAFLY_PROJECT_ID");
    if (project && token && SITE_TOKEN.test(token)) {
        const baseUrl = options.baseUrl || env("PERAFLY_API_URL");
        // Best effort: the token expires within the hour anyway
        await createClient({ project, token, ...(baseUrl ? { baseUrl } : {}) }).auth.logout().catch(() => undefined);
    }
    (await draftMode()).disable();
    const gone = new Date(0);
    jar.set({ name: PREVIEW_COOKIE, value: "", expires: gone, ...scope });
    // A partitioned cookie is removed only by a deletion that is partitioned too
    jar.set({ name: BYPASS_COOKIE, value: "", expires: gone, ...scope });
    return redirect(sitePath(new URL(request.url).searchParams.get("to")));
};
