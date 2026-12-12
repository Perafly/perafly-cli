/**
 * Mağaza komutları (backend docs/API.md §24): kurulum, ayarlar, site sahibinin Efespay anahtarı, kargo.
 *
 *   perafly store setup                         ürün, sipariş, indirim ve müşteri koleksiyonlarını açar (olana dokunmaz)
 *   perafly store settings [--currency …]       ayarları gösterir ya da değiştirir
 *   perafly store payments connect              Efespay gizli anahtarı stdin'den ya da gizli sorudan; argümanda değil
 *   perafly store payments disconnect           webhook ucunu kaldırır, anahtarı unutur (onay ister)
 *   perafly store fulfill <order>               ödenmiş siparişi kargoya verir, müşteriye yazar
 *
 * GÜVENLİK: Efespay anahtarı yalnız stdin'den okunur, hiçbir çıktıya yazılmaz; sunucu da yanıtta yalnız son dört
 * karakteri döner. Sipariş ucu (`store/checkout`) ve sipariş görünümü sitenin tarayıcısınındır: komutları yoktur.
 */
import { readSecretFromStdin } from "../auth/token.js";
import { CliError } from "../errors.js";
import type { Context } from "../context.js";
import { requireConfirmation, table } from "../output/index.js";
import { enc, safeText, teamProject } from "./shared.js";

const WHAT = "Stores";
const base = (ref: string) => `/v1/projects/${enc(ref)}/store`;

const money = (minor: number | null | undefined, currency: string) => {
    if (minor === null || minor === undefined) return "—";
    try {
        return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(minor / 100);
    } catch {
        return `${(minor / 100).toFixed(2)} ${currency}`;
    }
};

const settingsText = (s: any) => table([
    ["Currency", s.currency],
    ["Shipping", `${money(s.shipping?.flatMinor ?? 0, s.currency)} per order${s.shipping?.freeAboveMinor !== null && s.shipping?.freeAboveMinor !== undefined ? `, free from ${money(s.shipping.freeAboveMinor, s.currency)}` : ""}`],
    ["Order emails", s.orderEmail ? safeText(s.orderEmail, 120) : "the team owner"],
    ["Return paths", `${safeText(s.successPath, 120)} (paid), ${safeText(s.cancelPath, 120)} (cancelled)`],
    ["Payments", s.payments?.connected ? `Efespay, ${s.payments.mode ?? "?"} key …${s.payments.keyLast4 ?? ""}` : "not connected: perafly store payments connect"]
]);

/** Kuruş: tamsayı ve negatif değil; `none` yalnız izinliyse null */
const minorOf = (raw: string, flag: string, allowNone: boolean): number | null => {
    if (allowNone && raw === "none") return null;
    if (!/^\d{1,10}$/.test(raw)) throw new CliError("validation_error", `${flag} takes an amount in minor units (kuruş, cents)${allowNone ? " or none" : ""}.`, { exitCode: 2 });
    return Number(raw);
};

export const setup = async (ctx: Context) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    const r = (await client.post<any>(`${base(ref)}/setup`, { operationId: "setupStore" })).data;
    ctx.output.success(r, () => [
        r.created.length ? `Created ${r.created.join(", ")}.` : "The store collections already exist.",
        r.existing.length && r.created.length ? `Already there: ${r.existing.join(", ")}.` : "",
        "Next: perafly store payments connect"
    ].filter(Boolean).join("\n"));
};

export const settings = async (ctx: Context, opts: { currency?: string; shipping?: string; freeAbove?: string; orderEmail?: string; successPath?: string; cancelPath?: string }) => {
    const changes: Record<string, unknown> = {};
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
    if (!secretKey) throw new CliError("validation_error", "No key. Pipe it on stdin or type it at the prompt.", { exitCode: 2 });
    const s = (await client.put<any>(`${base(ref)}/payments/efespay`, { operationId: "connectStoreEfespay", body: { secretKey } })).data;
    ctx.output.success(s, () => `Connected Efespay (${s.payments?.mode ?? "?"} key …${s.payments?.keyLast4 ?? ""}). Payments go to the site owner's account; the key is stored encrypted and never shown again.\n\n${settingsText(s)}`);
};

export const paymentsDisconnect = async (ctx: Context, opts: { yes?: boolean }) => {
    const { ref, client } = await teamProject(ctx, WHAT);
    await requireConfirmation(ctx.output, { yes: opts.yes, env: ctx.env }, "Disconnect Efespay? The store stops taking orders until a key is connected again", `perafly store payments disconnect --project ${ref} --yes`);
    await client.delete(`${base(ref)}/payments/efespay`, { operationId: "disconnectStoreEfespay" });
    ctx.output.success({ disconnected: true }, () => "Disconnected Efespay. New orders are refused until a key is connected again.");
};

export const fulfill = async (ctx: Context, order: string, opts: { carrier?: string; trackingNumber?: string; trackingUrl?: string; notify?: boolean }) => {
    if (!/^rec_[0-9a-z]+$/i.test(order)) throw new CliError("validation_error", "Pass the order's record id (rec_…).", { exitCode: 2 });
    const { ref, client } = await teamProject(ctx, WHAT);
    const body: Record<string, unknown> = { notify: opts.notify !== false };
    if (opts.carrier) body.carrier = opts.carrier;
    if (opts.trackingNumber) body.trackingNumber = opts.trackingNumber;
    if (opts.trackingUrl) body.trackingUrl = opts.trackingUrl;
    const o = (await client.post<any>(`${base(ref)}/orders/${enc(order)}/fulfill`, { operationId: "fulfillStoreOrder", body })).data;
    ctx.output.success(o, () => `Order #${o.number} is marked as shipped${body.notify ? "; the customer was emailed" : ""}.`);
};
