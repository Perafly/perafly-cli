/**
 * Uzantı komutları (backend docs/API.md §25): projenin bağlayabileceği birinci taraf uzantılar.
 *
 *   perafly extensions ls                          ne var, ne bağlı
 *   perafly extensions get <uzantı>                ne yapar, ayar formu, bağlıysa durumu
 *   perafly extensions connect <uzantı>            bağlar ya da ayarlarını değiştirir (--set ad=değer, --data <dosya|->)
 *   perafly extensions disconnect <uzantı>         durdurur; sırrı ve bağlantıları silinir (onay ister)
 *   perafly extensions action <uzantı> <iş>        test teslimi ya da imza sırrını yenileme
 *   perafly extensions deliveries <uzantı>         son teslimler (--limit, --offset; `--json` API sayfasıdır)
 *
 * Bağlamak, ayırmak, iş çalıştırmak ve teslimleri görmek kişinin işidir (salt okunur anahtar, ajan profili ve asistan
 * bağlantısı 403 alır); yönetemeyen kimlikte uzantı `manageable: false` gelir ve `get` bunu yazar (§25.1, §25.6).
 *
 * GÜVENLİK: imza sırrı (`pfw_…`) yalnız oluşturulduğu yanıtta gelir. İnsan kipinde bir kez stderr'e uyarıyla yazılır;
 * `--json`'da (ve ajan kipinde) yalnız `--show-secret` ile, yine stderr'e. stdout'taki veri sırrı hiçbir zaman taşımaz.
 */
import { CliError } from "../errors.js";
import type { Context } from "../context.js";
import { requireConfirmation, table } from "../output/index.js";
import { enc, FULL_ACCESS_LOGIN, readJsonInput, safeText, teamProject, when } from "./shared.js";
import { moreText } from "./store.js";

const WHAT = "Extensions";
const base = (ref: string) => `/v1/projects/${enc(ref)}/extensions`;
const fail = (message: string) => new CliError("validation_error", message, { exitCode: 2 });

/** Uzantının adresi: küçük harf, rakam, tire */
const slugOf = (raw: string, what = "extension") => {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(raw)) throw fail(`Pass the ${what} name, e.g. webhooks (see: perafly extensions ls).`);
    return raw;
};

/** `{ tr, en }` metni: CLI çıktısı İngilizce */
const loc = (v: any, max = 80) => safeText(typeof v === "string" ? v : v?.en ?? v?.tr ?? "", max);

/** Sır stdout'a ve `--json` verisine girmez; stderr'e karartılmadan bir kez yazılır */
const showSecretOnce = (ctx: Context, secret: unknown, opts: { showSecret?: boolean }, slug: string): boolean => {
    if (typeof secret !== "string" || !secret) return false;
    if (ctx.output.json && !opts.showSecret) {
        ctx.output.warn(`A signing secret was created and is not shown with --json. To get a new one: perafly extensions action ${slug} rotate-secret --show-secret`);
        return false;
    }
    const err = (ctx.deps.stderr ?? process.stderr) as NodeJS.WritableStream;
    err.write(`\nSigning secret (shown once; it cannot be read again):\n\n  ${secret}\n\nStore it where your receiver checks signatures. Anyone with it can sign requests as this site.\n`);
    return true;
};

/** Sunucu hatası kendi kodu, durumu ve ek alanlarıyla; ileti ve sonraki adım komuta özgü */
const withHint = (error: CliError, message: string, recovery: string, retryable: boolean) => new CliError(error.code, message, {
    status: error.status, type: error.type, title: error.title, requestId: error.requestId, details: error.details, retryable, exitCode: error.exitCode, recovery
});

const MANAGE_ONLY = "Managing extensions is a person's job: it needs a full sign-in with projects.write. Read-only keys and agent profiles can only read them";

