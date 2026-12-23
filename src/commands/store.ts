/**
 * Mağaza komutları (backend docs/API.md §24): kurulum, özet, ayarlar, site sahibinin Efespay anahtarı, ürünler,
 * kategoriler, etiketler, indirimler, müşteriler ve siparişler.
 *
 *   perafly store setup | summary | settings [--data <dosya|->] [--currency …]
 *   perafly store payments connect | disconnect
 *   perafly store products ls|get|create|update|rm|duplicate|stock|bulk|import|export
 *   perafly store categories ls|create|update|rm,   perafly store tags
 *   perafly store discounts ls|get|create|update|rm
 *   perafly store customers ls|get|update
 *   perafly store orders ls|get|fulfill|cancel|refund|note|export,   perafly store fulfill <sipariş> (eski ad)
 *
 * Para her yerde tamsayı küçük birimdir (`*Minor`: kuruş, sent); CLI para üzerinde kayan noktalı işlem yapmaz.
 * Listeler `limit` + `offset` ile gelir; `--json` çıktısı `{ data, pagination: { total, limit, offset, nextOffset } }`.
 * İade ve ödenmiş siparişin iptali kişinin işidir (ajan anahtarı 403 alır): `--yes` ister ve `Idempotency-Key` taşır.
 *
 * GÜVENLİK: Efespay anahtarı yalnız stdin'den okunur, hiçbir çıktıya yazılmaz; sunucu da yanıtta yalnız son dört
 * karakteri döner. Vitrin, sepet fiyatı, sipariş açma ve sipariş görünümü sitenin kendi anahtarınındır: komutları yoktur.
 */
import { readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { newIdempotencyKey } from "../api/client.js";
import { readSecretFromStdin } from "../auth/token.js";
import { CliError } from "../errors.js";
import type { Context } from "../context.js";
import { formatBytes, requireConfirmation, table } from "../output/index.js";
import { enc, FULL_ACCESS_LOGIN, readJsonInput, safeText, shellArg, teamProject, when } from "./shared.js";

const WHAT = "Stores";
const base = (ref: string) => `/v1/projects/${enc(ref)}/store`;

/* ─── Para ve girdi yardımcıları ─── */

/**
 * Küçük birimden okunur tutar: tamsayı bölme ile (kayan nokta yok); dört para biriminin hepsi iki ondalıklıdır.
 * Para birimi bilinmiyorsa (ürün ve indirim yanıtları taşımaz) simgesiz ondalık yazılır: varsayılan birim uydurulmaz.
 */
export const money = (minor: number | null | undefined, currency?: string | null): string => {
    if (minor === null || minor === undefined || !Number.isSafeInteger(minor)) return "—";
    const abs = Math.abs(minor);
    const cents = abs % 100;
    const decimal = `${minor < 0 ? "-" : ""}${(abs - cents) / 100}.${String(cents).padStart(2, "0")}`;
    if (!currency) return decimal;
    try {
        // Intl.NumberFormat ondalık metni kayıpsız biçimler (Node 22)
        return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(decimal as unknown as number);
    } catch {
        return `${decimal} ${currency}`;
    }
};

const fail = (message: string, pointer?: string) => new CliError("validation_error", message, { exitCode: 2, ...(pointer ? { pointer } : {}) });

/** Kuruş: tamsayı ve negatif değil; `none` yalnız izinliyse null */
const minorOf = (raw: string, flag: string, allowNone: boolean): number | null => {
    if (allowNone && raw === "none") return null;
    if (!/^\d{1,10}$/.test(raw)) throw fail(`${flag} takes an amount in minor units (kuruş, cents)${allowNone ? " or none" : ""}.`);
    return Number(raw);
};

/** İşaretli tamsayı (stok farkı); `none` izinliyse null */
const intOf = (raw: string, flag: string, opts: { signed?: boolean; allowNone?: boolean; min?: number; max?: number } = {}): number | null => {
    if (opts.allowNone && raw === "none") return null;
    if (!(opts.signed ? /^-?\d{1,9}$/ : /^\d{1,9}$/).test(raw)) throw fail(`${flag} takes a whole number${opts.signed ? " (negative removes)" : ""}${opts.allowNone ? " or none" : ""}.`);
    const n = Number(raw);
    if (opts.min !== undefined && n < opts.min) throw fail(`${flag} is at least ${opts.min}.`);
    if (opts.max !== undefined && n > opts.max) throw fail(`${flag} is at most ${opts.max}.`);
    return n;
};

const onOff = (raw: string, flag: string): boolean => {
    if (raw === "on" || raw === "true") return true;
    if (raw === "off" || raw === "false") return false;
    throw fail(`${flag} takes on or off.`);
};

const csvList = (raw: string | undefined) => (raw === undefined ? undefined : raw.split(",").map((s) => s.trim()).filter(Boolean));

const idOf = (raw: string, prefixes: readonly string[], what: string): string => {
    if (!new RegExp(`^(${prefixes.join("|")})_[0-9A-Za-z]+$`).test(raw)) throw fail(`Pass the ${what} id (${prefixes.map((p) => `${p}_…`).join(" or ")}).`);
    return raw;
};
const productId = (raw: string) => idOf(raw, ["prd"], "product");
/** Sipariş: yeni siparişler `ord_`, ilk mağazadan aktarılanlar kendi `rec_` kimliğini taşır */
const orderId = (raw: string) => idOf(raw, ["ord", "rec"], "order");

/** `--line <satır=adet>` (tekrarlanabilir) → `[{ line, quantity }]`. Satır kimlikleri siparişin içinde `l1`, `l2`, …'dir */
export const parseLines = (exprs: readonly string[] | undefined, flag: string) => {
    if (!exprs?.length) return undefined;
    return exprs.map((e) => {
        const m = /^([^=\s]+)=(\d{1,4})$/.exec(e.trim());
        if (!m || Number(m[2]) < 1) throw fail(`${flag} takes <line id>=<quantity>, e.g. l1=2 (got "${e}"). The line ids (l1, l2, …) are in the LINE column of perafly store orders get <order>.`);
        return { line: m[1]!, quantity: Number(m[2]) };
    });
};

/** JSON gövdesi `--data <dosya|->`'dan; nesne olmalıdır */
const readObject = async (ctx: Context, file: string | undefined, what: string): Promise<Record<string, unknown>> => {
    const v = await readJsonInput(ctx, file, what);
    if (!v || typeof v !== "object" || Array.isArray(v)) throw fail(`${what} is a JSON object.`);
    return v as Record<string, unknown>;
};

/** Bayrak verildiyse gövde bayraklarla, `--data` da verildiyse ikisi birleşir (bayrak kazanır); hiçbiri yoksa stdin */
const bodyFrom = async (ctx: Context, data: string | undefined, flags: Record<string, unknown>, what: string) => {
    const set = Object.fromEntries(Object.entries(flags).filter(([, v]) => v !== undefined));
    if (data === undefined && Object.keys(set).length) return set;
    return { ...(await readObject(ctx, data, what)), ...set };
};

/** Sayfalı liste: `--json`'da `pagination` (toplam, sonraki ofset) */
export const pagination = (r: any) => {
    const next = typeof r?.total === "number" && r.offset + r.limit < r.total ? r.offset + r.limit : null;
    return { pagination: { total: r?.total ?? null, limit: r?.limit ?? null, offset: r?.offset ?? null, nextOffset: next } };
};
/** Ad çoğul gelir ("orders", "deliveries", "categories"); tek kayıtta tekil yazılır */
const nounFor = (count: number, what: string) => (count === 1 ? what.replace(/ies$/, "y").replace(/s$/, "") : what);
/** "1 order", "3 orders", "0 orders" */
const counted = (count: unknown, what: string) => {
    const n = Number(count) || 0;
    return `${n} ${nounFor(n, what)}`;
};
export const moreText = (r: any, what: string) => {
    const p = pagination(r).pagination;
    if (p.total === null) return "";
    const noun = nounFor(p.total, what);
    const shown = r.data.length ? `${p.offset + 1}–${p.offset + r.data.length} of ${p.total} ${noun}` : `0 of ${p.total} ${noun}`;
    return `\n${shown}${p.nextOffset !== null ? `. Next page: --offset ${p.nextOffset}` : ""}`;
};
const listQuery = (opts: { limit?: string; offset?: string }) => ({
    limit: opts.limit === undefined ? undefined : intOf(opts.limit, "--limit", { min: 1, max: 100 }),
    offset: opts.offset === undefined ? undefined : intOf(opts.offset, "--offset", { min: 0, max: 5000 })
});

/** CSV dışa aktarma: `--out` dosyasına (geçici dosyadan taşıyarak), yoksa stdout'a (`--json`'da nesne olarak) */
const writeExport = async (ctx: Context, r: { filename: string; csv: string; count: number }, out: string | undefined, what: string) => {
    if (out) {
        const file = resolve(ctx.cwd, out);
        const tmp = `${file}.${randomBytes(4).toString("hex")}.part`;
        try {
            await writeFile(tmp, r.csv, { flag: "wx" });
            await rename(tmp, file);
        } catch (error: any) {
            await rm(tmp, { force: true }).catch(() => undefined);
            throw fail(`Could not write ${out}${error?.code ? ` (${error.code})` : ""}.`);
        }
        return ctx.output.success({ file, filename: r.filename, count: r.count }, () => `Wrote ${counted(r.count, what)} to ${out}.`);
    }
    if (ctx.output.json) return ctx.output.success(r);
    (ctx.deps.stdout ?? process.stdout).write(r.csv.endsWith("\n") ? r.csv : `${r.csv}\n`);
};

/**
 * Kişinin işi olan uçta (iade, ödenmiş siparişin iptali) 403: ne gerektiği söylenir. Askıdaki takım (`team_suspended`)
 * yeniden girişle çözülmez: olduğu gibi geçer (uzantılardaki `manageOnly` gibi)
 */
const personOnly = (error: unknown, what: string, retry: string): never => {
    if (error instanceof CliError && error.status === 403 && error.code !== "team_suspended") {
        throw new CliError(error.code, `${error.message.replace(/\.?$/, ".")} ${what} is a person's job: it needs a full sign-in with projects.write and billing.manage. Agent keys, read-only keys and assistant connections get 403. Sign in with full access, then run it again: ${retry}`, {
            status: error.status, type: error.type, title: error.title, requestId: error.requestId, details: error.details, retryable: false, exitCode: error.exitCode,
            recovery: FULL_ACCESS_LOGIN
        });
    }
    throw error;
};

/** Sunucu hatası kendi kodu, durumu ve ek alanlarıyla; ileti ve sonraki adım komuta özgü */
const withHint = (error: CliError, message: string, recovery: string, retryable: boolean) => new CliError(error.code, message, {
    status: error.status, type: error.type, title: error.title, requestId: error.requestId, details: error.details, retryable, exitCode: error.exitCode, recovery
});

/**
 * Efespay'e bağlı işte (anahtarı bağlama ya da değiştirme, kaldırma, ödenmemiş siparişin iptali) 409
 * `store_payment_in_progress` ve 503 `store_payment_unavailable`: sunucunun iletisi ödeme sayfasınındır, burada neyin
 * değişmediği söylenir (backend docs/API.md §24.2, §24.5). Diğer hatalar olduğu gibi geçer.
 */
const paymentBusy = (error: unknown, unchanged: string, retry: string): never => {
    if (error instanceof CliError && error.code === "store_payment_in_progress") {
        throw withHint(error, `A customer is paying right now, or a payment's result is not known yet. ${unchanged} Try again shortly.`, retry, true);
    }
    if (error instanceof CliError && error.code === "store_payment_unavailable") {
        throw withHint(error, `Efespay could not be reached. ${unchanged} Try again shortly.`, retry, true);
    }
    throw error;
};

/** İade ve ödenmiş siparişin iptali Efespay anahtarı ister: 409 `store_payments_not_configured` bağlama komutunu söyler */
const needsPayments = (error: unknown, ref: string): void => {
    if (error instanceof CliError && error.code === "store_payments_not_configured") {
        throw withHint(error, "The store has no Efespay key connected, or its connection is being removed or replaced right now.", `perafly store payments connect --project ${ref}`, false);
    }
};

/* ─── Kurulum, özet, ayarlar, ödeme ─── */

const settingsText = (s: any) => {
    const cur = s.currency;
    const options: any[] = Array.isArray(s.shippingOptions) ? s.shippingOptions : [];
    const shipping = options.length
        ? options.map((o) => {
            const price = o.kind === "free" ? "free" : o.kind === "weight" ? "by weight" : money(o.flatMinor ?? 0, cur);
            const free = o.freeAboveMinor !== null && o.freeAboveMinor !== undefined ? `, free from ${money(o.freeAboveMinor, cur)}` : "";
            return `${safeText(o.name, 40)}: ${price}${free}${o.enabled === false ? " (off)" : ""}`;
        }).join("; ")
        : `${money(s.shipping?.flatMinor ?? 0, cur)} per order${s.shipping?.freeAboveMinor !== null && s.shipping?.freeAboveMinor !== undefined ? `, free from ${money(s.shipping.freeAboveMinor, cur)}` : ""}`;
    return table([
        ["Currency", cur],
        ["Shipping", shipping],
        ...(s.pickup?.enabled ? [["Pickup", safeText(s.pickup.name ?? "on", 60)]] : []),
        ...(s.tax ? [["Tax", `${s.tax.included === false ? "added to prices" : "included in prices"}${typeof s.tax.defaultRateBps === "number" ? `, default ${s.tax.defaultRateBps / 100}%` : ""}`]] : []),
        ["Order emails", s.orderEmail ? safeText(s.orderEmail, 120) : "the team owner"],
        ["Return paths", `${safeText(s.successPath, 120)} (paid), ${safeText(s.cancelPath, 120)} (cancelled)`],
        ["Payments", s.payments?.connected ? `Efespay, ${s.payments.mode ?? "?"} key …${s.payments.keyLast4 ?? ""}` : "not connected: perafly store payments connect"]
    ]);
};

export const setup = async (ctx: Context) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.post<any>(`${base(ref)}/setup`, { operationId: "setupStore" })).data;
    const created: string[] = r?.created ?? [];
    const existing: string[] = r?.existing ?? [];
    // Sunucunun adları (backend setupStore): settings, role:store-manager, key:publishable; bilinmeyen ad olduğu gibi yazılır
    const label = (k: string) => ({ settings: "the store settings", "role:store-manager": "the store-manager site role", "key:publishable": "the publishable data key the storefront reads with (perafly data keys)" } as Record<string, string>)[k] ?? safeText(k, 60);
    ctx.output.success(r, () => [
        created.length ? `Set up ${created.map(label).join(", ")}.` : "The store is already set up.",
        existing.length && created.length ? `Already there: ${existing.map(label).join(", ")}.` : "",
        "Next: perafly store payments connect (a person's full sign-in; the key is read from stdin), then perafly store products create"
    ].filter(Boolean).join("\n"));
};

export const summary = async (ctx: Context) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const s = (await client.get<any>(`${base(ref)}/summary`, { operationId: "getStoreSummary" })).data;
    ctx.output.success(s, () => {
        const cur = s.currency;
        const todo = (s.checklist ?? []).filter((c: any) => !c.done).map((c: any) => c.key);
        return table([
            ["Set up", s.setUp ? "yes" : "no: perafly store setup"],
            ["Payments", s.payments?.connected ? `connected (${s.payments.mode ?? "?"})` : "not connected"],
            ["Products", `${s.products?.total ?? 0} (${s.products?.public ?? 0} public, ${s.products?.lowStock ?? 0} low stock, ${s.products?.outOfStock ?? 0} out of stock)${s.products?.limit ? `, plan allows ${s.products.limit}` : ""}`],
            ["To fulfil", String(s.orders?.toFulfill ?? 0)],
            ["Awaiting payment", String(s.orders?.pendingPayment ?? 0)],
            ["Needs attention", String(s.orders?.needsAttention ?? 0)],
            ["Today", `${counted(s.orders?.today?.count, "orders")}, ${money(s.orders?.today?.totalMinor ?? 0, cur)}`],
            ["Last 30 days", `${counted(s.orders?.last30Days?.count, "orders")}, ${money(s.orders?.last30Days?.totalMinor ?? 0, cur)}`],
            ["Discounts", `${s.discounts?.active ?? 0} active`],
            ["Customers", String(s.customers?.total ?? 0)],
            ["Still to do", todo.length ? todo.join(", ") : "nothing"]
        ]);
    });
};

