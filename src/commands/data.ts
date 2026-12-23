/**
 * Headless veri katmanı (backend docs/API.md §20.1–§20.4). Proje `--project` ya da bağlı klasörden; yalnız takım
 * projesinde (hesapsız projede veri katmanı yoktur).
 *
 *   perafly data collections [ls]                          koleksiyonlar: alan ve kayıt sayısı, kurallar, kanca
 *   perafly data collections show <ad>                     şema, kurallar, kanca
 *   perafly data collections create|update <ad> --schema <dosya|->   `{ kind?, label?, drafts?, fields, rules?, hook? }`
 *   perafly data collections rm <ad>                       koleksiyonu ve bütün kayıtlarını siler (onay ister)
 *   perafly data apply <dosya|->  [--dry-run]              içerik şeması: dosyadaki koleksiyonları oluşturur ya da günceller
 *   perafly data ls <koleksiyon> [--filter …] [--sort] [--limit] [--cursor] [--draft]
 *   perafly data get|add|update|rm …                       kayıt işleri; kayıt JSON'u dosyadan ya da stdin'den
 *   perafly data publish|unpublish <koleksiyon> <kayıt>    taslağı yayınlar / yayından alır (`drafts: true` koleksiyon)
 *   perafly data revisions ls|get|restore …                yayın geçmişi; geri yükleme taslağa yazar
 *   perafly data export <koleksiyon> [--format csv|json] [--out <dosya>]
 *   perafly data keys [--create-secret|--rotate-publishable|--revoke-secret]
 *   perafly data hooks [--collection <ad>]                 son kanca teslimleri
 *
 * Yayınlanabilir anahtar (`pfp_`) sır değildir: `--json`'da görünür. Gizli anahtar (`pfk_`) yalnız üretilirken ve yalnız
 * insan çıktısında bir kez gösterilir: `--json` (ve ajan kipi) ile `--create-secret` istek atılmadan reddedilir
 * (`api-keys create` gibi); loglarda karartılır (src/auth/redact.ts). Kayıt değerleri
 * ziyaretçiden gelebilir: terminale denetim karakterlerinden arındırılarak yazılır.
 *
 * İçerik (backend docs/API.md §23.1–§23.4): `kind: single` koleksiyonun tek kaydının kimliği `single`'dır. Taslaklı
 * koleksiyonda yazım taslağa gider (`--publish` aynı istekte yayınlar), okuma yayındaki hâli verir (`--draft` taslağı).
 */
import { resolve } from "node:path";
import { CliError } from "../errors.js";
import type { Context } from "../context.js";
import { formatBytes, requireConfirmation, table } from "../output/index.js";
import { enc, pipeToStdout, readJsonInput, safeText, saveResponse, shellArg, teamProject, when } from "./shared.js";

const WHAT = "Collections and records";
const COLLECTION_RE = /^[a-z][a-z0-9_-]{0,63}$/;
const OPS = ["eq", "ne", "gt", "gte", "lt", "lte", "in"] as const;
const SYSTEM_FIELDS = new Set(["id", "createdAt", "updatedAt", "_status", "_publishedAt"]);
const STATUS: Record<string, string> = { draft: "Draft", published: "Published", changed: "Published, unpublished changes" };

const base = (ref: string) => `/v1/projects/${enc(ref)}`;

/* ─── Koleksiyonlar ─── */

const rulesText = (r: any) => ["read", "create", "update", "delete"].map((op) => `${op} ${r?.[op] ?? "secret"}`).join(" · ");
const hookText = (h: any) => (h?.path ? `POST ${h.path} on ${(h.events ?? []).join(", ") || "no events"}` : "None");
const fieldDetails = (f: any): string => {
    if (f.type === "select") return (f.options ?? []).join(", ");
    if (f.type === "relation") return f.collection ? `→ ${f.collection}` : "";
    if ((f.type === "text" || f.type === "richtext") && f.maxLength) return `max ${f.maxLength} chars`;
    if (f.type === "object") return `${(f.fields ?? []).length} field${(f.fields ?? []).length === 1 ? "" : "s"}`;
    if (f.type === "list") return [`of ${f.item?.type ?? "?"}`, f.maxItems ? `max ${f.maxItems} items` : ""].filter(Boolean).join(", ");
    if (f.type === "blocks") return [(f.blocks ?? []).map((b: any) => b.name).join(", "), f.maxItems ? `max ${f.maxItems} items` : ""].filter(Boolean).join("; ");
    if (f.type === "number") return [f.integer ? "integer" : "", f.min != null ? `min ${f.min}` : "", f.max != null ? `max ${f.max}` : ""].filter(Boolean).join(", ");
    return "";
};

