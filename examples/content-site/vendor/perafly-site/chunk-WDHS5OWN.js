// src/studio.ts
var DEFAULT_STUDIO_ORIGIN = "https://perafly.com";
var BRIDGE_PATH = "/studio/bridge.js";
var PROTOCOL_VERSION = 1;
var LOCAL = /* @__PURE__ */ new Set(["localhost", "127.0.0.1", "[::1]"]);
var studioOrigins = (input) => {
  const out = [];
  for (const value of input === void 0 ? [DEFAULT_STUDIO_ORIGIN] : Array.isArray(input) ? input : [input]) {
    try {
      const url = new URL(value);
      if (url.protocol === "https:" || url.protocol === "http:" && LOCAL.has(url.hostname)) out.push(url.origin);
    } catch {
    }
  }
  return [...new Set(out)];
};
var connectStudio = (options = {}) => {
  if (typeof window === "undefined" || window.parent === window) return () => void 0;
  const origins = studioOrigins(options.studioOrigin);
  if (!origins.length) return () => void 0;
  const onMessage = (event) => {
    if (event.source !== window.parent || !origins.includes(event.origin)) return;
    const data = event.data;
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
  for (const origin of origins) window.parent.postMessage({ type: "pf:hello", v: PROTOCOL_VERSION }, origin);
  return () => window.removeEventListener("message", onMessage);
};

export {
  DEFAULT_STUDIO_ORIGIN,
  connectStudio
};
