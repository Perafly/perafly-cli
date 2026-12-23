/*
 * The site's side of Studio's visual editing. Nothing here edits anything: it answers one question ("is the page
 * framed by Studio?") and, if so, loads Studio's bridge script from Studio's own origin. The bridge reads the
 * `data-pf` attributes and talks to Studio with `postMessage`; the page never holds a token.
 */

export const DEFAULT_STUDIO_ORIGIN = "https://perafly.com";
export const BRIDGE_PATH = "/studio/bridge.js";
export const PROTOCOL_VERSION = 1;

export interface StudioOptions {
    /** Origin(s) allowed to edit this site. Default `https://perafly.com`. Plain `http:` is accepted for localhost only */
    studioOrigin?: string | string[] | undefined;
}

const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Normalized origins; anything that is not `https:` (or `http:` on localhost) is dropped */
export const studioOrigins = (input: string | string[] | undefined): string[] => {
    const out: string[] = [];
    for (const value of input === undefined ? [DEFAULT_STUDIO_ORIGIN] : Array.isArray(input) ? input : [input]) {
        try {
            const url = new URL(value);
            if (url.protocol === "https:" || (url.protocol === "http:" && LOCAL.has(url.hostname))) out.push(url.origin);
        } catch {
            // Not an address: ignored
        }
    }
    return [...new Set(out)];
};

/**
 * Call once in the browser (React: render `<PeraflyBridge />` instead). Outside a frame it does nothing. Inside one it
 * announces the page to the allowed origin(s) and loads the bridge only after that same origin, as the framing
 * window, answers. Returns a function that stops listening.
 */
export const connectStudio = (options: StudioOptions = {}): (() => void) => {
    if (typeof window === "undefined" || window.parent === window) return () => undefined;
    const origins = studioOrigins(options.studioOrigin);
    if (!origins.length) return () => undefined;
    const onMessage = (event: MessageEvent) => {
        if (event.source !== window.parent || !origins.includes(event.origin)) return;
        const data = event.data as { type?: unknown; v?: unknown } | null;
        if (!data || data.type !== "pf:init" || data.v !== PROTOCOL_VERSION) return;
        window.removeEventListener("message", onMessage);
        if (document.querySelector("script[data-pf-bridge]")) return;
        const script = document.createElement("script");
        script.src = event.origin + BRIDGE_PATH;
        script.async = true;
        script.setAttribute("data-pf-bridge", "");
        document.head.appendChild(script);
    };
    window.addEventListener("message", onMessage);
    // A message is delivered only if the parent really has that origin; any other parent hears nothing. Where the
    // browser names the parent's origin (`ancestorOrigins`: not in Firefox), a parent that is not Studio is not even
    // addressed: the site's own panel frames its pages too, and each undelivered message is a console warning there.
    const parent = (window.location as { ancestorOrigins?: { 0?: string } } | undefined)?.ancestorOrigins?.[0];
    for (const origin of origins) if (!parent || parent === origin) window.parent.postMessage({ type: "pf:hello", v: PROTOCOL_VERSION }, origin);
    return () => window.removeEventListener("message", onMessage);
};