export const collectionsLs = async (ctx: Context) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const rows: any[] = (await client.get<any>(`${base(ref)}/collections`, { operationId: "listCollections" })).data.data ?? [];
    ctx.output.success(rows, () => (rows.length
        ? table(rows.map((c) => [c.name, c.kind === "single" ? "single" : "list", String(c.fields?.length ?? 0), c.recordCount == null ? "—" : String(c.recordCount), c.drafts ? "yes" : "no", rulesText(c.rules), c.hook?.path ?? "—"]), ["NAME", "KIND", "FIELDS", "RECORDS", "DRAFTS", "RULES", "HOOK"])
        : "No collections. Create one: perafly data collections create <name> --schema schema.json\nOr several from one file: perafly data apply content.schema.json"), { pagination: { nextCursor: null } });
};

const collectionText = (c: any) => {
    const fields: any[] = c.fields ?? [];
    return [
        `${c.name} (${c.id})${c.recordCount == null ? "" : ` · ${c.recordCount} record${c.recordCount === 1 ? "" : "s"}`}`,
        ...(c.label ? [`Label: ${safeText(c.label, 80)}`] : []),
        `Kind:  ${c.kind === "single" ? "single (one record; its id is \"single\")" : "list"}`,
        `Drafts: ${c.drafts ? "on (writes go to a draft; publish to go live)" : "off (writes are live)"}`,
        `Rules: ${rulesText(c.rules)}`,
        `Hook:  ${hookText(c.hook)}`,
        "",
        fields.length ? table(fields.map((f) => [f.name, f.type, f.required ? "yes" : "no", f.indexed ? "yes" : "no", fieldDetails(f)]), ["FIELD", "TYPE", "REQUIRED", "INDEXED", "DETAILS"]) : "No fields."
    ].join("\n");
};

export const collectionsShow = async (ctx: Context, name: string) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const c = (await client.get<any>(`${base(ref)}/collections/${enc(name)}`, { operationId: "getCollection" })).data;
    ctx.output.success(c, () => collectionText(c));
};

const SCHEMA_KEYS = ["kind", "label", "drafts", "fields", "rules", "hook"] as const;

/** Şema dosyası: `{ kind?, label?, drafts?, fields, rules?, hook? }` ya da yalnız alan dizisi; başka anahtar gönderilmez */
const schemaBody = (input: unknown, requireFields: boolean, pointer = ""): Record<string, unknown> => {
    const obj = Array.isArray(input) ? { fields: input } : input;
    if (!obj || typeof obj !== "object") throw new CliError("validation_error", "The schema must be a JSON object { fields, kind?, label?, drafts?, rules?, hook? } or an array of fields.", { exitCode: 2, ...(pointer ? { pointer } : {}) });
    const o = obj as Record<string, unknown>;
    const body: Record<string, unknown> = {};
    for (const k of SCHEMA_KEYS) if (o[k] !== undefined) body[k] = o[k];
    if (requireFields && !Array.isArray(body.fields)) throw new CliError("validation_error", "The schema needs a fields array.", { exitCode: 2, pointer: `${pointer}/fields` });
    if (!Object.keys(body).length) throw new CliError("validation_error", `The schema has none of ${SCHEMA_KEYS.join(", ")}.`, { exitCode: 2, ...(pointer ? { pointer } : {}) });
    return body;
};

export const collectionsCreate = async (ctx: Context, name: string, opts: { schema: string }) => {
    if (!COLLECTION_RE.test(name)) throw new CliError("validation_error", "Collection names use a–z, 0–9, _ and -, start with a letter and are at most 64 characters.", { exitCode: 2 });
    const body = { name, ...schemaBody(await readJsonInput(ctx, opts.schema, "the schema"), true) };
    const { ref, client } = await teamProject(ctx, WHAT);
    const c = (await client.post<any>(`${base(ref)}/collections`, { operationId: "createCollection", body, idempotencyKey: true })).data;
    ctx.output.success(c, () => `Created collection ${c.name} (${c.fields?.length ?? 0} fields).\nRecords: perafly data ls ${c.name}\nKeys for your site: perafly data keys`);
};