/**
 * Yönetme uçlarında 403 (§25.6): salt okunur anahtar ya da ajan profili. Askıdaki takım (`team_suspended`) olduğu gibi
 * geçer. `retry` koşulan komutun kendisidir; `null` ise ileti komutu yazmaz (bağlamanın ayarları iletiye girmez)
 */
const manageOnly = (error: unknown, retry: string | null): never => {
    if (error instanceof CliError && error.status === 403 && error.code !== "team_suspended") {
        const again = retry ? `then run it again: ${retry}` : "then run the same command again.";
        throw withHint(error, `${error.message.replace(/\.?$/, ".")} ${MANAGE_ONLY}. Sign in with full access, ${again}`, FULL_ACCESS_LOGIN, false);
    }
    throw error;
};

/** `Retry-After` saniyesinden okunur bekleme */
const waitText = (seconds: unknown): string | null => {
    if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) return null;
    if (seconds >= 5400) return `about ${Math.round(seconds / 3600)} hours`;
    if (seconds >= 90) return `about ${Math.ceil(seconds / 60)} minutes`;
    return `${Math.ceil(seconds)} seconds`;
};

const withoutSecret = (r: any) => {
    if (!r || typeof r !== "object") return r;
    const { secret: _secret, ...rest } = r;
    return rest;
};

export const ls = async (ctx: Context) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.get<any>(base(ref), { operationId: "listExtensions" })).data;
    const all: any[] = r?.data ?? [];
    ctx.output.success(all, () => (all.length
        ? table(all.map((e) => [e.slug, loc(e.name, 30), e.category ?? "—", `${e.connected ? (e.status === "error" ? "error" : "connected") : e.available === false ? "not in plan" : "—"}${e.manageable === false ? " (read only)" : ""}`, loc(e.tagline, 60)]), ["NAME", "TITLE", "CATEGORY", "STATE", ""])
        : "No extensions."));
};

export const get = async (ctx: Context, slug: string) => {
    slugOf(slug);
    const { ref, client } = await teamProject(ctx, WHAT);
    const e = (await client.get<any>(`${base(ref)}/${enc(slug)}`, { operationId: "getExtension" })).data;
    ctx.output.success(e, () => {
        const rows = [
            ["Extension", `${loc(e.name)} (${e.slug})`], ["What it does", loc(e.description, 200)],
            ["Pricing", e.pricing?.kind === "plan" ? `plan feature${e.pricing.feature ? ` ${safeText(e.pricing.feature, 40)}` : ""}${e.available === false ? " (not in this plan)" : ""}` : "free"],
            ["State", e.connected ? `${e.status ?? "connected"} since ${when(e.connectedAt)}` : "not connected"],
            ...(e.manageable === false ? [["Manage", "not with this sign-in: settings, errors and deliveries are hidden, and connecting, changing or disconnecting it needs a person's full sign-in with projects.write (read-only keys and agent profiles can only read)"]] : []),
            ...(e.lastError ? [["Last error", safeText(e.lastError, 200)]] : []),
            ...Object.entries(e.info ?? {}).map(([k, v]) => [k, safeText(v, 120)]),
            ...Object.entries(e.settings ?? {}).map(([k, v]) => [`setting ${k}`, safeText(v, 120)])
        ];
        if (e.manageable === false) return table(rows);
        const form = (e.settingsSchema ?? []).length
            ? `\n\nSettings (perafly extensions connect ${e.slug} --set <name>=<value>):\n${table((e.settingsSchema ?? []).map((f: any) => [f.name, f.type, f.required ? "required" : "", f.options?.length ? f.options.map((o: any) => o.value).join(", ") : loc(f.help, 60)]), ["NAME", "TYPE", "", "VALUES"])}`
            : "";
        const actions = (e.actions ?? []).length ? `\n\nActions: ${(e.actions ?? []).map((a: any) => a.name).join(", ")} (perafly extensions action ${e.slug} <action>)` : "";
        const sends = e.hasDeliveries ? `\nDeliveries of the last 30 days: perafly extensions deliveries ${e.slug}` : "";
        return table(rows) + form + actions + sends;
    });
};