export const settings = async (ctx: Context, opts: { data?: string; currency?: string; shipping?: string; freeAbove?: string; orderEmail?: string; successPath?: string; cancelPath?: string }) => {
    const changes: Record<string, unknown> = opts.data !== undefined ? await readObject(ctx, opts.data, "the settings") : {};
    if (opts.currency !== undefined) changes.currency = opts.currency.toUpperCase();
    if (opts.shipping !== undefined || opts.freeAbove !== undefined) {
        const { ref, client } = await teamProject(ctx, WHAT);
        const now = (await client.get<any>(`${base(ref)}/settings`, { operationId: "getStoreSettings" })).data;
        changes.shipping = {
            flatMinor: opts.shipping !== undefined ? minorOf(opts.shipping, "--shipping", false) : now.shipping?.flatMinor ?? 0,
            freeAboveMinor: opts.freeAbove !== undefined ? minorOf(opts.freeAbove, "--free-above", true) : now.shipping?.freeAboveMinor ?? null
        };
    }
    if (opts.orderEmail !== undefined) changes.orderEmail = opts.orderEmail === "none" ? null : opts.orderEmail;
    if (opts.successPath !== undefined) changes.successPath = opts.successPath;
    if (opts.cancelPath !== undefined) changes.cancelPath = opts.cancelPath;
    const { ref, client } = await teamProject(ctx, WHAT);
    if (Object.keys(changes).length) {
        const s = (await client.patch<any>(`${base(ref)}/settings`, { operationId: "updateStoreSettings", body: changes })).data;
        return ctx.output.success(s, () => `Updated the store settings.\n\n${settingsText(s)}`);
    }
    const s = (await client.get<any>(`${base(ref)}/settings`, { operationId: "getStoreSettings" })).data;
    ctx.output.success(s, () => settingsText(s));
};

export const paymentsConnect = async (ctx: Context) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const secretKey = await readSecretFromStdin({
        prompt: "Efespay secret key (efp_live_sk_… or efp_test_sk_…, hidden): ",
        stdin: ctx.deps.stdin as NodeJS.ReadStream | undefined,
        stderr: ctx.deps.stderr as NodeJS.WriteStream | undefined,
        maxBytes: 512
    });
    if (!secretKey) throw fail("No key. Pipe it on stdin or type it at the prompt.");
    // Anahtar değişiminde ya da Efespay'e ulaşılamazsa eski bağlantı yerinde kalır (§24.2 "Anahtarı değiştirme")
    const s = await client.put<any>(`${base(ref)}/payments/efespay`, { operationId: "connectStoreEfespay", body: { secretKey } })
        .then((r) => r.data, (error) => paymentBusy(error, "The key was not changed: a connection that was already there stays and keeps taking orders.", `perafly store payments connect --project ${ref}`));
    ctx.output.success(s, () => `Connected Efespay (${s.payments?.mode ?? "?"} key …${s.payments?.keyLast4 ?? ""}). Payments go to the site owner's account; the key is stored encrypted and never shown again.\n\n${settingsText(s)}`);
};

export const paymentsDisconnect = async (ctx: Context, opts: { yes?: boolean }) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const retry = `perafly store payments disconnect --project ${ref} --yes`;
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, "Disconnect Efespay? Orders awaiting payment are cancelled (their stock and discount uses come back) and the store stops taking orders until a key is connected again", retry);
    await client.delete(`${base(ref)}/payments/efespay`, { operationId: "disconnectStoreEfespay" })
        .catch((error) => paymentBusy(error, "The connection stays and the store keeps taking orders; payment pages closed so far stay closed.", retry));
    ctx.output.success({ disconnected: true }, () => "Disconnected Efespay. Orders that were awaiting payment are cancelled; new orders are refused until a key is connected again.");
};

/* ─── Ürünler ─── */

const stockText = (p: any) => (p.stockSummary?.unlimited ? "not tracked" : p.stockSummary?.total ?? "—");
const priceText = (p: any, cur: string | null) => {
    const min = p.price?.minMinor;
    const max = p.price?.maxMinor;
    if (typeof min !== "number") return "—";
    return `${money(min, cur)}${typeof max === "number" && max !== min ? `–${money(max, cur)}` : ""}${p.price?.onSale ? " (sale)" : ""}`;
};

/** Para birimi ürün, indirim ve müşteri yanıtlarında yoktur: o zaman tutar simgesiz yazılır (ayarlar ayrıca okunmaz) */
const currencyOf = (r: any): string | null => (typeof r?.currency === "string" ? r.currency : null);

export interface ProductListOptions { query?: string; visibility?: string; type?: string; category?: string; tag?: string; stock?: string; onSale?: boolean; featured?: boolean; ids?: string; sort?: string; limit?: string; offset?: string }

export const productsLs = async (ctx: Context, opts: ProductListOptions) => {
    const query = { q: opts.query, visibility: opts.visibility, type: opts.type, category: opts.category, tag: opts.tag, stock: opts.stock, onSale: opts.onSale ? true : undefined, featured: opts.featured ? true : undefined, ids: opts.ids, sort: opts.sort, ...listQuery(opts) };
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.get<any>(`${base(ref)}/products`, { operationId: "listStoreProducts", query })).data;
    const cur = currencyOf(r);
    ctx.output.success(r.data, () => (r.data.length
        ? table(r.data.map((p: any) => [p.id, safeText(p.name, 40), priceText(p, cur), String(stockText(p)), p.visibility ?? "—", p.variants?.length > 1 ? `${p.variants.length} variants` : ""]), ["ID", "NAME", "PRICE", "STOCK", "VISIBILITY", ""]) + moreText(r, "products")
        : "No products. Add one: perafly store products create --name … --price <minor>"), pagination(r));
};

const productText = (p: any) => {
    const cur = currencyOf(p);
    const rows = [
        ["ID", p.id], ["Name", safeText(p.name, 80)], ["Slug", safeText(p.slug, 80)], ["Type", p.type ?? "—"], ["Visibility", `${p.visibility ?? "—"}${p.publishAt ? ` (from ${when(p.publishAt)})` : ""}`],
        ["Price", priceText(p, cur)], ["Stock", String(stockText(p))],
        ["Categories", (p.categories ?? []).map((c: any) => safeText(c.name, 30)).join(", ") || "—"], ["Tags", (p.tags ?? []).map((t: string) => safeText(t, 30)).join(", ") || "—"],
        ...(p.url ? [["URL", safeText(p.url, 120)]] : [])
    ];
    const variants = (p.variants ?? []).length > 1 || p.optionNames?.length
        ? `\n\n${table((p.variants ?? []).map((v: any) => [v.id, safeText(v.label ?? "—", 40), v.sku ? safeText(v.sku, 30) : "—", money(v.salePriceMinor ?? v.priceMinor, cur), v.stock === null || v.stock === undefined ? "not tracked" : String(v.stock)]), ["VARIANT", "OPTIONS", "SKU", "PRICE", "STOCK"])}`
        : "";
    return table(rows) + variants;
};

export const productsGet = async (ctx: Context, product: string) => {
    productId(product);
    const { ref, client } = await teamProject(ctx, WHAT);
    const p = (await client.get<any>(`${base(ref)}/products/${enc(product)}`, { operationId: "getStoreProduct" })).data;
    ctx.output.success(p, () => productText(p));
};

export interface ProductWriteOptions { data?: string; name?: string; price?: string; salePrice?: string; stock?: string; sku?: string; visibility?: string; type?: string }