export const collectionsUpdate = async (ctx: Context, name: string, opts: { schema: string }) => {
    const body = schemaBody(await readJsonInput(ctx, opts.schema, "the schema"), false);
    const { ref, client } = await teamProject(ctx, WHAT);
    const c = (await client.patch<any>(`${base(ref)}/collections/${enc(name)}`, { operationId: "updateCollection", body })).data;
    ctx.output.success(c, () => `Updated collection ${c.name}.\n\n${collectionText(c)}`);
};

export const collectionsRm = async (ctx: Context, name: string, opts: { yes?: boolean }) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, `Delete collection ${name} and all its records?`, `perafly data collections rm ${name} --project ${ref} --yes`);
    await client.delete(`${base(ref)}/collections/${enc(name)}`, { operationId: "deleteCollection" });
    ctx.output.success({ collection: name, deleted: true }, () => `Deleted collection ${name} and its records.`);
};

/* ─── İçerik şeması dosyası ─── */

/** Alanlardaki (iç içe olanlar dahil) ilişki hedefleri */
const relationTargets = (fields: unknown, out = new Set<string>()): Set<string> => {
    if (!Array.isArray(fields)) return out;
    for (const f of fields as any[]) {
        if (!f || typeof f !== "object") continue;
        if (f.type === "relation" && typeof f.collection === "string") out.add(f.collection);
        if (Array.isArray(f.fields)) relationTargets(f.fields, out);
        if (f.item && typeof f.item === "object") relationTargets([f.item], out);
        if (Array.isArray(f.blocks)) for (const b of f.blocks) relationTargets(b?.fields, out);
    }
    return out;
};

interface SchemaEntry { name: string; body: Record<string, unknown>; targets: Set<string> }

/** `{ "collections": [{ name, kind?, label?, drafts?, fields, rules?, hook? }] }` ya da aynı ögelerin dizisi */
export const parseContentSchema = (input: unknown): SchemaEntry[] => {
    const list = Array.isArray(input) ? input : (input as any)?.collections;
    if (!Array.isArray(list) || !list.length) throw new CliError("validation_error", "The content schema is { \"collections\": [{ \"name\": …, \"fields\": […] }] } with at least one collection.", { exitCode: 2, pointer: "/collections" });
    const seen = new Set<string>();
    return list.map((raw, i) => {
        const pointer = `/collections/${i}`;
        const name = (raw as any)?.name;
        if (typeof name !== "string" || !COLLECTION_RE.test(name)) throw new CliError("validation_error", "Collection names use a–z, 0–9, _ and -, start with a letter and are at most 64 characters.", { exitCode: 2, pointer: `${pointer}/name` });
        if (seen.has(name)) throw new CliError("validation_error", `The collection ${name} is in the file twice.`, { exitCode: 2, pointer: `${pointer}/name` });
        seen.add(name);
        const body = schemaBody(raw, true, pointer);
        const targets = relationTargets(body.fields);
        targets.delete(name);
        return { name, body, targets };
    });
};

/**
 * Plan değişiklik kancasını içermiyorsa (402 `plan_feature_unavailable`, `feature: "changeHooks"`) hata çıkış yolunu
 * söyler: dosyanın geri kalanı kancasız uygulanabilir (`--no-hooks`). Başka her hata olduğu gibi döner. `again`,
 * kişinin koştuğu komutun `--no-hooks` eklenmiş hâlidir.
 */
const withoutHooksHint = (error: unknown, again: string): unknown => {
    if (!(error instanceof CliError) || error.code !== "plan_feature_unavailable" || error.details.feature !== "changeHooks") return error;
    const upgradeTo = typeof error.details.upgradeTo === "string" && error.details.upgradeTo ? ` (the ${error.details.upgradeTo} plan includes them)` : "";
    return new CliError(error.code, `Change hooks are not included in your plan${upgradeTo}. Everything else in the file can be applied without them: run the command again with --no-hooks.`, {
        status: error.status, type: error.type, title: error.title, requestId: error.requestId, details: error.details, exitCode: error.exitCode,
        recovery: again
    });
};

