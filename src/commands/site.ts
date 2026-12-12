/**
 * Site kullanıcıları, roller ve Stüdyo (backend docs/API.md §23.5–§23.8). Site kullanıcısı Perafly hesabı değildir:
 * yalnız bir projenin içeriğini düzenler (Stüdyo'da ya da sitenin kendi admin panelinde). Komutlar takım anahtarıyla
 * çalışır; proje `--project` ya da bağlı klasörden.
 *
 *   perafly users ls | get <kullanıcı> | invite <e-posta> --role <rol> | update <kullanıcı> … | rm <kullanıcı>
 *   perafly users password-link <kullanıcı>                yeni parola belirleme bağlantısı (e-postayla gider)
 *   perafly roles ls | show <rol> | create <ad> … | update <rol> … | rm <rol>
 *   perafly studio [--local [adres]]                       Stüdyo'nun adresi (etkileşimli kipte tarayıcıda açar)
 *   perafly studio --preview-path <yol|none> --set-password-path <yol|none>
 *
 * `<kullanıcı>` `usr_…` kimliği ya da e-postadır; `<rol>` rolün adı ya da `rol_…` kimliği.
 *
 * GÜVENLİK: parola belirleme bağlantısı (`…?token=pfi_…`) tek kullanımlık bir kimlik bilgisidir. Sunucu onu e-postayla
 * gönderir; CLI varsayılan olarak **göstermez**. `--show-link` yalnız insan çıktısında bir kez yazar; `--json` (ve ajan
 * kipi) ile istek atılmadan reddedilir (`data keys --create-secret` gibi). Bağlantı `--json` verisine hiç konmaz,
 * loglarda karartılır (src/auth/redact.ts).
 *
 * İzinler tam nesne olarak gider: sunucu, `grants`'ın verilmeyen bölümünü en dar değere çeker. `roles update` bayrakla
 * çağrılınca rolün bugünkü izinleri okunur, bayraklar üstüne uygulanır ve bütünü yazılır.
 */
import { CliError } from "../errors.js";
import type { Context } from "../context.js";
import { openUrl } from "../open.js";
import { requireConfirmation, table } from "../output/index.js";
import { enc, readJsonInput, safeText, teamProject, when } from "./shared.js";

const WHAT = "Site users and roles";
const base = (ref: string) => `/v1/projects/${enc(ref)}`;

type Client = Awaited<ReturnType<typeof teamProject>>["client"];

/* ─── Kullanıcılar ─── */

const USER_ID_RE = /^usr_[0-9A-Za-z]{1,64}$/;
const USER_STATUS: Record<string, string> = { invited: "Invited", active: "Active", disabled: "Disabled" };

const listUsers = async (client: Client, ref: string): Promise<any[]> => (await client.get<any>(`${base(ref)}/users`, { operationId: "listSiteUsers" })).data.data ?? [];

/** `usr_…` olduğu gibi; e-posta listede aranır (uçlar yalnız kimlik alır) */
const resolveUser = async (client: Client, ref: string, who: string): Promise<string> => {
    if (USER_ID_RE.test(who)) return who;
    if (!who.includes("@")) throw new CliError("validation_error", `Pass a user id (usr_…) or an email address (got "${safeText(who, 80)}").`, { exitCode: 2 });
    const hit = (await listUsers(client, ref)).find((u) => String(u.email).toLowerCase() === who.toLowerCase());
    if (!hit) throw new CliError("user_not_found", `No site user with the email ${safeText(who, 120)} in this project.`, { exitCode: 20, status: 404, recovery: "perafly users ls" });
    return hit.id;
};

const userText = (u: any) => table([
    ["User", `${safeText(u.email, 120)} (${u.id})`],
    ["Name", safeText(u.name, 120)],
    ["Role", u.role ? `${safeText(u.role.label, 80)} (${safeText(u.role.name)})` : "—"],
    ["Status", USER_STATUS[u.status] ?? safeText(u.status)],
    ["Last sign-in", when(u.lastLoginAt)],
    ["Created", when(u.createdAt)]
]);

export const usersLs = async (ctx: Context) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const rows = await listUsers(client, ref);
    ctx.output.success(rows, () => (rows.length
        ? table(rows.map((u) => [safeText(u.email, 48), safeText(u.name, 32), safeText(u.role?.name), USER_STATUS[u.status] ?? safeText(u.status), when(u.lastLoginAt), u.id]), ["EMAIL", "NAME", "ROLE", "STATUS", "LAST SIGN-IN", "ID"])
        : "No site users. Invite one: perafly users invite <email> --role editor"), { pagination: { nextCursor: null } });
};

