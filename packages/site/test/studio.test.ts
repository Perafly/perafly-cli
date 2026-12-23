import { afterEach, describe, expect, test } from "vitest";
import { connectStudio } from "../src/index";
import { PeraflyBridge } from "../src/react";
import { studioOrigins } from "../src/studio";
import { cleanups } from "./stubs/react";

type Listener = (event: { source: unknown; origin: string; data: unknown }) => void;

/** A framed page: `window.parent` is another window; scripts added to the head are recorded */
const frame = (ancestorOrigins?: string[]) => {
    const listeners = new Set<Listener>();
    const posted: { message: unknown; target: string }[] = [];
    const scripts: { src: string; async: boolean; attributes: Record<string, string> }[] = [];
    const parent = { postMessage: (message: unknown, target: string) => posted.push({ message, target }) };
    const window = {
        parent,
        // Chromium and WebKit name the framing page's origin; Firefox has no `ancestorOrigins`
        ...(ancestorOrigins ? { location: { ancestorOrigins } } : {}),
        addEventListener: (_type: string, listener: Listener) => listeners.add(listener),
        removeEventListener: (_type: string, listener: Listener) => listeners.delete(listener)
    };
    const document = {
        querySelector: () => (scripts.length ? scripts[0] : null),
        createElement: () => {
            const attributes: Record<string, string> = {};
            return { src: "", async: false, attributes, setAttribute: (name: string, value: string) => (attributes[name] = value) };
        },
        head: { appendChild: (script: (typeof scripts)[number]) => scripts.push(script) }
    };
    Object.assign(globalThis, { window, document });
    const deliver = (origin: string, data: unknown, source: unknown = parent) => [...listeners].forEach((listener) => listener({ source, origin, data }));
    return { posted, scripts, listeners, deliver, parent };
};

afterEach(() => {
    Reflect.deleteProperty(globalThis, "window");
    Reflect.deleteProperty(globalThis, "document");
    cleanups.length = 0;
});

describe("studioOrigins", () => {
    test("https anywhere, http only on localhost; anything else is dropped", () => {
        expect(studioOrigins(undefined)).toEqual(["https://perafly.com"]);
        expect(studioOrigins("https://studio.example.com/some/path")).toEqual(["https://studio.example.com"]);
        expect(studioOrigins(["http://localhost:5281", "http://127.0.0.1:5281/", "http://localhost:5281"])).toEqual(["http://localhost:5281", "http://127.0.0.1:5281"]);
        expect(studioOrigins(["http://evil.example", "javascript:alert(1)", "not a url", "*", ""])).toEqual([]);
    });
});

describe("connectStudio", () => {
    test("does nothing on the server and outside a frame", () => {
        expect(connectStudio()).toBeTypeOf("function");
        const self: Record<string, unknown> = { addEventListener: () => expect.unreachable(), removeEventListener: () => undefined };
        self.parent = self;
        Object.assign(globalThis, { window: self, document: {} });
        connectStudio()();
    });

    test("announces itself only to the allowed origin and loads the bridge from it after the answer", () => {
        const page = frame();
        const stop = connectStudio();
        expect(page.posted).toEqual([{ message: { type: "pf:hello", v: 1 }, target: "https://perafly.com" }]);
        page.deliver("https://perafly.com", { type: "pf:init", v: 1 });
        expect(page.scripts).toHaveLength(1);
        expect(page.scripts[0]).toMatchObject({ src: "https://perafly.com/studio/bridge.js", async: true, attributes: { "data-pf-bridge": "" } });
        // One bridge per page, and the loader stops listening once it has loaded it
        expect(page.listeners.size).toBe(0);
        stop();
    });

    test("a parent the browser names is addressed only when it is an allowed origin", () => {
        // The site's own panel frames its pages: nothing is sent, so the browser has no undelivered message to report
        const own = frame(["http://localhost:3000"]);
        connectStudio({ studioOrigin: ["https://perafly.com", "http://localhost:5281"] });
        expect(own.posted).toEqual([]);
        expect(own.listeners.size).toBe(1);
        Reflect.deleteProperty(globalThis, "window");
        Reflect.deleteProperty(globalThis, "document");

        const studio = frame(["http://localhost:5281"]);
        connectStudio({ studioOrigin: ["https://perafly.com", "http://localhost:5281"] });
        expect(studio.posted).toEqual([{ message: { type: "pf:hello", v: 1 }, target: "http://localhost:5281" }]);
        studio.deliver("http://localhost:5281", { type: "pf:init", v: 1 });
        expect(studio.scripts).toHaveLength(1);
    });

    test("ignores another origin, another window, another message and another protocol version", () => {
        const page = frame();
        connectStudio({ studioOrigin: "http://localhost:5281" });
        expect(page.posted[0]!.target).toBe("http://localhost:5281");
        page.deliver("https://evil.example", { type: "pf:init", v: 1 });
        page.deliver("https://perafly.com", { type: "pf:init", v: 1 });
        page.deliver("http://localhost:5281", { type: "pf:init", v: 1 }, { postMessage: () => undefined });
        page.deliver("http://localhost:5281", { type: "pf:patch", v: 1 });
        page.deliver("http://localhost:5281", { type: "pf:init", v: 2 });
        page.deliver("http://localhost:5281", null);
        page.deliver("http://localhost:5281", "pf:init");
        expect(page.scripts).toHaveLength(0);
        page.deliver("http://localhost:5281", { type: "pf:init", v: 1 });
        expect(page.scripts.map((s) => s.src)).toEqual(["http://localhost:5281/studio/bridge.js"]);
    });

    test("an origin that is not allowed to edit never gets a listener", () => {
        const page = frame();
        connectStudio({ studioOrigin: "http://evil.example" });
        expect(page.posted).toHaveLength(0);
        expect(page.listeners.size).toBe(0);
    });

    test("a second loader on the same page does not add a second bridge", () => {
        const page = frame();
        connectStudio();
        connectStudio();
        page.deliver("https://perafly.com", { type: "pf:init", v: 1 });
        expect(page.scripts).toHaveLength(1);
    });
});

describe("<PeraflyBridge />", () => {
    test("renders nothing and connects with the given origins", () => {
        const page = frame();
        expect(PeraflyBridge({ studioOrigin: ["https://perafly.com", "http://localhost:5281"] })).toBeNull();
        expect(page.posted.map((p) => p.target)).toEqual(["https://perafly.com", "http://localhost:5281"]);
        expect(cleanups).toHaveLength(1);
        cleanups[0]!();
        expect(page.listeners.size).toBe(0);
    });

    test("no prop means perafly.com", () => {
        const page = frame();
        PeraflyBridge({});
        expect(page.posted.map((p) => p.target)).toEqual(["https://perafly.com"]);
    });
});
