// src/errors.ts
var PeraflyError = class extends Error {
  name = "PeraflyError";
  status;
  code;
  field;
  detail;
  requestId;
  /** Seconds to wait before trying again (429) */
  retryAfter;
  problem;
  constructor(problem, retryAfter, cause) {
    super(problem.detail ? `${problem.title || problem.code}: ${problem.detail}` : problem.title || problem.code, cause === void 0 ? void 0 : { cause });
    this.status = problem.status;
    this.code = problem.code;
    this.field = typeof problem.field === "string" ? problem.field : void 0;
    this.detail = typeof problem.detail === "string" ? problem.detail : void 0;
    this.requestId = typeof problem.requestId === "string" ? problem.requestId : void 0;
    this.retryAfter = retryAfter;
    this.problem = problem;
  }
};
var isPeraflyError = (error, ...codes) => error instanceof PeraflyError && (codes.length === 0 || codes.includes(error.code));

// src/client.ts
var DEFAULT_API_URL = "https://api.perafly.com";
var SINGLE = "single";
var segment = (value, what) => {
  if (typeof value !== "string" || value === "") throw new TypeError(`@perafly/site: ${what} is required`);
  return encodeURIComponent(value);
};
var filterEntries = (filter) => {
  const out = [];
  for (const [field, condition] of Object.entries(filter || {})) {
    if (condition === void 0 || condition === null) continue;
    if (typeof condition !== "object") {
      out.push([`filter[${field}]`, String(condition)]);
      continue;
    }
    for (const [operator, value] of Object.entries(condition)) {
      if (value === void 0 || value === null) continue;
      out.push([`filter[${field}][${operator}]`, Array.isArray(value) ? value.map(String).join(",") : String(value)]);
    }
  }
  return out;
};
var toQuery = (entries) => {
  const parts = entries.filter(([, value]) => value !== void 0 && value !== "").map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return parts.length ? `?${parts.join("&")}` : "";
};
var listEntries = (query) => [
  ...filterEntries(query.filter),
  ["sort", Array.isArray(query.sort) ? query.sort.join(",") : query.sort],
  ["limit", query.limit],
  ["cursor", query.cursor]
];
var mergeInit = (shared, own) => {
  const out = { ...shared, ...own };
  if (own?.cache === "no-store") delete out.next;
  else if (shared?.next || own?.next) {
    const tags = [.../* @__PURE__ */ new Set([...shared?.next?.tags || [], ...own?.next?.tags || []])];
    out.next = { ...shared?.next, ...own?.next, ...tags.length ? { tags } : {} };
  }
  return out;
};
var toBlob = (body, contentType) => {
  if (typeof Blob !== "undefined" && body instanceof Blob) return contentType && body.type !== contentType ? body.slice(0, body.size, contentType) : body;
  const part = ArrayBuffer.isView(body) ? new Uint8Array(body.buffer, body.byteOffset, body.byteLength).slice() : body;
  return new Blob([part], contentType ? { type: contentType } : void 0);
};
var createClient = (options) => {
  const project = segment(options.project, "project");
  const base = (options.baseUrl || DEFAULT_API_URL).replace(/\/+$/, "");
  const key = options.key || void 0;
  const draftDefault = options.draft === true;
  if (key?.startsWith("pfk_") && typeof window !== "undefined" && typeof document !== "undefined") {
    throw new Error("@perafly/site: the secret key (pfk_\u2026) must stay on the server. Use the publishable key (pfp_\u2026) or a site session in the browser.");
  }
  const doFetch = (input, init) => (options.fetch || globalThis.fetch)(input, init);
  const credential = async () => {
    const token = typeof options.token === "function" ? await options.token() : options.token;
    return token || key;
  };
  const fail = async (response) => {
    let problem = { status: response.status, code: "http_error", title: response.statusText || `HTTP ${response.status}` };
    try {
      const body = await response.json();
      if (body && typeof body === "object" && typeof body.code === "string") problem = { ...body, status: response.status };
    } catch {
    }
    const seconds = Number(response.headers.get("retry-after"));
    throw new PeraflyError(problem, Number.isFinite(seconds) && seconds > 0 ? seconds : void 0);
  };
  const send = async (url, init) => {
    try {
      return await doFetch(url, init);
    } catch (cause) {
      throw new PeraflyError({ status: 0, code: "network_error", title: "Network error", detail: cause instanceof Error ? cause.message : String(cause) }, void 0, cause);
    }
  };
  const call = async (method, path, o = {}) => {
    const draft = o.draft === true;
    const context = { method, path, draft, ...o.collection ? { collection: o.collection } : {} };
    const shared = typeof options.init === "function" ? options.init(context) : options.init;
    const headers = new Headers(shared?.headers);
    new Headers(o.init?.headers).forEach((value, name) => headers.set(name, value));
    headers.set("Accept", "application/json");
    if (o.body !== void 0) headers.set("Content-Type", "application/json");
    const bearer = o.auth === false ? void 0 : await credential();
    if (bearer) headers.set("Authorization", `Bearer ${bearer}`);
    else headers.delete("Authorization");
    const query = toQuery(Object.entries({ ...o.query, ...draft ? { draft: true } : {} }));
    const response = await send(`${base}/v1/projects/${project}${path}${query}`, {
      ...mergeInit(shared, o.init),
      method,
      headers,
      ...o.body === void 0 ? {} : { body: JSON.stringify(o.body) }
    });
    if (!response.ok) return fail(response);
    if (response.status === 204 || response.status === 202) return void 0;
    const text = await response.text();
    if (!text) return void 0;
    try {
      return JSON.parse(text);
    } catch (cause) {
      throw new PeraflyError({ status: response.status, code: "invalid_response", title: "The answer is not JSON" }, void 0, cause);
    }
  };
  const draftOf = (o) => o?.draft ?? draftDefault;
  const missing = (error) => {
    if (error instanceof PeraflyError && error.code === "record_not_found") return null;
    throw error;
  };
  const record = (name) => {
    const root = `/data/${segment(name, "collection")}`;
    const at = (ref, tail = "") => `${root}/${segment(ref, "record")}${tail}`;
    return {
      root,
      get: (ref, o) => call("GET", at(ref), { collection: name, draft: draftOf(o), init: o?.init }).catch(missing),
      update: (ref, data, o) => call("PATCH", at(ref), { collection: name, body: data, query: { publish: o?.publish || void 0 }, init: o?.init }),
      delete: (ref) => call("DELETE", at(ref), { collection: name }),
      publish: (ref) => call("POST", at(ref, "/publish"), { collection: name }),
      unpublish: (ref) => call("POST", at(ref, "/unpublish"), { collection: name }),
      revisions: async (ref) => (await call("GET", at(ref, "/revisions"), { collection: name, init: { cache: "no-store" } })).data,
      revision: (ref, revision) => call("GET", at(ref, `/revisions/${segment(revision, "revision")}`), { collection: name, init: { cache: "no-store" } }),
      restore: (ref, revision) => call("POST", at(ref, `/revisions/${segment(revision, "revision")}/restore`), { collection: name })
    };
  };
  const collection = (name) => {
    const r = record(name);
    const list = (query = {}, o) => call("GET", r.root, { collection: name, draft: draftOf(o), query: Object.fromEntries(listEntries(query)), init: o?.init });
    return {
      list,
      all: async ({ max = 1e3, ...query } = {}, o) => {
        const out = [];
        let cursor;
        do {
          const page = await list({ ...query, limit: Math.min(query.limit ?? 100, max - out.length), cursor }, o);
          out.push(...page.data);
          cursor = page.nextCursor || void 0;
        } while (cursor && out.length < max);
        return out;
      },
      first: async (query = {}, o) => (await list({ ...query, limit: 1 }, o)).data[0] ?? null,
      get: r.get,
      create: (data, o) => call("POST", r.root, { collection: name, body: data, query: { publish: o?.publish || void 0 }, init: o?.init }),
      update: r.update,
      delete: r.delete,
      publish: r.publish,
      unpublish: r.unpublish,
      revisions: r.revisions,
      revision: r.revision,
      restore: r.restore
    };
  };
  const single = (name) => {
    const r = record(name);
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
  const fresh = { cache: "no-store" };
  return {
    project: options.project,
    draft: draftDefault,
    collection,
    single,
    collections: {
      list: async () => (await call("GET", "/collections")).data,
      get: (name) => call("GET", `/collections/${segment(name, "collection")}`, { collection: name })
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
      list: async () => (await call("GET", "/users", { init: fresh })).data,
      get: (id) => call("GET", `/users/${segment(id, "user")}`, { init: fresh }),
      create: (input) => call("POST", "/users", { body: input, init: fresh }),
      update: (id, changes) => call("PATCH", `/users/${segment(id, "user")}`, { body: changes, init: fresh }),
      delete: (id) => call("DELETE", `/users/${segment(id, "user")}`, { init: fresh }),
      passwordLink: (id) => call("POST", `/users/${segment(id, "user")}/password-link`, { init: fresh })
    },
    roles: {
      list: async () => (await call("GET", "/roles", { init: fresh })).data,
      create: (input) => call("POST", "/roles", { body: input, init: fresh }),
      update: (role, changes) => call("PATCH", `/roles/${segment(role, "role")}`, { body: changes, init: fresh }),
      delete: (role) => call("DELETE", `/roles/${segment(role, "role")}`, { init: fresh })
    },
    media: {
      list: (query = {}) => call("GET", "/storage", { query, init: fresh }),
      upload: async (path, body, o = {}) => {
        const blob = toBlob(body, o.contentType);
        const contentType = o.contentType || blob.type || void 0;
        const ticket = await call("POST", "/storage/uploads", {
          body: { path, size: blob.size, ...contentType ? { contentType } : {} },
          init: fresh
        });
        const response = await send(ticket.uploadUrl, { method: ticket.method, body: blob, ...contentType ? { headers: { "Content-Type": contentType } } : {} });
        if (!response.ok) return fail(response);
        return await response.json();
      },
      file: (path) => call("GET", "/storage/file", { query: { path }, init: fresh }),
      move: (input) => call("POST", "/storage/move", { body: input, init: fresh }),
      delete: (target) => call("DELETE", "/storage", { query: { ...target }, init: fresh })
    },
    withToken: (token) => createClient({ ...options, token }),
    request: (method, path, o = {}) => call(method, path.startsWith("/") ? path : `/${path}`, o)
  };
};

// src/signature.ts
var SIGNATURE_TOLERANCE_SECONDS = 300;
var hexToBytes = (hex) => {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
};
var verifySignature = async (secret, body, header, options = {}) => {
  if (!secret || typeof header !== "string" || typeof body !== "string") return false;
  const parts = /* @__PURE__ */ new Map();
  for (const part of header.split(",")) {
    const at = part.indexOf("=");
    if (at > 0) parts.set(part.slice(0, at).trim(), part.slice(at + 1).trim());
  }
  const t = Number(parts.get("t"));
  const v1 = parts.get("v1");
  const now = options.now ?? Math.floor(Date.now() / 1e3);
  if (!Number.isInteger(t) || Math.abs(now - t) > (options.tolerance ?? SIGNATURE_TOLERANCE_SECONDS)) return false;
  if (!v1 || !/^[a-f0-9]{64}$/.test(v1)) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", key, hexToBytes(v1), encoder.encode(`${t}.${body}`));
};
var parseHookEvent = (body) => {
  try {
    const event = JSON.parse(body);
    return event && typeof event === "object" && typeof event.type === "string" && typeof event.collection === "string" && typeof event.record?.id === "string" ? event : null;
  } catch {
    return null;
  }
};

export {
  PeraflyError,
  isPeraflyError,
  DEFAULT_API_URL,
  SINGLE,
  createClient,
  SIGNATURE_TOLERANCE_SECONDS,
  verifySignature,
  parseHookEvent
};
