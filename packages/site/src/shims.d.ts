/*
 * Build-time stand-ins for the two peer dependencies. Only what this package calls is declared; the signatures follow
 * Next.js 14–16 and React 18–19. Nothing here is shipped: the published types mention neither module.
 */

declare module "next/cache" {
    /** Next.js 16 takes a cache-life profile; earlier versions ignore the second argument */
    export function revalidateTag(tag: string, profile?: string | { expire?: number }): void;
    export function revalidatePath(path: string, type?: "layout" | "page"): void;
}

declare module "next/headers" {
    interface CookieInit {
        name: string;
        value: string;
        httpOnly?: boolean;
        secure?: boolean;
        sameSite?: "lax" | "strict" | "none";
        partitioned?: boolean;
        path?: string;
        expires?: Date;
    }
    interface CookieJar {
        get(name: string): { name: string; value: string } | undefined;
        set(cookie: CookieInit): unknown;
    }
    export function cookies(): Promise<CookieJar>;
    export function draftMode(): Promise<{ readonly isEnabled: boolean; enable(): void; disable(): void }>;
}

declare module "react" {
    export function useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
    export function useState<S>(initial: S | (() => S)): [S, (next: S | ((previous: S) => S)) => void];
}