/**
 * Aynı uygulamayı kancasız yineleyen komut: aynı dosya, aynı proje ve (verildiyse) aynı `--cwd`. Dosya yolu `--cwd`'ye
 * göre çözüldüğü ve proje bağı o klasörden okunduğu için ikisi de taşınır; yoksa öneri başka klasörde başka projeye
 * gidebilir. Dosya stdin'den geldiyse yerine `<file>` yazılır.
 */
const applyWithoutHooks = (ctx: Context, file: string | undefined, ref: string) => [
    "perafly data apply",
    file && file !== "-" ? shellArg(file) : "<file>",
    `--project ${shellArg(ref)}`,
    ...(ctx.flags.cwd ? [`--cwd ${shellArg(ctx.flags.cwd)}`] : []),
    "--no-hooks"
].join(" ");

/**
 * Dosyadaki koleksiyonları projeye uygular: olmayan oluşturulur, olan güncellenir; dosyada olmayan koleksiyona
 * dokunulmaz (silme `data collections rm` ile, açık onayla). İlişki hedefi şema yazılırken var olmalıdır: yeni
 * koleksiyonlar hedefleri önce gelecek sırada oluşturulur; birbirini gösterenler önce alansız açılır, sonra alanları
 * yazılır. İşlem yinelenebilir (aynı dosya ikinci kez hiçbir şeyi bozmaz).
 *
 * `--no-hooks` (`hooks: false`): dosyadaki `hook` anahtarları hiç gönderilmez. Yeni koleksiyon kancasız açılır, var
 * olan koleksiyonun kancasına dokunulmaz. Değişiklik kancası plana bağlıdır (ücretsiz planda yoktur); kancasız site
 * değişikliği önbellek süresi dolunca gösterir. Plan yükselince aynı dosya bayraksız uygulanır ve kancalar eklenir.
 */
export const apply = async (ctx: Context, file: string | undefined, opts: { dryRun?: boolean; hooks?: boolean }) => {
    const parsed = parseContentSchema(await readJsonInput(ctx, file, "the content schema"));
    const noHooks = opts.hooks === false;
    const hooksSkipped = noHooks ? parsed.filter((e) => e.body.hook !== undefined).map((e) => e.name) : [];
    const entries = noHooks ? parsed.map((e) => { const { hook: _hook, ...body } = e.body; return { ...e, body }; }) : parsed;
    const { ref, client } = await teamProject(ctx, WHAT);
    const current: any[] = (await client.get<any>(`${base(ref)}/collections`, { operationId: "listCollections" })).data.data ?? [];
    const existing = new Set(current.map((c) => c.name as string));
    const inFile = new Set(entries.map((e) => e.name));
    const toCreate = entries.filter((e) => !existing.has(e.name));
    const toUpdate = entries.filter((e) => existing.has(e.name));
    const untouched = current.map((c) => c.name as string).filter((n) => !inFile.has(n));
    for (const e of entries) for (const t of e.targets) {
        if (!existing.has(t) && !inFile.has(t)) throw new CliError("validation_error", `${e.name} has a relation to ${t}, which is neither in the file nor in the project.`, { exitCode: 2 });
    }

    // Hedefleri hazır olanlar önce; kalanlar (birbirini gösterenler) alansız açılıp sonra doldurulur
    const ready = new Set(existing);
    const ordered: SchemaEntry[] = [];
    let pending = [...toCreate];
    for (let progressed = true; pending.length && progressed; ) {
        progressed = false;
        for (const e of pending) {
            if ([...e.targets].every((t) => ready.has(t))) {
                ordered.push(e);
                ready.add(e.name);
                progressed = true;
            }
        }
        pending = pending.filter((e) => !ready.has(e.name));
    }
    const cyclic = pending;

    const result = { project: ref, created: [...ordered, ...cyclic].map((e) => e.name), updated: toUpdate.map((e) => e.name), untouched, hooksSkipped, dryRun: !!opts.dryRun };
    const summary = () => [
        ...result.created.map((n) => `${opts.dryRun ? "Would create" : "Created"} ${n}`),
        ...result.updated.map((n) => `${opts.dryRun ? "Would update" : "Updated"} ${n}`),
        ...(untouched.length ? [`Not in the file, left as they are: ${untouched.join(", ")}`] : []),
        ...(hooksSkipped.length ? [`${opts.dryRun ? "Would leave out" : "Left out"} the change hooks in the file (--no-hooks): ${hooksSkipped.join(", ")}. Hooks that are already set stay. Without a hook, a site that caches its reads shows a change when the cache runs out.`] : []),
        ...(opts.dryRun ? ["Nothing was changed (--dry-run)."] : [])
    ].join("\n");
    if (opts.dryRun) return ctx.output.success(result, summary);

    const done: string[] = [];
    try {
        for (const e of ordered) {
            await client.post<any>(`${base(ref)}/collections`, { operationId: "createCollection", body: { name: e.name, ...e.body }, idempotencyKey: true });
            done.push(`created ${e.name}`);
        }
        for (const e of cyclic) {
            const { fields: _fields, hook: _hook, ...shell } = e.body;
            await client.post<any>(`${base(ref)}/collections`, { operationId: "createCollection", body: { name: e.name, ...shell, fields: [] }, idempotencyKey: true });
            done.push(`created ${e.name} without its fields`);
        }
        for (const e of cyclic) {
            await client.patch<any>(`${base(ref)}/collections/${enc(e.name)}`, { operationId: "updateCollection", body: { fields: e.body.fields, ...(e.body.hook !== undefined ? { hook: e.body.hook } : {}) } });
            done.push(`wrote the fields of ${e.name}`);
        }
        for (const e of toUpdate) {
            await client.patch<any>(`${base(ref)}/collections/${enc(e.name)}`, { operationId: "updateCollection", body: e.body });
            done.push(`updated ${e.name}`);
        }
    } catch (error) {
        // Yarıda kalan uygulama geri alınmaz: yapılanlar kalır. İşlem yinelenebilir olduğu için kişi düzeltip yeniden koşar
        if (done.length) ctx.output.warn(`Stopped part way (${done.join("; ")}). Fix the error and run the same command again: it is safe to repeat.`);
        throw withoutHooksHint(error, applyWithoutHooks(ctx, file, ref));
    }
    ctx.output.success(result, summary);
};