const productFlags = (opts: ProductWriteOptions, create: boolean) => ({
    name: opts.name,
    type: opts.type,
    visibility: opts.visibility,
    priceMinor: opts.price === undefined ? undefined : minorOf(opts.price, "--price", false),
    salePriceMinor: opts.salePrice === undefined ? undefined : minorOf(opts.salePrice, "--sale-price", true),
    sku: opts.sku === undefined ? undefined : opts.sku === "none" ? null : opts.sku,
    stock: !create || opts.stock === undefined ? undefined : intOf(opts.stock, "--stock", { allowNone: true })
});

export const productsCreate = async (ctx: Context, opts: ProductWriteOptions) => {
    const body = await bodyFrom(ctx, opts.data, productFlags(opts, true), "the product");
    if (typeof body.name !== "string" || !body.name.trim()) throw fail("A product needs a name: --name <name>, or \"name\" in --data.", "/name");
    const { ref, client } = await teamProject(ctx, WHAT);
    const p = (await client.post<any>(`${base(ref)}/products`, { operationId: "createStoreProduct", body })).data;
    ctx.output.success(p, () => `Added ${safeText(p.name, 80)} (${p.id})${p.visibility && p.visibility !== "public" ? `, ${p.visibility}` : ""}.${p.url ? ` ${safeText(p.url, 120)}` : ""}`);
};

export const productsUpdate = async (ctx: Context, product: string, opts: ProductWriteOptions) => {
    productId(product);
    if (opts.stock !== undefined) throw fail("Stock is not changed by update. Use: perafly store products stock <product> --delta <n> or --set <n>.");
    const body = await bodyFrom(ctx, opts.data, productFlags(opts, false), "the changes");
    if (!Object.keys(body).length) throw fail("Nothing to change. Pass flags (--name, --price …) or --data <file>.");
    if ("stock" in body || (Array.isArray(body.variants) && body.variants.some((v: any) => v && typeof v === "object" && "stock" in v))) {
        ctx.output.warn("Stock in an update is ignored by the server. Change it with: perafly store products stock <product> --delta <n> or --set <n>.");
    }
    const { ref, client } = await teamProject(ctx, WHAT);
    const p = (await client.patch<any>(`${base(ref)}/products/${enc(product)}`, { operationId: "updateStoreProduct", body })).data;
    ctx.output.success(p, () => `Updated ${safeText(p.name, 80)} (${p.id}).`);
};

export const productsRm = async (ctx: Context, product: string, opts: { yes?: boolean }) => {
    productId(product);
    const { ref, client } = await teamProject(ctx, WHAT);
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, `Delete product ${product}? Past orders keep their own copy of the line`, `perafly store products rm ${product} --project ${ref} --yes`);
    await client.delete(`${base(ref)}/products/${enc(product)}`, { operationId: "deleteStoreProduct" });
    ctx.output.success({ id: product, deleted: true }, () => `Deleted ${product}.`);
};

export const productsDuplicate = async (ctx: Context, product: string) => {
    productId(product);
    const { ref, client } = await teamProject(ctx, WHAT);
    const p = (await client.post<any>(`${base(ref)}/products/${enc(product)}/duplicate`, { operationId: "duplicateStoreProduct" })).data;
    ctx.output.success(p, () => `Copied to ${safeText(p.name, 80)} (${p.id}), hidden. Make it public: perafly store products update ${p.id} --visibility public`);
};

export const productsStock = async (ctx: Context, product: string, opts: { variant?: string; delta?: string; set?: string; expected?: string; reason?: string }) => {
    productId(product);
    if ((opts.delta === undefined) === (opts.set === undefined)) throw fail("Pass one of --delta <n> (add or remove) and --set <n|none> (write a value; none stops tracking).");
    if (opts.expected !== undefined && opts.set === undefined) throw fail("--expected goes with --set.");
    const body: Record<string, unknown> = {};
    if (opts.variant !== undefined) body.variant = idOf(opts.variant, ["var"], "variant");
    if (opts.delta !== undefined) {
        body.delta = intOf(opts.delta, "--delta", { signed: true });
        if (body.delta === 0) throw fail("--delta 0 changes nothing.");
    }
    if (opts.set !== undefined) body.set = intOf(opts.set, "--set", { allowNone: true });
    if (opts.expected !== undefined) body.expected = intOf(opts.expected, "--expected", { allowNone: true });
    if (opts.reason !== undefined) body.reason = opts.reason;
    const { ref, client } = await teamProject(ctx, WHAT);
    const p = (await client.post<any>(`${base(ref)}/products/${enc(product)}/stock`, { operationId: "adjustStoreStock", body })).data;
    const v = (p.variants ?? []).find((x: any) => x.id === opts.variant) ?? (p.variants?.length === 1 ? p.variants[0] : null);
    ctx.output.success(p, () => `Stock of ${safeText(p.name, 60)}${v?.label ? ` (${safeText(v.label, 40)})` : ""}: ${v ? (v.stock === null || v.stock === undefined ? "not tracked" : v.stock) : stockText(p)}.`);
};

/** Sunucunun sınırları (backend `app/src/store/catalog.ts` `CSV_MAX_BYTES`, `CSV_MAX_ROWS`) */
export const IMPORT_MAX_BYTES = 1536 * 1024;
export const IMPORT_MAX_ROWS = 2000;

export const productsImport = async (ctx: Context, file: string, opts: { dryRun?: boolean; mode?: string }) => {
    const abs = resolve(ctx.cwd, file);
    const st = await stat(abs).catch(() => null);
    if (!st?.isFile()) throw fail(`Not found: ${file}`);
    if (st.size > IMPORT_MAX_BYTES) throw fail(`${file} is larger than ${formatBytes(IMPORT_MAX_BYTES)}, the most the import takes (and at most ${IMPORT_MAX_ROWS.toLocaleString("en-US")} rows). Split it into smaller files.`);
    const csv = await readFile(abs, "utf8");
    if (!csv.trim()) throw fail(`${file} is empty.`);
    const body = { csv, dryRun: !!opts.dryRun, mode: opts.mode ?? "upsert" };
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.post<any>(`${base(ref)}/products/import`, { operationId: "importStoreProducts", body })).data;
    const errors: any[] = Array.isArray(r?.errors) ? r.errors : [];
    ctx.output.success(r, () => [
        `${r.dryRun ? "Dry run: would create" : "Created"} ${r.created ?? 0}, ${r.dryRun ? "would update" : "updated"} ${r.updated ?? 0}, skipped ${r.skipped ?? 0} (${counted(r.rows, "rows")}).`,
        errors.length ? `\n${table(errors.slice(0, 50).map((e) => [String(e.row ?? "—"), safeText(e.field ?? "—", 30), safeText(e.message, 100)]), ["ROW", "FIELD", "PROBLEM"])}${errors.length > 50 ? `\n… and ${errors.length - 50} more (see --json)` : ""}` : "",
        r.dryRun && !errors.length ? "Run again without --dry-run to write." : ""
    ].filter(Boolean).join("\n"));
    // Satır hatası varsa sonuç yine yazılır, ama çıkış 2'dir: betik (ve kuru çalıştırma) buna göre durabilir.
    // Hatasız ürünler (kuru çalıştırma değilse) yazılmıştır; sunucu hataların en çok 200'ünü döner.
    // Sayı hata kaydı değil, ayrı satırdır (eksik sütunların hepsi 1. satırdadır). Sunucu dosyayı bütünüyle
    // reddettiğinde (boş dosya, eksik sütun, satır sınırı aşımı) created ve updated 0'dır: hiçbir şey yazılmamıştır.
    if (errors.length) {
        const distinct = new Set(errors.map((e) => String(e?.row ?? "?"))).size;
        const capped = errors.length >= 200;
        const one = distinct === 1 && !capped;
        const subject = `${capped ? `At least ${distinct}` : distinct} ${one ? "row" : "rows"} of ${file} ${one ? "has" : "have"} problems`;
        const written = (Number(r.created) || 0) + (Number(r.updated) || 0);
        const outcome = r.dryRun
            ? `${subject} (dry run: nothing was written).`
            : written > 0
                ? `${subject} and ${one ? "was" : "were"} not imported; the other rows were written (${written} created or updated).`
                : `${subject}; nothing was written.`;
        // `recovery` koşulan komutun kuru çalıştırmasıdır (proje, `--cwd` ve `--mode` ile); düzeltme işi iletidedir
        const again = [
            "perafly store products import",
            shellArg(file),
            `--project ${shellArg(ref)}`,
            ...(ctx.flags.cwd ? [`--cwd ${shellArg(ctx.flags.cwd)}`] : []),
            ...(opts.mode && opts.mode !== "upsert" ? [`--mode ${shellArg(opts.mode)}`] : []),
            "--dry-run"
        ].join(" ");
        throw new CliError("import_rows_invalid", `${outcome} Fix ${one ? "the row" : "the rows"} listed above in the file, then check it with a dry run.`, {
            exitCode: 2,
            details: { rowErrors: errors.length, dryRun: r.dryRun === true },
            recovery: again
        });
    }
};