/** `--set ad=değer`: değer ayar formundaki türe göre çevrilir (checkbox → mantıksal, multiselect → virgüllü liste) */
export const parseSettings = (exprs: readonly string[], schema: any[]): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const e of exprs) {
        const i = e.indexOf("=");
        if (i <= 0) throw fail(`--set takes <name>=<value> (got "${e}").`);
        const name = e.slice(0, i).trim();
        const raw = e.slice(i + 1);
        const field = schema.find((f) => f?.name === name);
        if (!field) throw fail(`Unknown setting "${name}". Settings: ${schema.map((f) => f.name).join(", ") || "none"}.`);
        if (field.type === "checkbox") {
            if (!["true", "false", "on", "off"].includes(raw)) throw fail(`${name} takes true or false.`);
            out[name] = raw === "true" || raw === "on";
        } else if (field.type === "multiselect") {
            out[name] = raw.split(",").map((s) => s.trim()).filter(Boolean);
        } else {
            out[name] = raw;
        }
    }
    return out;
};

export const connect = async (ctx: Context, slug: string, opts: { data?: string; set?: string[]; showSecret?: boolean }) => {
    slugOf(slug);
    const { ref, client } = await teamProject(ctx, WHAT);
    let settings: Record<string, unknown> | undefined;
    if (opts.data !== undefined) {
        const v = await readJsonInput(ctx, opts.data, "the settings");
        if (!v || typeof v !== "object" || Array.isArray(v)) throw fail("The settings are a JSON object { \"name\": value }.");
        settings = (v as any).settings && typeof (v as any).settings === "object" ? (v as any).settings : (v as Record<string, unknown>);
    }
    if (opts.set?.length) {
        // Tür ve bugünkü değerler için uzantı okunur: verilmeyen ayarlar olduğu gibi kalır
        const now = (await client.get<any>(`${base(ref)}/${enc(slug)}`, { operationId: "getExtension" })).data;
        settings = { ...(now?.settings ?? {}), ...(settings ?? {}), ...parseSettings(opts.set, now?.settingsSchema ?? []) };
    }
    const r = await client.put<any>(`${base(ref)}/${enc(slug)}`, { operationId: "connectExtension", body: settings === undefined ? {} : { settings } })
        // Ayarlar alıcının adresini ya da bir kimlik bilgisini taşıyabilir: komut iletide yinelenmez
        .then((x) => x.data, (error) => manageOnly(error, null));
    const shown = showSecretOnce(ctx, r?.secret, opts, slug);
    const data = withoutSecret(r);
    ctx.output.success(typeof r?.secret === "string" ? { ...data, secretShown: shown } : data, () => `Connected ${loc(r?.name)} (${slug}).${Object.entries(r?.info ?? {}).map(([k, v]) => `\n  ${k}: ${safeText(v, 120)}`).join("")}`);
};

export const disconnect = async (ctx: Context, slug: string, opts: { yes?: boolean }) => {
    slugOf(slug);
    const { ref, client } = await teamProject(ctx, WHAT);
    const retry = `perafly extensions disconnect ${slug} --project ${ref} --yes`;
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, `Disconnect ${slug}? It stops at once and its secret and connections are removed`, retry);
    await client.delete(`${base(ref)}/${enc(slug)}`, { operationId: "disconnectExtension" }).catch((error) => manageOnly(error, retry));
    ctx.output.success({ slug, disconnected: true }, () => `Disconnected ${slug}.`);
};