/* ─── Kayıtlar ─── */

export type FilterQuery = Record<string, string | Record<string, string>>;

/**
 * `--filter alan=değer` → `filter[alan]=değer`; `--filter alan:op=değer` → `filter[alan][op]=değer` (backend
 * docs/API.md §20.2). Aynı alanda düz değer ve işleç birlikteyse düz değer `eq` olur.
 */
export const parseFilters = (exprs: readonly string[]): FilterQuery => {
    const fields = new Map<string, string | Record<string, string>>();
    for (const expr of exprs) {
        const m = /^([a-z][a-zA-Z0-9_]{0,63})(?::([a-z]+))?=([\s\S]*)$/.exec(expr);
        if (!m) throw new CliError("validation_error", `Bad --filter "${expr}". Use field=value or field:op=value (${OPS.join(", ")}).`, { exitCode: 2 });
        const [, field, op, value] = m as unknown as [string, string, string | undefined, string];
        if (op && !(OPS as readonly string[]).includes(op)) throw new CliError("validation_error", `Unknown filter operator "${op}". Use one of ${OPS.join(", ")}.`, { exitCode: 2 });
        const cur = fields.get(field);
        if (!op) {
            if (cur && typeof cur === "object") cur.eq = value;
            else fields.set(field, value);
            continue;
        }
        const ops: Record<string, string> = cur === undefined ? {} : typeof cur === "string" ? { eq: cur } : cur;
        ops[op] = value;
        fields.set(field, ops);
    }
    return Object.fromEntries(fields);
};

