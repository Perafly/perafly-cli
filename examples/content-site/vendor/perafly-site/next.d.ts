import { H as HookEvent, p as PeraflyClient } from './client-Dd2pDLUX.js';

/** Holds the read-only preview token (`HttpOnly`); set by `previewHandler`, read by `serverClient` */
declare const PREVIEW_COOKIE = "perafly_preview";
/** Tag on every cached read of this package */
declare const CONTENT_TAG = "perafly";
/** Tag on every cached read of one collection; the change hook revalidates it */
declare const collectionTag: (collection: string) => string;
interface ServerClientOptions {
    /** Default `PERAFLY_PROJECT_ID` */
    project?: string;
    /** Default `PERAFLY_SECRET_KEY`, then `PERAFLY_PUBLISHABLE_KEY` */
    key?: string;
    /** Default `PERAFLY_API_URL`, then `https://api.perafly.com` */
    baseUrl?: string;
    /**
     * How long published content may be served from Next's cache when no change hook arrives, in seconds. `false`
     * keeps it until the hook revalidates it; `0` never caches. Default 60.
     */
    revalidate?: number | false;
}
/**
 * The client for Server Components, Route Handlers and Server Actions.
 *
 * ```ts
 * const perafly = await serverClient();
 * const home = await perafly.single<Home>("home").get();
 * ```
 *
 * Normally it reads published content with the project key and tags the reads for the change hook. While Draft Mode
 * is on (opened by `previewHandler`) it reads drafts with the visitor's preview token and caches nothing;
 * `perafly.draft` tells which.
 */
declare const serverClient: (options?: ServerClientOptions) => Promise<PeraflyClient>;
interface RevalidateOptions {
    /** Default `PERAFLY_WEBHOOK_SECRET` */
    secret?: string;
    /** Paths to revalidate besides the collection's tag: `(event) => ["/blog"]` */
    paths?: (event: HookEvent) => string[] | void | Promise<string[] | void>;
    /** Runs after revalidation. If it throws, the answer is 500 and Perafly delivers the hook again */
    onEvent?: (event: HookEvent) => void | Promise<void>;
}
/**
 * The `POST` handler for a collection's change hook. Verifies the signature, then revalidates what `serverClient`
 * cached for that collection.
 *
 * ```ts
 * // app/api/perafly/revalidate/route.ts
 * export const POST = revalidateHandler();
 * ```
 */
declare const revalidateHandler: (options?: RevalidateOptions) => (request: Request) => Promise<Response>;
interface PreviewOptions {
    /** Default `PERAFLY_PROJECT_ID` */
    project?: string;
    /** Default `PERAFLY_API_URL` */
    baseUrl?: string;
}
/** A path on this site, or `/`. Anything that could leave the site (`//host`, `\`, a scheme) is refused */
declare const sitePath: (input: string | null | undefined) => string;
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
declare const previewHandler: (options?: PreviewOptions) => (request: Request) => Promise<Response>;
/**
 * The `GET` handler that leaves the preview: ends the preview session, clears both cookies and redirects to `?to=`.
 *
 * ```ts
 * // app/api/perafly/exit-preview/route.ts
 * export const GET = exitPreviewHandler();
 * ```
 */
declare const exitPreviewHandler: (options?: PreviewOptions) => (request: Request) => Promise<Response>;

export { CONTENT_TAG, PREVIEW_COOKIE, type PreviewOptions, type RevalidateOptions, type ServerClientOptions, collectionTag, exitPreviewHandler, previewHandler, revalidateHandler, serverClient, sitePath };