export const usersGet = async (ctx: Context, who: string) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const id = await resolveUser(client, ref, who);
    const u = (await client.get<any>(`${base(ref)}/users/${enc(id)}`, { operationId: "getSiteUser" })).data;
    ctx.output.success(u, () => userText(u));
};

/** `--show-link` bir kimlik bilgisi yazdırır: yalnız insan çıktısında; istek atılmadan denetlenir */
const assertLinkAllowed = (ctx: Context, showLink: boolean | undefined) => {
    if (showLink && ctx.output.json) {
        throw new CliError("validation_error", "The set-password link is a one-time credential and is never written to --json output. Run without --json in a terminal, or let the email deliver it.", { exitCode: 2 });
    }
};

/** Bağlantı yalnız burada, insan çıktısında bir kez yazılır (`raw` karartmaz; `--json`'da hiç yazmaz) */
const showLink = (ctx: Context, url: unknown) => {
    if (typeof url !== "string" || !url) return;
    ctx.output.raw(`\n  ${url}\n\nShare it privately: anyone with this link can set the password. It works once.`);
};

export const usersInvite = async (ctx: Context, email: string, opts: { role?: string; name?: string; locale?: string; showLink?: boolean }) => {
    assertLinkAllowed(ctx, opts.showLink);
    if (!opts.role) throw new CliError("validation_error", "Pass the role with --role <role>. See the roles: perafly roles ls", { exitCode: 2 });
    if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new CliError("validation_error", `Not an email address: ${safeText(email, 120)}`, { exitCode: 2 });
    const { ref, client } = await teamProject(ctx, WHAT);
    const body: Record<string, unknown> = { email, role: opts.role };
    if (opts.name) body.name = opts.name;
    if (opts.locale) body.locale = opts.locale;
    const out = (await client.post<any>(`${base(ref)}/users`, { operationId: "createSiteUser", body })).data;
    // Bağlantı veriye konmaz: `--json` çıktısına ve loglara hiçbir yoldan girmez
    ctx.output.success({ user: out.user, expiresAt: out.expiresAt ?? null }, () =>
        `Invited ${safeText(out.user?.email, 120)} as ${safeText(out.user?.role?.name)}. They get an email with a link to set a password${out.expiresAt ? ` (valid until ${when(out.expiresAt)} UTC)` : ""}.`);
    if (opts.showLink) showLink(ctx, out.setPasswordUrl);
};

export const usersUpdate = async (ctx: Context, who: string, opts: { role?: string; name?: string; disable?: boolean; enable?: boolean }) => {
    if (opts.disable && opts.enable) throw new CliError("validation_error", "Pass only one of --disable and --enable.", { exitCode: 2 });
    const body: Record<string, unknown> = {};
    if (opts.role) body.role = opts.role;
    if (opts.name) body.name = opts.name;
    if (opts.disable) body.disabled = true;
    if (opts.enable) body.disabled = false;
    if (!Object.keys(body).length) throw new CliError("validation_error", "Nothing to change. Pass --role, --name, --disable or --enable.", { exitCode: 2 });
    const { ref, client } = await teamProject(ctx, WHAT);
    const id = await resolveUser(client, ref, who);
    const u = (await client.patch<any>(`${base(ref)}/users/${enc(id)}`, { operationId: "updateSiteUser", body })).data;
    ctx.output.success(u, () => `Updated ${safeText(u.email, 120)}.${opts.disable ? " They are signed out and cannot sign in." : opts.role ? " They are signed out; the new role applies at the next sign-in." : ""}\n\n${userText(u)}`);
};

export const usersRm = async (ctx: Context, who: string, opts: { yes?: boolean }) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const id = await resolveUser(client, ref, who);
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, `Delete the site user ${who}? They lose access to this project's content`, `perafly users rm ${id} --project ${ref} --yes`);
    await client.delete(`${base(ref)}/users/${enc(id)}`, { operationId: "deleteSiteUser" });
    ctx.output.success({ user: id, deleted: true }, () => `Deleted the site user ${safeText(who, 120)}.`);
};