export const productsExport = async (ctx: Context, opts: { out?: string; ids?: string; query?: string; visibility?: string; type?: string; category?: string; tag?: string; stock?: string; onSale?: boolean; featured?: boolean }) => {
    const body = Object.fromEntries(Object.entries({ ids: csvList(opts.ids), q: opts.query, visibility: opts.visibility, type: opts.type, category: opts.category, tag: opts.tag, stock: opts.stock, onSale: opts.onSale, featured: opts.featured }).filter(([, v]) => v !== undefined));
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.post<any>(`${base(ref)}/products/export`, { operationId: "exportStoreProducts", body })).data;
    await writeExport(ctx, r, opts.out, "products");
};

/** Toplu iş (backend `app/src/store/products.ts` `BULK_ACTIONS`); komutta tire de geçer (`set-visibility`) */
export const BULK_ACTIONS = ["delete", "set_visibility", "set_featured", "add_tags", "remove_tags", "add_categories", "remove_categories"] as const;
type BulkAction = (typeof BULK_ACTIONS)[number];
const BULK_MAX = 100;
const BULK_TAGS_MAX = 50;
const BULK_CATEGORIES_MAX = 20;

export interface BulkOptions { visibility?: string; featured?: boolean; tags?: string; categories?: string; yes?: boolean }

/** `products bulk` gövdesi: eyleme ait olmayan bayrak reddedilir (yanlış eylemle sessizce yok sayılmasın) */
export const bulkBody = (rawAction: string, products: readonly string[], opts: BulkOptions): { action: BulkAction; ids: string[]; [k: string]: unknown } => {
    const action = rawAction.replace(/-/g, "_") as BulkAction;
    if (!(BULK_ACTIONS as readonly string[]).includes(action)) throw fail(`Unknown action "${rawAction}". Actions: ${BULK_ACTIONS.map((a) => a.replace(/_/g, "-")).join(", ")}.`);
    if (!products.length) throw fail("Pass the products after the action (prd_…, up to 100).");
    if (products.length > BULK_MAX) throw fail(`At most ${BULK_MAX} products at a time (got ${products.length}).`);
    const ids = [...new Set(products.map(productId))];
    const given = { visibility: opts.visibility !== undefined, featured: opts.featured !== undefined, tags: opts.tags !== undefined, categories: opts.categories !== undefined };
    const needs: Record<BulkAction, keyof typeof given | null> = {
        delete: null, set_visibility: "visibility", set_featured: "featured", add_tags: "tags", remove_tags: "tags", add_categories: "categories", remove_categories: "categories"
    };
    const own = needs[action];
    const extra = (Object.keys(given) as (keyof typeof given)[]).filter((k) => given[k] && k !== own);
    if (extra.length) throw fail(`${extra.map((k) => (k === "featured" ? "--featured/--no-featured" : `--${k}`)).join(", ")} ${extra.length > 1 ? "do" : "does"} not go with ${action.replace(/_/g, "-")}.`);
    const body: { action: BulkAction; ids: string[]; [k: string]: unknown } = { action, ids };
    if (own === "visibility") {
        if (opts.visibility !== "public" && opts.visibility !== "hidden") throw fail("set-visibility takes --visibility public or --visibility hidden.");
        body.visibility = opts.visibility;
    } else if (own === "featured") {
        if (opts.featured === undefined) throw fail("set-featured takes --featured or --no-featured.");
        body.featured = opts.featured;
    } else if (own === "tags") {
        const tags = csvList(opts.tags) ?? [];
        if (!tags.length || tags.length > BULK_TAGS_MAX) throw fail(`${action.replace(/_/g, "-")} takes --tags <tag,tag> (1–${BULK_TAGS_MAX} tags).`);
        for (const t of tags) if (t.length > 60 || /[\u0000-\u001f\u007f]/.test(t)) throw fail(`A tag is at most 60 characters of plain text (got "${safeText(t, 70)}").`);
        body.tags = tags;
    } else if (own === "categories") {
        const cats = csvList(opts.categories) ?? [];
        if (!cats.length || cats.length > BULK_CATEGORIES_MAX) throw fail(`${action.replace(/_/g, "-")} takes --categories <cat_…,cat_…> (1–${BULK_CATEGORIES_MAX} categories).`);
        body.categoryIds = [...new Set(cats.map(categoryId))];
    }
    return body;
};

const BULK_DONE: Record<BulkAction, string> = {
    delete: "Deleted", set_visibility: "Changed the visibility of", set_featured: "Changed featured on", add_tags: "Added the tags to", remove_tags: "Removed the tags from",
    add_categories: "Added the categories to", remove_categories: "Removed the categories from"
};

export const productsBulk = async (ctx: Context, rawAction: string, products: string[], opts: BulkOptions) => {
    const body = bulkBody(rawAction, products, opts);
    const { ref, client } = await teamProject(ctx, WHAT);
    if (body.action === "delete") {
        await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, `Delete ${body.ids.length} product${body.ids.length === 1 ? "" : "s"}? Past orders keep their own copy of the lines`, `perafly store products bulk delete ${body.ids.join(" ")} --project ${ref} --yes`);
    }
    const r = (await client.post<any>(`${base(ref)}/products/bulk`, { operationId: "bulkStoreProducts", body })).data;
    const results: any[] = Array.isArray(r?.results) ? r.results : [];
    const failed = results.filter((x) => x && x.ok === false);
    ctx.output.success(r, () => [
        `${BULK_DONE[body.action]} ${r?.updated ?? 0} of ${body.ids.length} product${body.ids.length === 1 ? "" : "s"}.`,
        failed.length ? `\n${table(failed.map((x) => [String(x.id ?? "—"), safeText(x.code ?? "failed", 40)]), ["PRODUCT", "PROBLEM"])}` : ""
    ].filter(Boolean).join("\n"));
};

/* ─── Kategoriler ve etiketler ─── */

export const categoriesLs = async (ctx: Context) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.get<any>(`${base(ref)}/categories`, { operationId: "listStoreCategories" })).data;
    const all: any[] = r?.data ?? [];
    ctx.output.success(all, () => {
        if (!all.length) return "No categories. Add one: perafly store categories create --name …";
        const byParent = new Map<string | null, any[]>();
        for (const c of all) byParent.set(c.parentId ?? null, [...(byParent.get(c.parentId ?? null) ?? []), c]);
        const ids = new Set(all.map((c) => c.id));
        const rows: string[][] = [];
        const walk = (parent: string | null, depth: number) => {
            for (const c of (byParent.get(parent) ?? []).sort((a, b) => (a.position ?? 0) - (b.position ?? 0))) {
                rows.push([c.id, `${"  ".repeat(depth)}${safeText(c.name, 40)}`, safeText(c.slug, 40), String(c.productCount ?? 0)]);
                if (depth < 3) walk(c.id, depth + 1);
            }
        };
        walk(null, 0);
        // Üstü listede olmayanlar (beklenmez) da görünsün
        for (const c of all) if (c.parentId && !ids.has(c.parentId)) rows.push([c.id, safeText(c.name, 40), safeText(c.slug, 40), String(c.productCount ?? 0)]);
        return table(rows, ["ID", "NAME", "SLUG", "PRODUCTS"]);
    });
};