export const action = async (ctx: Context, slug: string, name: string, opts: { showSecret?: boolean; yes?: boolean }) => {
    slugOf(slug);
    slugOf(name, "action");
    const { ref, client } = await teamProject(ctx, WHAT);
    // `--show-secret` önerilen komutta kalır: `--json`'da onsuz yenilenen sır hiç gösterilmez ve bir daha okunamaz
    const retry = `perafly extensions action ${slug} ${name}${opts.showSecret ? " --show-secret" : ""} --project ${ref}${name === "rotate-secret" ? " --yes" : ""}`;
    if (name === "rotate-secret") {
        await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, `Replace the signing secret of ${slug}? Receivers that check the old one start rejecting deliveries`, retry);
    }
    const r = (await client.post<any>(`${base(ref)}/${enc(slug)}/actions/${enc(name)}`, { operationId: "runExtensionAction" }).catch((error) => {
        // 409 extension_not_connected: önce bağlanır (bilinmeyen uzantı ya da iş 404 not_found olarak geçer)
        if (error instanceof CliError && error.code === "extension_not_connected" && !error.recovery) {
            throw withHint(error, error.message, `perafly extensions connect ${slug} --project ${ref}`, false);
        }
        // 429: `test` uzantı başına 10 dakikada 10 kez; deneme raporu ayrıca günde (UTC) 5 kez ve yeniden bağlamak sıfırlamaz (§25.3)
        if (error instanceof CliError && error.code === "rate_limited") {
            const wait = waitText(error.details.retryAfterSeconds);
            const limits = name === "test" ? " The test action runs at most 10 times in 10 minutes per extension; order-report also sends at most 5 test reports a day (UTC), and reconnecting does not reset that." : "";
            throw withHint(error, `Too many runs of ${slug} ${name}.${limits}${wait ? ` Try again in ${wait}.` : " Try again later."}`, retry, true);
        }
        return manageOnly(error, retry);
    })).data;
    const shown = showSecretOnce(ctx, r?.secret, opts, slug);
    const data = withoutSecret(r);
    ctx.output.success(typeof r?.secret === "string" ? { ...data, secretShown: shown } : data, () => `${r?.ok === false ? "Failed" : "Done"}: ${slug} ${name}${r?.message ? `. ${safeText(r.message, 200)}` : "."}`);
};

export const deliveries = async (ctx: Context, slug: string, opts: { limit?: string; offset?: string }) => {
    slugOf(slug);
    let limit: number | undefined;
    let offset: number | undefined;
    if (opts.limit !== undefined) {
        if (!/^\d{1,3}$/.test(opts.limit) || Number(opts.limit) < 1 || Number(opts.limit) > 100) throw fail("--limit takes 1–100.");
        limit = Number(opts.limit);
    }
    if (opts.offset !== undefined) {
        if (!/^\d{1,4}$/.test(opts.offset) || Number(opts.offset) > 5000) throw fail("--offset takes 0–5000.");
        offset = Number(opts.offset);
    }
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.get<any>(`${base(ref)}/${enc(slug)}/deliveries`, { operationId: "listExtensionDeliveries", query: { limit, offset } })
        .catch((error) => manageOnly(error, `perafly extensions deliveries ${slug}${limit !== undefined ? ` --limit ${limit}` : ""}${offset !== undefined ? ` --offset ${offset}` : ""} --project ${ref}`))).data;
    const all: any[] = Array.isArray(r?.data) ? r.data : [];
    // `--json`: API sayfası olduğu gibi, `{ data, total, limit, offset }`
    const page = Object.fromEntries((["total", "limit", "offset"] as const).filter((k) => r?.[k] !== undefined).map((k) => [k, r[k]]));
    ctx.output.success(all, () => (all.length
        ? table(all.map((d) => [d.id, when(d.createdAt), safeText(d.event, 30), d.status ?? "—", String(d.attempts ?? 0), d.responseStatus ? String(d.responseStatus) : "—", d.error ? safeText(d.error, 60) : ""]), ["ID", "CREATED", "EVENT", "STATUS", "TRIES", "HTTP", "ERROR"]) + moreText({ ...r, data: all }, "deliveries")
        : typeof r?.total === "number" && r.total > 0 ? `No deliveries on this page (${r.total} in all; deliveries are kept for 30 days).` : "No deliveries yet (deliveries are kept for 30 days)."), page);
};
