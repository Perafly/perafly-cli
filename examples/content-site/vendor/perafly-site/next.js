import {
  PeraflyError,
  createClient,
  parseHookEvent,
  verifySignature
} from "./chunk-QDJKDDKN.js";

// src/next.ts
import { revalidatePath, revalidateTag } from "next/cache";
import { cookies, draftMode } from "next/headers";
var PREVIEW_COOKIE = "perafly_preview";
var BYPASS_COOKIE = "__prerender_bypass";
var CONTENT_TAG = "perafly";
var collectionTag = (collection) => `${CONTENT_TAG}:${collection}`;
var SITE_TOKEN = /^pfu_[0-9A-Za-z]{40}$/;
var env = (name) => globalThis.process?.env?.[name] || void 0;
var cacheInit = (request, revalidate) => {
  if (request.method !== "GET" || !request.collection || request.draft) return void 0;
  if (revalidate === 0) return { cache: "no-store" };
  return { next: { tags: [CONTENT_TAG, collectionTag(request.collection)], revalidate } };
};
var previewToken = async () => {
  let enabled = false;
  try {
    enabled = (await draftMode()).isEnabled;
  } catch {
    return void 0;
  }
  if (!enabled) return void 0;
  const value = (await cookies()).get(PREVIEW_COOKIE)?.value;
  return value && SITE_TOKEN.test(value) ? value : void 0;
};
var previewFetch = (key) => async (input, init) => {
  const response = await globalThis.fetch(input, init);
  if (response.status !== 401 || (init?.method || "GET").toUpperCase() !== "GET") return response;
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  url.searchParams.delete("draft");
  const headers = new Headers(init?.headers);
  if (key) headers.set("Authorization", `Bearer ${key}`);
  else headers.delete("Authorization");
  return globalThis.fetch(url, { ...init, headers });
};
var serverClient = async (options = {}) => {
  const project = options.project || env("PERAFLY_PROJECT_ID");
  if (!project) throw new Error("@perafly/site: PERAFLY_PROJECT_ID is not set (or pass `project`)");
  const key = options.key || env("PERAFLY_SECRET_KEY") || env("PERAFLY_PUBLISHABLE_KEY");
  const baseUrl = options.baseUrl || env("PERAFLY_API_URL");
  const base = { project, ...key ? { key } : {}, ...baseUrl ? { baseUrl } : {} };
  const token = await previewToken();
  if (token) return createClient({ ...base, token, draft: true, fetch: previewFetch(key), init: { cache: "no-store" } });
  const revalidate = options.revalidate ?? 60;
  return createClient({ ...base, init: (request) => cacheInit(request, revalidate) });
};
var json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
var revalidateHandler = (options = {}) => async (request) => {
  const secret = options.secret || env("PERAFLY_WEBHOOK_SECRET");
  if (!secret) return json(500, { error: "webhook_secret_missing" });
  const body = await request.text();
  if (!await verifySignature(secret, body, request.headers.get("perafly-signature"))) return json(401, { error: "invalid_signature" });
  const event = parseHookEvent(body);
  if (!event) return json(400, { error: "invalid_event" });
  const tags = [collectionTag(event.collection)];
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
  const paths = await options.paths?.(event) || [];
  for (const path of paths) revalidatePath(path);
  await options.onEvent?.(event);
  return json(200, { revalidated: true, tags, paths });
};
var sitePath = (input) => {
  if (typeof input !== "string" || !input.startsWith("/") || input.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(input)) return "/";
  try {
    const url = new URL(input, "http://site.invalid");
    return url.origin === "http://site.invalid" ? url.pathname + url.search + url.hash : "/";
  } catch {
    return "/";
  }
};
var isSecure = (request) => {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  return (forwarded || new URL(request.url).protocol.replace(":", "")) === "https";
};
var cookieScope = (request) => isSecure(request) ? { httpOnly: true, path: "/", secure: true, sameSite: "none", partitioned: true } : { httpOnly: true, path: "/", secure: false, sameSite: "lax" };
var plain = (status, message) => new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
var redirect = (to) => new Response(null, { status: 307, headers: { Location: to, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
var previewHandler = (options = {}) => async (request) => {
  const url = new URL(request.url);
  const token = url.searchParams.get("token") || "";
  if (!SITE_TOKEN.test(token)) return plain(401, "This preview link is not valid.");
  const project = options.project || env("PERAFLY_PROJECT_ID");
  if (!project) return plain(500, "PERAFLY_PROJECT_ID is not set.");
  const baseUrl = options.baseUrl || env("PERAFLY_API_URL");
  let session;
  try {
    session = await createClient({ project, token, ...baseUrl ? { baseUrl } : {} }).auth.me();
  } catch (error) {
    const refused = error instanceof PeraflyError && (error.status === 401 || error.status === 403);
    return refused ? plain(401, "This preview link has expired. Open the preview again from Studio.") : plain(502, "The preview could not be verified. Try again.");
  }
  if (session.kind !== "preview") return plain(403, "This is not a preview link.");
  const scope = cookieScope(request);
  (await draftMode()).enable();
  const jar = await cookies();
  jar.set({ name: PREVIEW_COOKIE, value: token, expires: new Date(session.expiresAt), ...scope });
  const bypass = jar.get(BYPASS_COOKIE)?.value;
  if (bypass) jar.set({ name: BYPASS_COOKIE, value: bypass, ...scope });
  return redirect(sitePath(url.searchParams.get("to")));
};
var exitPreviewHandler = (options = {}) => async (request) => {
  const scope = cookieScope(request);
  const jar = await cookies();
  const token = jar.get(PREVIEW_COOKIE)?.value;
  const project = options.project || env("PERAFLY_PROJECT_ID");
  if (project && token && SITE_TOKEN.test(token)) {
    const baseUrl = options.baseUrl || env("PERAFLY_API_URL");
    await createClient({ project, token, ...baseUrl ? { baseUrl } : {} }).auth.logout().catch(() => void 0);
  }
  (await draftMode()).disable();
  const gone = /* @__PURE__ */ new Date(0);
  jar.set({ name: PREVIEW_COOKIE, value: "", expires: gone, ...scope });
  jar.set({ name: BYPASS_COOKIE, value: "", expires: gone, ...scope });
  return redirect(sitePath(new URL(request.url).searchParams.get("to")));
};
export {
  CONTENT_TAG,
  PREVIEW_COOKIE,
  collectionTag,
  exitPreviewHandler,
  previewHandler,
  revalidateHandler,
  serverClient,
  sitePath
};
