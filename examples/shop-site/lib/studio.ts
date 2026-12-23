/*
 * Who may frame this site and edit it visually.
 *
 * Perafly Studio shows the site in a frame. Two places have to agree on its origin: the `frame-ancestors` header
 * (next.config.ts), which lets the browser put the page in that frame, and the edit bridge loader
 * (app/(site)/layout.tsx), which talks only to an allowed origin. Both read this list.
 *
 * This file has no imports on purpose: next.config.ts loads it before the app's path aliases exist.
 */

const STUDIO = "https://perafly.com";

/**
 * `https://perafly.com`, plus the origins in `STUDIO_ORIGIN` (space or comma separated) for a Studio that runs
 * somewhere else. Anything that is not an http(s) origin is dropped.
 */
export const studioOrigins = (): string[] => {
    const extra = (process.env.STUDIO_ORIGIN || "").split(/[\s,]+/).flatMap((value) => {
        try {
            const url = new URL(value);
            return url.protocol === "https:" || url.protocol === "http:" ? [url.origin] : [];
        } catch {
            return [];
        }
    });
    return [...new Set([STUDIO, ...extra])];
};
