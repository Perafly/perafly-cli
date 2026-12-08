export interface Call {
    url: URL;
    method: string;
    headers: Headers;
    body: unknown;
    init: RequestInit & { next?: unknown };
}

export interface Reply {
    status?: number;
    body?: unknown;
    /** Raw text instead of JSON */
    text?: string;
    headers?: Record<string, string>;
}

/** A `fetch` that answers from a queue (the last answer repeats) and records every call */
export const fakeFetch = (...replies: (Reply | ((call: Call) => Reply))[]) => {
    const calls: Call[] = [];
    const fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
        const raw = init.body;
        const call: Call = {
            url: new URL(String(input)),
            method: init.method || "GET",
            headers: new Headers(init.headers),
            body: typeof raw === "string" ? JSON.parse(raw) : raw,
            init
        };
        calls.push(call);
        const next = replies[Math.min(calls.length - 1, replies.length - 1)] ?? {};
        const reply = typeof next === "function" ? next(call) : next;
        const status = reply.status ?? 200;
        const text = reply.text ?? (reply.body === undefined ? "" : JSON.stringify(reply.body));
        return new Response(status === 204 ? null : text, { status, headers: reply.headers });
    }) as typeof globalThis.fetch;
    return { fetch, calls };
};

export const problem = (status: number, code: string, extra: Record<string, unknown> = {}): Reply => ({
    status, body: { type: `https://perafly.com/docs/errors/${code}`, title: code, status, code, requestId: "req_test", ...extra }
});

const hex = (bytes: ArrayBuffer): string => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** The header Perafly sends: `t=<unix>,v1=<HMAC-SHA256(secret, "<t>.<body>")>` */
export const sign = async (secret: string, body: string, t: number): Promise<string> => {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return `t=${t},v1=${hex(await crypto.subtle.sign("HMAC", key, encoder.encode(`${t}.${body}`)))}`;
};