export const usersPasswordLink = async (ctx: Context, who: string, opts: { showLink?: boolean }) => {
    assertLinkAllowed(ctx, opts.showLink);
    const { ref, client } = await teamProject(ctx, WHAT);
    const id = await resolveUser(client, ref, who);
    const out = (await client.post<any>(`${base(ref)}/users/${enc(id)}/password-link`, { operationId: "createSitePasswordLink" })).data;
    ctx.output.success({ user: id, expiresAt: out.expiresAt ?? null }, () =>
        `Sent ${safeText(who, 120)} an email with a new link to set a password${out.expiresAt ? ` (valid until ${when(out.expiresAt)} UTC)` : ""}. Earlier links stopped working.`);
    if (opts.showLink) showLink(ctx, out.setPasswordUrl);
};

/* ─── Roller ─── */

const ACTIONS = ["read", "create", "update", "delete", "publish"] as const;
const MEDIA = ["none", "read", "write"] as const;
const ROLE_RE = /^[a-z][a-z0-9_-]{0,31}$/;
const WILDCARD = "*";

export interface Grants { content: Record<string, string[]>; media: string; users: boolean }

const listRoles = async (client: Client, ref: string): Promise<any[]> => (await client.get<any>(`${base(ref)}/roles`, { operationId: "listSiteRoles" })).data.data ?? [];

const findRole = async (client: Client, ref: string, role: string): Promise<any> => {
    const hit = (await listRoles(client, ref)).find((r) => r.name === role || r.id === role);
    if (!hit) throw new CliError("role_not_found", `No role named ${safeText(role, 64)} in this project.`, { exitCode: 20, status: 404, recovery: "perafly roles ls" });
    return hit;
};

const actionsText = (actions: unknown): string => {
    const list = Array.isArray(actions) ? ACTIONS.filter((a) => actions.includes(a)) : [];
    return list.length === ACTIONS.length ? "all" : list.length ? list.join(", ") : "none";
};

const contentSummary = (grants: any): string => {
    const content: Record<string, unknown> = grants?.content ?? {};
    const own = Object.keys(content).filter((k) => k !== WILDCARD);
    return `${actionsText(content[WILDCARD])}${own.length ? ` (+${own.length} collection${own.length === 1 ? "" : "s"})` : ""}`;
};

const roleText = (r: any) => {
    const content: Record<string, unknown> = r.grants?.content ?? {};
    const rows = [[WILDCARD, actionsText(content[WILDCARD])], ...Object.keys(content).filter((k) => k !== WILDCARD).sort().map((k) => [safeText(k, 64), actionsText(content[k])])];
    return [
        table([
            ["Role", `${safeText(r.label, 80)} (${r.name}, ${r.id})${r.system ? " · built-in, cannot be changed" : ""}`],
            ["Users", String(r.userCount ?? 0)],
            ["Media", safeText(r.grants?.media ?? "none")],
            ["Manages users", r.grants?.users ? "yes" : "no"]
        ]),
        "",
        table(rows, ["COLLECTION", "CONTENT"]),
        "",
        "* is every collection without its own row; a collection's own row replaces it."
    ].join("\n");
};

export const rolesLs = async (ctx: Context) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const rows = await listRoles(client, ref);
    ctx.output.success(rows, () => (rows.length
        ? table(rows.map((r) => [r.name, safeText(r.label, 32), String(r.userCount ?? 0), contentSummary(r.grants), safeText(r.grants?.media ?? "none"), r.grants?.users ? "yes" : "no"]), ["NAME", "LABEL", "USERS", "CONTENT", "MEDIA", "MANAGES USERS"])
        : "No roles yet. They are created the first time site users are used."), { pagination: { nextCursor: null } });
};

export const rolesShow = async (ctx: Context, role: string) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = await findRole(client, ref, role);
    ctx.output.success(r, () => roleText(r));
};

/**
 * `--content <koleksiyon>=<işler>`: koleksiyon adı ya da `*`; işler virgüllü (`read,update`), `all` (beşi), `none`
 * (boş satır: o koleksiyonu kapatır) ya da `inherit` (satırı kaldırır: `*` geçerli olur; `*` için kullanılamaz).
 */
export const parseContentFlags = (exprs: readonly string[]): Map<string, string[] | null> => {
    const out = new Map<string, string[] | null>();
    for (const expr of exprs) {
        const m = /^(\*|[a-z][a-z0-9_-]{0,63})=([a-z, ]*)$/.exec(expr);
        if (!m) throw new CliError("validation_error", `Bad --content "${safeText(expr, 80)}". Use <collection>=<actions>, e.g. posts=read,update or '*=all'.`, { exitCode: 2 });
        const [, key, raw] = m as unknown as [string, string, string];
        const value = raw.trim();
        if (value === "inherit") {
            if (key === WILDCARD) throw new CliError("validation_error", "--content '*=inherit' has no meaning: * is the default row. Use '*=none' to close everything.", { exitCode: 2 });
            out.set(key, null);
            continue;
        }
        const actions = value === "all" ? [...ACTIONS] : value === "none" || value === "" ? [] : value.split(",").map((a) => a.trim()).filter(Boolean);
        const bad = actions.find((a) => !(ACTIONS as readonly string[]).includes(a));
        if (bad) throw new CliError("validation_error", `Unknown content action "${bad}". Use ${ACTIONS.join(", ")}, all, none or inherit.`, { exitCode: 2 });
        out.set(key, ACTIONS.filter((a) => actions.includes(a)));
    }
    return out;
};

