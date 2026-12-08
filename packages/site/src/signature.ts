import type { HookEvent } from "./types";

/** Hooks older (or newer) than this many seconds are rejected */
export const SIGNATURE_TOLERANCE_SECONDS = 300;

const hexToBytes = (hex: string): Uint8Array<ArrayBuffer> => {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return bytes;
};

/**
 * Checks a change hook's `Perafly-Signature` header (`t=<unix seconds>,v1=<HMAC-SHA256(secret, "<t>.<raw body>")>`).
 * `body` must be the raw request text, not a re-serialized object. The comparison is constant-time (WebCrypto).
 */
export const verifySignature = async (
    secret: string, body: string, header: string | null | undefined, options: { tolerance?: number; now?: number } = {}
): Promise<boolean> => {
    if (!secret || typeof header !== "string" || typeof body !== "string") return false;
    const parts = new Map<string, string>();
    for (const part of header.split(",")) {
        const at = part.indexOf("=");
        if (at > 0) parts.set(part.slice(0, at).trim(), part.slice(at + 1).trim());
    }
    const t = Number(parts.get("t"));
    const v1 = parts.get("v1");
    const now = options.now ?? Math.floor(Date.now() / 1000);
    if (!Number.isInteger(t) || Math.abs(now - t) > (options.tolerance ?? SIGNATURE_TOLERANCE_SECONDS)) return false;
    if (!v1 || !/^[a-f0-9]{64}$/.test(v1)) return false;
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    return crypto.subtle.verify("HMAC", key, hexToBytes(v1), encoder.encode(`${t}.${body}`));
};

/** The hook's body as an event; `null` when it is not one */
export const parseHookEvent = <T = Record<string, unknown>>(body: string): HookEvent<T> | null => {
    try {
        const event = JSON.parse(body) as HookEvent<T> | null;
        return event && typeof event === "object" && typeof event.type === "string" && typeof event.collection === "string" && typeof event.record?.id === "string" ? event : null;
    } catch {
        return null;
    }
};
