/*
 * `@site/text`: how formatted text looks on this site (server and browser). The page editor's in-place writing builds
 * text with these classes; with the panel alone they are not used.
 *
 * The classes are the package's own (@perafly/admin/react/text.css); there is no link class and no text variable.
 * Reference: node_modules/@perafly/admin/docs/adapters.md (`@site/text`).
 */
import type { SiteText } from "@perafly/admin/contract";

/** The class of a link inside text: none (the browser's link style) */
export const LINK = "";

/** The classes of a text block's paragraph styles */
export const PARA_CLASS: SiteText["PARA_CLASS"] = {
    h1: "pf-th",
    h2: "pf-th",
    h3: "pf-th",
    h4: "pf-th",
    p1: "pf-p1",
    p2: "",
    p3: "pf-p3",
    mono: "pf-mono",
    quote: "pf-quote",
    ul: "",
    ol: "",
};

/** Variables text may use (`{phone}`): none */
export const VARIABLES: SiteText["VARIABLES"] = [];

/** The variables' values on this site: none */
export const siteVars: SiteText["siteVars"] = () => ({});