interface GrantFlags { grants?: string; content?: string[]; media?: string; manageUsers?: boolean }

const hasGrantFlags = (opts: GrantFlags) => !!opts.content?.length || opts.media !== undefined || opts.manageUsers !== undefined;

/** `--grants <dosya|->`: `{ content?, media?, users? }`; başka anahtar reddedilir (yazım hatası dar bir rol üretmesin) */
const grantsFromFile = async (ctx: Context, file: string): Promise<Partial<Grants>> => {
    const input = await readJsonInput(ctx, file, "the grants");
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new CliError("validation_error", "Grants are a JSON object { content?, media?, users? }.", { exitCode: 2 });
    const unknown = Object.keys(input as object).find((k) => k !== "content" && k !== "media" && k !== "users");
    if (unknown) throw new CliError("validation_error", `Unknown key in the grants: ${safeText(unknown, 64)}. Use content, media and users.`, { exitCode: 2, pointer: `/${unknown}` });
    return input as Partial<Grants>;
};

/** Bayrakları `start` izinlerinin üstüne uygular; sonuç her zaman tam nesnedir */
const applyGrantFlags = (start: Grants, opts: GrantFlags): Grants => {
    const content: Record<string, string[]> = { ...start.content };
    for (const [key, actions] of parseContentFlags(opts.content ?? [])) {
        if (actions === null) delete content[key];
        else content[key] = actions;
    }
    if (opts.media !== undefined && !(MEDIA as readonly string[]).includes(opts.media)) throw new CliError("validation_error", `--media is one of ${MEDIA.join(", ")}.`, { exitCode: 2 });
    return { content, media: opts.media ?? start.media, users: opts.manageUsers ?? start.users };
};

const fullGrants = (g: any): Grants => ({ content: { ...(g?.content ?? {}) }, media: typeof g?.media === "string" ? g.media : "none", users: g?.users === true });

const assertOneGrantSource = (opts: GrantFlags) => {
    if (opts.grants !== undefined && hasGrantFlags(opts)) throw new CliError("validation_error", "Pass either --grants <file> or the --content / --media / --manage-users flags, not both.", { exitCode: 2 });
};

export const rolesCreate = async (ctx: Context, name: string, opts: GrantFlags & { label?: string }) => {
    if (!ROLE_RE.test(name) || name.startsWith("rol_")) throw new CliError("validation_error", "Role names use a–z, 0–9, _ and -, start with a letter, are at most 32 characters and do not start with rol_.", { exitCode: 2 });
    assertOneGrantSource(opts);
    const grants = opts.grants !== undefined ? fullGrants(await grantsFromFile(ctx, opts.grants)) : applyGrantFlags({ content: {}, media: "none", users: false }, opts);
    const { ref, client } = await teamProject(ctx, WHAT);
    const body: Record<string, unknown> = { name, grants };
    if (opts.label) body.label = opts.label;
    const r = (await client.post<any>(`${base(ref)}/roles`, { operationId: "createSiteRole", body })).data;
    ctx.output.success(r, () => `Created the role ${r.name}.\n\n${roleText(r)}\n\nGive it to someone: perafly users invite <email> --role ${r.name}`);
};

export const rolesUpdate = async (ctx: Context, role: string, opts: GrantFlags & { label?: string }) => {
    assertOneGrantSource(opts);
    if (opts.label === undefined && opts.grants === undefined && !hasGrantFlags(opts)) throw new CliError("validation_error", "Nothing to change. Pass --label, --grants <file>, or --content / --media / --manage-users.", { exitCode: 2 });
    const fromFile = opts.grants !== undefined ? fullGrants(await grantsFromFile(ctx, opts.grants)) : null;
    const { ref, client } = await teamProject(ctx, WHAT);
    const body: Record<string, unknown> = {};
    if (opts.label !== undefined) body.label = opts.label;
    if (fromFile) body.grants = fromFile;
    // Bayraklar kısmi değişikliktir: bugünkü izinlerin üstüne uygulanır, sunucuya bütünü gider
    else if (hasGrantFlags(opts)) body.grants = applyGrantFlags(fullGrants((await findRole(client, ref, role)).grants), opts);
    const r = (await client.patch<any>(`${base(ref)}/roles/${enc(role)}`, { operationId: "updateSiteRole", body })).data;
    ctx.output.success(r, () => `Updated the role ${r.name}. People with this role get the change at once.\n\n${roleText(r)}`);
};