export interface CategoryWriteOptions { data?: string; name?: string; slug?: string; parent?: string; position?: string; description?: string }
const categoryFlags = (opts: CategoryWriteOptions) => ({
    name: opts.name, slug: opts.slug,
    parentId: opts.parent === undefined ? undefined : opts.parent === "none" ? null : idOf(opts.parent, ["cat"], "parent category"),
    position: opts.position === undefined ? undefined : intOf(opts.position, "--position"),
    description: opts.description === undefined ? undefined : opts.description === "none" ? null : opts.description
});
const categoryId = (raw: string) => idOf(raw, ["cat"], "category");

export const categoriesCreate = async (ctx: Context, opts: CategoryWriteOptions) => {
    const body = await bodyFrom(ctx, opts.data, categoryFlags(opts), "the category");
    if (typeof body.name !== "string" || !body.name.trim()) throw fail("A category needs a name: --name <name>.", "/name");
    const { ref, client } = await teamProject(ctx, WHAT);
    const c = (await client.post<any>(`${base(ref)}/categories`, { operationId: "createStoreCategory", body })).data;
    ctx.output.success(c, () => `Added category ${safeText(c.name, 60)} (${c.id}).`);
};

export const categoriesUpdate = async (ctx: Context, category: string, opts: CategoryWriteOptions) => {
    categoryId(category);
    const body = await bodyFrom(ctx, opts.data, categoryFlags(opts), "the changes");
    if (!Object.keys(body).length) throw fail("Nothing to change. Pass --name, --slug, --parent, --position, --description or --data <file>.");
    const { ref, client } = await teamProject(ctx, WHAT);
    const c = (await client.patch<any>(`${base(ref)}/categories/${enc(category)}`, { operationId: "updateStoreCategory", body })).data;
    ctx.output.success(c, () => `Updated category ${safeText(c.name, 60)} (${c.id}).`);
};

export const categoriesRm = async (ctx: Context, category: string, opts: { yes?: boolean }) => {
    categoryId(category);
    const { ref, client } = await teamProject(ctx, WHAT);
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, `Delete category ${category}? Products and discounts lose it; its subcategories move up one level`, `perafly store categories rm ${category} --project ${ref} --yes`);
    await client.delete(`${base(ref)}/categories/${enc(category)}`, { operationId: "deleteStoreCategory" });
    ctx.output.success({ id: category, deleted: true }, () => `Deleted category ${category}.`);
};

export const tags = async (ctx: Context) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.get<any>(`${base(ref)}/tags`, { operationId: "listStoreTags" })).data;
    const all: any[] = r?.data ?? [];
    ctx.output.success(all, () => (all.length ? table(all.map((t) => [safeText(t.tag, 50), String(t.count ?? 0)]), ["TAG", "PRODUCTS"]) : "No tags in use."));
};

/* ─── İndirimler ─── */

const discountValue = (d: any, cur: string | null) => (d.kind === "percent" ? `${d.value}%` : d.kind === "amount" ? money(d.value, cur) : d.kind === "free_shipping" ? "free shipping" : "—");
const discountId = (raw: string) => idOf(raw, ["dsc"], "discount");

export const discountsLs = async (ctx: Context, opts: { query?: string; status?: string; automatic?: boolean; limit?: string; offset?: string }) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.get<any>(`${base(ref)}/discounts`, { operationId: "listStoreDiscounts", query: { q: opts.query, status: opts.status, automatic: opts.automatic, ...listQuery(opts) } })).data;
    const cur = currencyOf(r);
    ctx.output.success(r.data, () => (r.data.length
        ? table(r.data.map((d: any) => [d.id, safeText(d.name, 30), d.code ? safeText(d.code, 24) : "automatic", discountValue(d, cur), d.status ?? "—", `${d.usedCount ?? 0}${d.usageLimit ? `/${d.usageLimit}` : ""}`]), ["ID", "NAME", "CODE", "VALUE", "STATUS", "USED"]) + moreText(r, "discounts")
        : "No discounts. Add one: perafly store discounts create --name … --code … --percent 10"), pagination(r));
};

export const discountsGet = async (ctx: Context, discount: string) => {
    discountId(discount);
    const { ref, client } = await teamProject(ctx, WHAT);
    const d = (await client.get<any>(`${base(ref)}/discounts/${enc(discount)}`, { operationId: "getStoreDiscount" })).data;
    const cur = currencyOf(d);
    ctx.output.success(d, () => table([
        ["ID", d.id], ["Name", safeText(d.name, 80)], ["Code", d.code ? safeText(d.code, 40) : "automatic"], ["Value", discountValue(d, cur)],
        ["Applies to", d.scope?.type === "products" ? counted(d.scope.productIds?.length, "products") : d.scope?.type === "categories" ? counted(d.scope.categoryIds?.length, "categories") : "the whole order"],
        ["Minimum", d.minSubtotalMinor ? money(d.minSubtotalMinor, cur) : "—"], ["Used", `${d.usedCount ?? 0}${d.usageLimit ? ` of ${d.usageLimit}` : ""}${d.oncePerCustomer ? ", once per customer" : ""}`],
        ["Status", `${d.status ?? "—"}${d.startsAt ? `, from ${when(d.startsAt)}` : ""}${d.endsAt ? `, until ${when(d.endsAt)}` : ""}`]
    ]));
};

export interface DiscountWriteOptions { data?: string; name?: string; code?: string; automatic?: boolean; percent?: string; amount?: string; freeShipping?: boolean; minSubtotal?: string; usageLimit?: string; startsAt?: string; endsAt?: string; enabled?: string }

const discountFlags = (opts: DiscountWriteOptions) => {
    const kinds = [opts.percent !== undefined, opts.amount !== undefined, !!opts.freeShipping].filter(Boolean).length;
    if (kinds > 1) throw fail("Pass only one of --percent, --amount and --free-shipping.");
    if (opts.code !== undefined && opts.automatic) throw fail("An automatic discount has no code: pass --code or --automatic, not both.");
    const out: Record<string, unknown> = {
        name: opts.name,
        code: opts.code === undefined ? (opts.automatic ? null : undefined) : opts.code === "none" ? null : opts.code,
        automatic: opts.automatic ? true : opts.code !== undefined && opts.code !== "none" ? false : undefined,
        minSubtotalMinor: opts.minSubtotal === undefined ? undefined : minorOf(opts.minSubtotal, "--min-subtotal", true),
        usageLimit: opts.usageLimit === undefined ? undefined : intOf(opts.usageLimit, "--usage-limit", { allowNone: true, min: 1 }),
        startsAt: opts.startsAt === undefined ? undefined : opts.startsAt === "none" ? null : opts.startsAt,
        endsAt: opts.endsAt === undefined ? undefined : opts.endsAt === "none" ? null : opts.endsAt,
        enabled: opts.enabled === undefined ? undefined : onOff(opts.enabled, "--enabled")
    };
    if (opts.percent !== undefined) Object.assign(out, { kind: "percent", value: intOf(opts.percent, "--percent", { min: 1, max: 100 }) });
    if (opts.amount !== undefined) Object.assign(out, { kind: "amount", value: minorOf(opts.amount, "--amount", false) });
    if (opts.freeShipping) Object.assign(out, { kind: "free_shipping", value: 0 });
    return out;
};

export const discountsCreate = async (ctx: Context, opts: DiscountWriteOptions) => {
    const body = await bodyFrom(ctx, opts.data, discountFlags(opts), "the discount");
    if (typeof body.name !== "string" || !body.name.trim()) throw fail("A discount needs a name: --name <name>.", "/name");
    if (body.kind === undefined) throw fail("Say what the discount gives: --percent <1-100>, --amount <minor> or --free-shipping.", "/kind");
    const { ref, client } = await teamProject(ctx, WHAT);
    const d = (await client.post<any>(`${base(ref)}/discounts`, { operationId: "createStoreDiscount", body })).data;
    ctx.output.success(d, () => `Added discount ${safeText(d.name, 60)} (${d.id})${d.code ? `, code ${safeText(d.code, 40)}` : ", automatic"}: ${d.status ?? "—"}.`);
};