const recordsTable = (rows: any[]): string => {
    const cols: string[] = [];
    for (const r of rows) for (const k of Object.keys(r)) if (!SYSTEM_FIELDS.has(k) && !cols.includes(k)) cols.push(k);
    const shown = cols.slice(0, 4);
    // Yayın durumu yalnız taslaklı koleksiyonda döner
    const status = rows.some((r) => typeof r._status === "string");
    const out = table(
        rows.map((r) => [safeText(r.id), ...shown.map((c) => safeText(r[c], 32)), ...(status ? [STATUS[r._status] ?? safeText(r._status)] : []), when(r.createdAt)]),
        ["ID", ...shown.map((c) => safeText(c, 32).toUpperCase()), ...(status ? ["STATUS"] : []), "CREATED"]
    );
    return cols.length > shown.length ? `${out}\n\n${cols.length - shown.length} more field${cols.length - shown.length === 1 ? "" : "s"} not shown: use --json or perafly data get.` : out;
};

export const recordsLs = async (ctx: Context, collection: string, opts: { filter?: string[]; sort?: string; limit?: string; cursor?: string; draft?: boolean }) => {
    const filter = parseFilters(opts.filter ?? []);
    if (opts.limit !== undefined && !/^(100|[1-9][0-9]?)$/.test(opts.limit)) throw new CliError("validation_error", "--limit is 1 to 100.", { exitCode: 2 });
    const { ref, client } = await teamProject(ctx, WHAT);
    const res = (await client.get<any>(`${base(ref)}/data/${enc(collection)}`, { operationId: "listRecords", query: { filter, sort: opts.sort, limit: opts.limit, cursor: opts.cursor, draft: opts.draft ? "true" : undefined } })).data;
    const rows: any[] = res.data ?? [];
    ctx.output.success(rows, () => (rows.length ? recordsTable(rows) + (res.nextCursor ? `\n\nMore: --cursor ${res.nextCursor}` : "") : "No records."), { pagination: { nextCursor: res.nextCursor ?? null } });
};

const recordText = (r: any) => table(Object.entries(r).map(([k, v]) => [safeText(k, 64), safeText(v, 200)]));

export const recordsGet = async (ctx: Context, collection: string, id: string, opts: { draft?: boolean } = {}) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.get<any>(`${base(ref)}/data/${enc(collection)}/${enc(id)}`, { operationId: "getRecord", query: { draft: opts.draft ? "true" : undefined } })).data;
    ctx.output.success(r, () => recordText(r));
};

const recordBody = async (ctx: Context, file: string | undefined) => {
    const input = await readJsonInput(ctx, file, "the record");
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new CliError("validation_error", "A record is a JSON object of field values, e.g. {\"title\": \"Hello\"}.", { exitCode: 2 });
    return input as Record<string, unknown>;
};

/** Taslaklı koleksiyonda yazımın sonucu: taslak mı kaldı, yayında mı (`_status` yalnız orada döner) */
const writtenAs = (r: any, collection: string, id: string): string =>
    r?._status === "published" ? " It is live." : typeof r?._status === "string" ? ` It is a draft: perafly data publish ${collection} ${id}` : "";

export const recordsAdd = async (ctx: Context, collection: string, opts: { file?: string; publish?: boolean }) => {
    const body = await recordBody(ctx, opts.file);
    const { ref, client } = await teamProject(ctx, WHAT);
    // Idempotency-Key yok: uç tanımıyor; yeniden denenirse kayıt iki kez açılabilir (istemci yalnız GET'i yineler)
    const r = (await client.post<any>(`${base(ref)}/data/${enc(collection)}`, { operationId: "createRecord", body, query: { publish: opts.publish ? "true" : undefined } })).data;
    ctx.output.success(r, () => `Added ${r.id} to ${collection}.${writtenAs(r, collection, r.id)}`);
};

export const recordsUpdate = async (ctx: Context, collection: string, id: string, opts: { file?: string; publish?: boolean }) => {
    const body = await recordBody(ctx, opts.file);
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.patch<any>(`${base(ref)}/data/${enc(collection)}/${enc(id)}`, { operationId: "updateRecord", body, query: { publish: opts.publish ? "true" : undefined } })).data;
    // Tekil koleksiyonda `id` `single`'dır; komut önerisinde kişinin yazdığı başvuru kalır
    ctx.output.success(r, () => `Updated ${r.id ?? id} in ${collection}.${writtenAs(r, collection, id)}`);
};

/* ─── Yayın ve sürüm geçmişi (backend docs/API.md §23.2, §23.4) ─── */