export const rolesRm = async (ctx: Context, role: string, opts: { yes?: boolean }) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, `Delete the role ${role}?`, `perafly roles rm ${role} --project ${ref} --yes`);
    await client.delete(`${base(ref)}/roles/${enc(role)}`, { operationId: "deleteSiteRole" });
    ctx.output.success({ role, deleted: true }, () => `Deleted the role ${safeText(role, 64)}.`);
};

/* ─── Stüdyo ─── */

/** `none` ayarı kaldırır; yol sitenin içindedir (`/` ile başlar). Son sözü sunucu söyler */
const sitePathOrNull = (value: string, flag: string): string | null => {
    if (value === "none") return null;
    if (!value.startsWith("/") || value.startsWith("//") || value.length > 512 || /[\s\\#]/.test(value)) {
        throw new CliError("validation_error", `${flag} is a path on the site that starts with / (or none to clear it); got "${safeText(value, 80)}".`, { exitCode: 2 });
    }
    return value;
};

/** Yerel geliştirme adresi: yalnız geri döngü ve yalnız http (Stüdyo başka kökeni çerçevede açmaz) */
export const localOrigin = (value: string | true): string => {
    const raw = value === true ? "http://localhost:3000" : /^\d{2,5}$/.test(value) ? `http://localhost:${value}` : value;
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        throw new CliError("validation_error", `--local takes a port or an address like http://localhost:3000 (got "${safeText(String(value), 80)}").`, { exitCode: 2 });
    }
    const loopback = url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]";
    if (url.protocol !== "http:" || !loopback || url.username || url.password) {
        throw new CliError("validation_error", "--local opens only a site on this computer: http://localhost, http://127.0.0.1 or http://[::1], with a port.", { exitCode: 2 });
    }
    return url.origin;
};

const settingsText = (s: any) => table([
    ["Draft preview", s.previewPath ? safeText(s.previewPath, 120) : "Not set. The site's preview route: perafly studio --preview-path /api/perafly/preview"],
    ["Set-password page", s.setPasswordPath ? safeText(s.setPasswordPath, 120) : "/admin/set-password (default: the site's admin panel). Another page: perafly studio --set-password-path <path>"]
]);

export const studio = async (ctx: Context, opts: { previewPath?: string; setPasswordPath?: string; local?: string | true }) => {
    const changes: Record<string, string | null> = {};
    if (opts.previewPath !== undefined) changes.previewPath = sitePathOrNull(opts.previewPath, "--preview-path");
    if (opts.setPasswordPath !== undefined) changes.setPasswordPath = sitePathOrNull(opts.setPasswordPath, "--set-password-path");
    const local = opts.local === undefined ? null : localOrigin(opts.local);
    const { ref, client } = await teamProject(ctx, "Studio");
    const path = `${base(ref)}/content-settings`;

    if (Object.keys(changes).length) {
        const s = (await client.patch<any>(path, { operationId: "updateContentSettings", body: changes })).data;
        return ctx.output.success(s, () => `Updated the content settings.\n\n${settingsText(s)}`);
    }

    const s = (await client.get<any>(path, { operationId: "getContentSettings" })).data;
    let url = String(s.studioUrl ?? "");
    if (local && url) {
        // Görsel düzenleme, çerçevede bu bilgisayardaki site; Stüdyo açmadan önce ekranda onay ister
        const u = new URL(url);
        u.pathname = `${u.pathname.replace(/\/+$/, "")}/visual`;
        u.searchParams.set("site", local);
        url = u.toString();
    }
    if (!url) throw new CliError("not_found", "This API does not report the Studio address. Update the Perafly API.", { exitCode: 20 });
    if (ctx.output.interactive) await (ctx.deps.openUrl ?? openUrl)(url);
    ctx.output.success({ url, previewPath: s.previewPath ?? null, setPasswordPath: s.setPasswordPath ?? null }, () => `${url}\n\n${settingsText(s)}`);
};
