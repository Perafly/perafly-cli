/* In-memory stand-in for `next/headers` (vitest.config.ts aliases it): a cookie jar and Draft Mode */

export interface StubCookie {
    name: string;
    value: string;
    [attribute: string]: unknown;
}

export const state = {
    draft: false,
    /** `draftMode()` throws, as it does outside a request */
    outsideRequest: false,
    jar: new Map<string, StubCookie>(),
    /** Every `set`, in order */
    sets: [] as StubCookie[],
    cookieReads: 0
};

export const reset = (): void => {
    state.draft = false;
    state.outsideRequest = false;
    state.jar.clear();
    state.sets = [];
    state.cookieReads = 0;
};

export const cookies = async () => {
    state.cookieReads += 1;
    return {
        get: (name: string) => state.jar.get(name),
        set: (cookie: StubCookie) => {
            state.sets.push(cookie);
            state.jar.set(cookie.name, cookie);
        }
    };
};

export const draftMode = async () => {
    if (state.outsideRequest) throw new Error("`draftMode` was called outside a request scope");
    return {
        get isEnabled() {
            return state.draft;
        },
        enable() {
            state.draft = true;
            state.jar.set("__prerender_bypass", { name: "__prerender_bypass", value: "bypass-id", sameSite: "none", secure: true });
        },
        disable() {
            state.draft = false;
            state.jar.set("__prerender_bypass", { name: "__prerender_bypass", value: "", expires: new Date(0) });
        }
    };
};