export const recordsPublish = async (ctx: Context, collection: string, id: string) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.post<any>(`${base(ref)}/data/${enc(collection)}/${enc(id)}/publish`, { operationId: "publishRecord" })).data;
    ctx.output.success(r, () => `Published ${r.id ?? id} in ${collection}. It is live.`);
};

export const recordsUnpublish = async (ctx: Context, collection: string, id: string, opts: { yes?: boolean }) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, `Unpublish ${id} in ${collection}? It leaves the live site until it is published again`, `perafly data unpublish ${collection} ${id} --project ${ref} --yes`);
    const r = (await client.post<any>(`${base(ref)}/data/${enc(collection)}/${enc(id)}/unpublish`, { operationId: "unpublishRecord" })).data;
    ctx.output.success(r, () => `Unpublished ${r.id ?? id} in ${collection}. It is a draft now.`);
};

export const revisionsLs = async (ctx: Context, collection: string, id: string) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const rows: any[] = (await client.get<any>(`${base(ref)}/data/${enc(collection)}/${enc(id)}/revisions`, { operationId: "listRecordRevisions" })).data.data ?? [];
    ctx.output.success(rows, () => (rows.length
        ? table(rows.map((v) => [v.id, when(v.createdAt), safeText(v.by?.name, 32), formatBytes(Number(v.size) || 0)]), ["REVISION", "PUBLISHED", "BY", "SIZE"])
        : "No revisions. One is saved each time the record is published (collections with drafts)."), { pagination: { nextCursor: null } });
};

export const revisionsGet = async (ctx: Context, collection: string, id: string, revision: string) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const v = (await client.get<any>(`${base(ref)}/data/${enc(collection)}/${enc(id)}/revisions/${enc(revision)}`, { operationId: "getRecordRevision" })).data;
    ctx.output.success(v, () => `${v.id} · published ${when(v.createdAt)}${v.by?.name ? ` by ${safeText(v.by.name, 32)}` : ""}\n\n${recordText(v.record ?? {})}`);
};

export const revisionsRestore = async (ctx: Context, collection: string, id: string, revision: string, opts: { yes?: boolean }) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, `Restore ${revision} into the draft of ${id}? Unpublished changes in the draft are replaced`, `perafly data revisions restore ${collection} ${id} ${revision} --project ${ref} --yes`);
    const r = (await client.post<any>(`${base(ref)}/data/${enc(collection)}/${enc(id)}/revisions/${enc(revision)}/restore`, { operationId: "restoreRecordRevision" })).data;
    ctx.output.success(r, () => `Restored ${revision} into the draft of ${r.id ?? id}. The live site is unchanged until you publish: perafly data publish ${collection} ${id}`);
};

export const recordsRm = async (ctx: Context, collection: string, id: string, opts: { yes?: boolean }) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, `Delete record ${id} from ${collection}?`, `perafly data rm ${collection} ${id} --project ${ref} --yes`);
    await client.delete(`${base(ref)}/data/${enc(collection)}/${enc(id)}`, { operationId: "deleteRecord" });
    ctx.output.success({ collection, id, deleted: true }, () => `Deleted ${id} from ${collection}.`);
};

/**
 * Dışa aktarma dosyadır, JSON çıktısı değil: `--out` yoksa insan kipinde stdout'a akar; `--json` (ve ajan kipi)
 * `--out` ister. Dosya 0600 açılır (kayıtlar kişisel veri taşıyabilir).
 */
export const recordsExport = async (ctx: Context, collection: string, opts: { format?: string; out?: string }) => {
    const format = opts.format ?? "csv";
    if (!opts.out && ctx.output.json) throw new CliError("validation_error", "With --json, pass --out <file>: the export is a file, not JSON output.", { exitCode: 2 });
    const { ref, client } = await teamProject(ctx, WHAT);
    const res = await client.stream("GET", `${base(ref)}/collections/${enc(collection)}/export`, { operationId: "exportCollection", query: { format } });
    if (!opts.out) return pipeToStdout(ctx, res);
    const file = resolve(ctx.cwd, opts.out);
    const bytes = await saveResponse(res, file, 0o600);
    ctx.output.success({ collection, format, file, bytes }, () => `Exported ${collection} to ${opts.out} (${formatBytes(bytes)}).`);
};

/* ─── Anahtarlar ve kanca teslimleri ─── */

