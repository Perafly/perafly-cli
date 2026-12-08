declare const DEFAULT_STUDIO_ORIGIN = "https://perafly.com";
interface StudioOptions {
    /** Origin(s) allowed to edit this site. Default `https://perafly.com`. Plain `http:` is accepted for localhost only */
    studioOrigin?: string | string[] | undefined;
}
/**
 * Call once in the browser (React: render `<PeraflyBridge />` instead). Outside a frame it does nothing. Inside one it
 * announces the page to the allowed origin(s) and loads the bridge only after that same origin, as the framing
 * window, answers. Returns a function that stops listening.
 */
declare const connectStudio: (options?: StudioOptions) => (() => void);

export { DEFAULT_STUDIO_ORIGIN as D, type StudioOptions as S, connectStudio as c };