export const discountsUpdate = async (ctx: Context, discount: string, opts: DiscountWriteOptions) => {
    discountId(discount);
    const body = await bodyFrom(ctx, opts.data, discountFlags(opts), "the changes");
    if (!Object.keys(body).length) throw fail("Nothing to change. Pass flags (--name, --code, --percent …) or --data <file>.");
    const { ref, client } = await teamProject(ctx, WHAT);
    const d = (await client.patch<any>(`${base(ref)}/discounts/${enc(discount)}`, { operationId: "updateStoreDiscount", body })).data;
    ctx.output.success(d, () => `Updated discount ${safeText(d.name, 60)} (${d.id}): ${d.status ?? "—"}.`);
};

export const discountsRm = async (ctx: Context, discount: string, opts: { yes?: boolean }) => {
    discountId(discount);
    const { ref, client } = await teamProject(ctx, WHAT);
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, `Delete discount ${discount}? Orders that used it keep their totals`, `perafly store discounts rm ${discount} --project ${ref} --yes`);
    await client.delete(`${base(ref)}/discounts/${enc(discount)}`, { operationId: "deleteStoreDiscount" });
    ctx.output.success({ id: discount, deleted: true }, () => `Deleted discount ${discount}.`);
};

/* ─── Müşteriler ─── */

const customerId = (raw: string) => idOf(raw, ["cus"], "customer");

export const customersLs = async (ctx: Context, opts: { query?: string; marketing?: boolean; sort?: string; limit?: string; offset?: string }) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.get<any>(`${base(ref)}/customers`, { operationId: "listStoreCustomers", query: { q: opts.query, marketing: opts.marketing ? true : undefined, sort: opts.sort, ...listQuery(opts) } })).data;
    const cur = currencyOf(r);
    ctx.output.success(r.data, () => (r.data.length
        ? table(r.data.map((c: any) => [c.id, safeText(c.name, 30), safeText(c.email, 40), String(c.orderCount ?? 0), money(c.totalSpentMinor ?? 0, cur), when(c.lastOrderAt)]), ["ID", "NAME", "EMAIL", "ORDERS", "SPENT", "LAST ORDER"]) + moreText(r, "customers")
        : "No customers yet. Customers appear with their first paid order."), pagination(r));
};

export const customersGet = async (ctx: Context, customer: string) => {
    customerId(customer);
    const { ref, client } = await teamProject(ctx, WHAT);
    const c = (await client.get<any>(`${base(ref)}/customers/${enc(customer)}`, { operationId: "getStoreCustomer" })).data;
    const cur = currencyOf(c);
    ctx.output.success(c, () => table([
        ["ID", c.id], ["Name", safeText(c.name, 80)], ["Email", safeText(c.email, 80)], ["Phone", safeText(c.phone, 40)],
        ["Orders", `${c.orderCount ?? 0}, ${money(c.totalSpentMinor ?? 0, cur)} spent, last ${when(c.lastOrderAt)}`],
        ["Marketing email", c.acceptsMarketing ? "yes" : "no"], ["Tags", (c.tags ?? []).map((t: string) => safeText(t, 30)).join(", ") || "—"], ["Note", safeText(c.note, 200)]
    ]));
};

export const customersUpdate = async (ctx: Context, customer: string, opts: { data?: string; name?: string; phone?: string; note?: string; tags?: string; marketing?: string }) => {
    customerId(customer);
    const body = await bodyFrom(ctx, opts.data, {
        name: opts.name,
        phone: opts.phone === undefined ? undefined : opts.phone === "none" ? null : opts.phone,
        note: opts.note === undefined ? undefined : opts.note === "none" ? null : opts.note,
        tags: csvList(opts.tags),
        acceptsMarketing: opts.marketing === undefined ? undefined : onOff(opts.marketing, "--marketing")
    }, "the changes");
    if (!Object.keys(body).length) throw fail("Nothing to change. Pass --name, --phone, --note, --tags, --marketing or --data <file>.");
    const { ref, client } = await teamProject(ctx, WHAT);
    const c = (await client.patch<any>(`${base(ref)}/customers/${enc(customer)}`, { operationId: "updateStoreCustomer", body })).data;
    ctx.output.success(c, () => `Updated customer ${safeText(c.name, 60)} (${c.id}).`);
};

/* ─── Siparişler ─── */

export interface OrderListOptions { query?: string; view?: string; status?: string; paymentStatus?: string; fulfillmentStatus?: string; method?: string; product?: string; customer?: string; from?: string; to?: string; attention?: boolean; sort?: string; limit?: string; offset?: string }

export const ordersLs = async (ctx: Context, opts: OrderListOptions) => {
    const query = {
        q: opts.query, view: opts.view, status: opts.status, paymentStatus: opts.paymentStatus, fulfillmentStatus: opts.fulfillmentStatus, method: opts.method,
        product: opts.product, customer: opts.customer, from: opts.from, to: opts.to, attention: opts.attention ? true : undefined, sort: opts.sort, ...listQuery(opts)
    };
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.get<any>(`${base(ref)}/orders`, { operationId: "listStoreOrders", query })).data;
    ctx.output.success(r.data, () => (r.data.length
        ? table(r.data.map((o: any) => [`#${o.number ?? "?"}`, o.id, when(o.createdAt), safeText(o.customer?.name ?? o.customer?.email, 30), money(o.totalMinor, o.currency ?? null), o.paymentStatus ?? "—", o.fulfillmentStatus ?? "—", o.needsAttention ? `! ${o.needsAttention}` : ""]), ["ORDER", "ID", "CREATED", "CUSTOMER", "TOTAL", "PAYMENT", "FULFILMENT", ""]) + moreText(r, "orders")
        : opts.view && opts.view !== "all" ? "No orders in this view." : "No paid orders. Unpaid ones: --view pending; abandoned: --view abandoned."), pagination(r));
};

const orderText = (o: any) => {
    const cur = o.currency ?? null;
    const lines = table((o.lines ?? []).map((l: any) => [l.id, safeText(l.title, 40) + (l.variantLabel ? ` (${safeText(l.variantLabel, 30)})` : ""), String(l.quantity), money(l.totalMinor, cur), `${l.fulfilledQuantity ?? 0} shipped`]), ["LINE", "ITEM", "QTY", "TOTAL", ""]);
    const fulfillments: any[] = Array.isArray(o.fulfillments) ? o.fulfillments : [];
    const refunds: any[] = Array.isArray(o.refunds) ? o.refunds : [];
    const addr = o.shippingAddress ? [o.shippingAddress.name, o.shippingAddress.line1, o.shippingAddress.line2, [o.shippingAddress.postalCode, o.shippingAddress.district, o.shippingAddress.city].filter(Boolean).join(" "), o.shippingAddress.country].filter(Boolean).map((s: string) => safeText(s, 60)).join(", ") : o.shipping?.method === "pickup" ? "pickup" : "—";
    return [
        table([
            ["Order", `#${o.number ?? "?"} (${o.id})`], ["Created", when(o.createdAt)], ["Status", `${o.status ?? "—"}; payment ${o.paymentStatus ?? "—"}; fulfilment ${o.fulfillmentStatus ?? "—"}`],
            ...(o.needsAttention ? [["Needs attention", o.needsAttention]] : []),
            ["Customer", `${safeText(o.customer?.name, 40)} <${safeText(o.customer?.email, 60)}>`], ["Ship to", addr],
            ["Total", `${money(o.totalMinor, cur)} (subtotal ${money(o.subtotalMinor, cur)}, discount ${money(o.discountMinor ?? 0, cur)}, shipping ${money(o.shippingMinor ?? 0, cur)}${o.taxMinor ? `, tax ${money(o.taxMinor, cur)}${o.taxIncluded === true ? " included" : o.taxIncluded === false ? " added" : ""}` : ""})`],
            ...(o.taxCountry ? [["Tax country", safeText(o.taxCountry, 2)]] : []),
            ...(o.refundedMinor || o.pendingRefundMinor ? [["Refunded", `${money(o.refundedMinor ?? 0, cur)}${o.pendingRefundMinor ? `, ${money(o.pendingRefundMinor, cur)} pending` : ""}`]] : []),
            ...(o.trackingNumber ? [["Tracking", `${safeText(o.carrier ?? "", 30)} ${safeText(o.trackingNumber, 40)}`.trim()]] : [])
        ]),
        "",
        lines,
        ...(fulfillments.length ? ["", table(fulfillments.map((f) => [safeText(f.id, 40), when(f.at), (f.lines ?? []).map((l: any) => `${safeText(l.line, 20)}=${l.quantity}`).join(", ") || "—", f.carrier ? safeText(f.carrier, 30) : "—", f.trackingNumber ? safeText(f.trackingNumber, 40) : "—"]), ["SHIPMENT", "AT", "LINES", "CARRIER", "TRACKING"])] : []),
        ...(refunds.length ? ["", table(refunds.map((r) => [safeText(r.id, 40), when(r.at), money(r.amountMinor, cur), r.status ?? "—", r.reason ? safeText(r.reason, 60) : ""]), ["REFUND", "AT", "AMOUNT", "STATUS", "REASON"])] : [])
    ].join("\n");
};