const keysText = (k: any) => [
    table([
        ["Publishable key", k.publishable?.key ? `${k.publishable.key}  (for the browser; not a secret)` : "None yet (created with the first collection)"],
        ["Secret key", k.secret ? `${k.secret.prefix}…  created ${when(k.secret.createdAt)}${k.secret.createdBy?.name ? ` by ${safeText(k.secret.createdBy.name)}` : ""}` : "None. Create one: perafly data keys --create-secret"],
        ["Webhook secret", k.webhook ? `Set (created ${when(k.webhook.createdAt)})` : "None (created with the first change hook)"]
    ]),
    "",
    "Your site reads the secret key and webhook secret as PERAFLY_SECRET_KEY and PERAFLY_WEBHOOK_SECRET from the next version."
].join("\n");

export const keys = async (ctx: Context, opts: { createSecret?: boolean; rotatePublishable?: boolean; revokeSecret?: boolean; yes?: boolean }) => {
    if ([opts.createSecret, opts.rotatePublishable, opts.revokeSecret].filter(Boolean).length > 1) {
        throw new CliError("validation_error", "Pass only one of --create-secret, --rotate-publishable and --revoke-secret.", { exitCode: 2 });
    }
    if (opts.createSecret && ctx.output.json) {
        throw new CliError("validation_error", "The secret key is shown only once and never in --json output. Run without --json in a terminal.", { exitCode: 2 });
    }
    const { ref, client } = await teamProject(ctx, "Data keys");
    const path = `${base(ref)}/data-keys`;
    const confirm = (question: string, flag: string) => requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, question, `perafly data keys ${flag} --project ${ref} --yes`);

    if (opts.rotatePublishable) {
        await confirm("Replace the publishable key? The current one stops working at once, so update your site", "--rotate-publishable");
        const k = (await client.post<any>(`${path}/publishable`, { operationId: "rotatePublishableKey" })).data;
        return ctx.output.success(k, () => `Publishable key replaced. Update your site to use the new key.\n\n${keysText(k)}`);
    }
    if (opts.revokeSecret) {
        await confirm("Revoke the secret key? Server code using it stops working", "--revoke-secret");
        const k = (await client.delete<any>(`${path}/secret`, { operationId: "revokeSecretKey" })).data;
        return ctx.output.success(k, () => `Secret key revoked.\n\n${keysText(k)}`);
    }
    if (opts.createSecret) {
        const current = (await client.get<any>(path, { operationId: "getDataKeys" })).data;
        if (current?.secret) await confirm("Replace the secret key? The current one stops working at once", "--create-secret");
        const out = (await client.post<any>(`${path}/secret`, { operationId: "createSecretKey" })).data;
        // Anahtar yalnız aşağıda, insan çıktısında bir kez yazılır (`--json` yukarıda reddedilir; `secret` alanı ayrıca karartılır)
        ctx.output.success(out, () => "Secret key created. Your site gets it as PERAFLY_SECRET_KEY from the next version. It is shown only now:");
        ctx.output.raw(`\n  ${out.secret}\n\nCopy it now: it won't be shown again. Keep it on the server; never put it in the browser.`);
        return;
    }
    const k = (await client.get<any>(path, { operationId: "getDataKeys" })).data;
    ctx.output.success(k, () => keysText(k));
};

const DELIVERY: Record<string, string> = { pending: "Pending", succeeded: "Delivered", failed: "Failed" };

export const hooks = async (ctx: Context, opts: { collection?: string }) => {
    const { ref, client } = await teamProject(ctx, "Change hooks");
    const rows: any[] = (await client.get<any>(`${base(ref)}/hook-deliveries`, { operationId: "listHookDeliveries", query: { collection: opts.collection } })).data.data ?? [];
    ctx.output.success(rows, () => (rows.length
        ? table(rows.map((d) => [d.id, d.collection, d.type, DELIVERY[d.status] ?? d.status, String(d.attempts ?? 0), d.responseStatus == null ? (d.error ? safeText(d.error, 40) : "—") : String(d.responseStatus), when(d.createdAt)]), ["DELIVERY", "COLLECTION", "EVENT", "STATUS", "ATTEMPTS", "RESPONSE", "CREATED"])
        : "No hook deliveries yet."), { pagination: { nextCursor: null } });
};