export const ordersGet = async (ctx: Context, order: string) => {
    orderId(order);
    const { ref, client } = await teamProject(ctx, WHAT);
    const o = (await client.get<any>(`${base(ref)}/orders/${enc(order)}/details`, { operationId: "getStoreOrderDetails" })).data;
    ctx.output.success(o, () => orderText(o));
};

export const fulfill = async (ctx: Context, order: string, opts: { line?: string[]; carrier?: string; trackingNumber?: string; trackingUrl?: string; notify?: boolean }) => {
    orderId(order);
    const body: Record<string, unknown> = { notify: opts.notify !== false };
    const lines = parseLines(opts.line, "--line");
    if (lines) body.lines = lines;
    if (opts.carrier) body.carrier = opts.carrier;
    if (opts.trackingNumber) body.trackingNumber = opts.trackingNumber;
    if (opts.trackingUrl) body.trackingUrl = opts.trackingUrl;
    const { ref, client } = await teamProject(ctx, WHAT);
    const o = (await client.post<any>(`${base(ref)}/orders/${enc(order)}/fulfill`, { operationId: "fulfillStoreOrder", body })).data;
    const partial = o.fulfillmentStatus === "partial";
    ctx.output.success(o, () => `Order #${o.number} is marked as ${partial ? "partly shipped" : "shipped"}${body.notify ? "; the customer was emailed" : ""}.`);
};

export const ordersCancel = async (ctx: Context, order: string, opts: { reason?: string; restock?: boolean; notify?: boolean; yes?: boolean }) => {
    orderId(order);
    if (opts.reason !== undefined && opts.reason.length > 500) throw fail("--reason is at most 500 characters.");
    const { ref, client } = await teamProject(ctx, WHAT);
    const now = (await client.get<any>(`${base(ref)}/orders/${enc(order)}/details`, { operationId: "getStoreOrderDetails" })).data;
    const paid = now?.paymentStatus === "paid" || now?.paymentStatus === "partially_refunded";
    // Önerilen komut (onay sorusunun ve 409/503'ün `recovery`'si, 403 iletisi) koşulan komutun kendisidir: bayrak düşerse
    // yineleyen kişi istemediği hâlde stoğu geri alır ya da müşteriye e-posta gönderir
    const retry = [
        `perafly store orders cancel ${order}`,
        ...(opts.reason !== undefined ? [`--reason ${shellArg(opts.reason)}`] : []),
        ...(opts.restock === false ? ["--no-restock"] : []),
        ...(opts.notify === false ? ["--no-notify"] : []),
        `--project ${ref}`,
        "--yes"
    ].join(" ");
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env },
        paid ? `Cancel paid order #${now.number}? ${money(now.refundableMinor ?? now.totalMinor, now.currency ?? null)} is refunded to the customer first` : `Cancel order #${now?.number ?? order}? Its payment page closes and the stock comes back`, retry);
    const body: Record<string, unknown> = { restock: opts.restock !== false, notify: opts.notify !== false };
    if (opts.reason !== undefined) body.reason = opts.reason;
    // Anahtar her iptalde gider: ödenmiş siparişte zorunludur, ödenmemişte zararsızdır ve yeniden denemeyi güvenli kılar
    const o = await client.post<any>(`${base(ref)}/orders/${enc(order)}/cancel`, { operationId: "cancelStoreOrder", body, idempotencyKey: newIdempotencyKey() })
        .then((r) => r.data, (error) => {
            if (paid && error instanceof CliError && error.status === 403) personOnly(error, "Cancelling a paid order", retry);
            needsPayments(error, ref);
            return paymentBusy(error, "The order is not cancelled: its payment page could not be closed, and a cancelled order must not stay payable.", retry);
        });
    ctx.output.success(o, () => `Cancelled order #${o.number}${paid ? `; the refund is ${o.refunds?.at?.(-1)?.status ?? "pending"} until Efespay confirms it` : ""}${body.notify ? "; the customer was emailed" : ""}.`);
};

export const ordersRefund = async (ctx: Context, order: string, opts: { amount?: string; reason?: string; restock?: string[]; notify?: boolean; yes?: boolean }) => {
    orderId(order);
    const body: Record<string, unknown> = { notify: opts.notify !== false };
    if (opts.amount !== undefined) {
        body.amountMinor = minorOf(opts.amount, "--amount", false);
        if (body.amountMinor === 0) throw fail("--amount is at least 1 (minor units).");
    }
    if (opts.reason !== undefined) {
        if (opts.reason.length > 500) throw fail("--reason is at most 500 characters.");
        body.reason = opts.reason;
    }
    const restock = parseLines(opts.restock, "--restock");
    if (restock) body.restock = restock;
    const { ref, client } = await teamProject(ctx, WHAT);
    // Önerilen komut koşulan komutun kendisidir (tutar, neden, stoğa dönen satırlar, e-posta): bkz. `ordersCancel`
    const retry = [
        `perafly store orders refund ${order}`,
        ...(opts.amount !== undefined ? [`--amount ${shellArg(opts.amount)}`] : []),
        ...(opts.reason !== undefined ? [`--reason ${shellArg(opts.reason)}`] : []),
        ...(opts.restock ?? []).map((line) => `--restock ${shellArg(line)}`),
        ...(opts.notify === false ? ["--no-notify"] : []),
        `--project ${ref}`,
        "--yes"
    ].join(" ");
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, `Refund ${opts.amount !== undefined ? `${opts.amount} (minor units)` : "everything that is left"} on order ${order} to the customer's card?`, retry);
    const o = await client.post<any>(`${base(ref)}/orders/${enc(order)}/refund`, { operationId: "refundStoreOrder", body, idempotencyKey: newIdempotencyKey() })
        .then((r) => r.data, (error) => {
            needsPayments(error, ref);
            return personOnly(error, "Refunding", retry);
        });
    const last = Array.isArray(o.refunds) ? o.refunds[o.refunds.length - 1] : null;
    ctx.output.success(o, () => `Refund of ${money(last?.amountMinor ?? null, o.currency ?? null)} on order #${o.number} is ${last?.status ?? "pending"}${last?.status === "pending" ? " until Efespay confirms it" : ""}.`);
};

export const ordersNote = async (ctx: Context, order: string, words: string[]) => {
    orderId(order);
    const text = words.join(" ").trim();
    if (!text) throw fail("Write the note after the order id.");
    if (text.length > 2000) throw fail("A note is at most 2,000 characters.");
    const { ref, client } = await teamProject(ctx, WHAT);
    const o = (await client.post<any>(`${base(ref)}/orders/${enc(order)}/notes`, { operationId: "addStoreOrderNote", body: { text } })).data;
    ctx.output.success(o, () => `Added a note to order #${o.number} (only the team sees it).`);
};

export const ordersExport = async (ctx: Context, opts: { out?: string; ids?: string; view?: string; from?: string; to?: string }) => {
    const ids = csvList(opts.ids);
    if (ids) for (const id of ids) orderId(id);
    const body = Object.fromEntries(Object.entries({ ids, view: opts.view, from: opts.from, to: opts.to }).filter(([, v]) => v !== undefined));
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.post<any>(`${base(ref)}/orders/export`, { operationId: "exportStoreOrders", body })).data;
    await writeExport(ctx, r, opts.out, "orders");
};
