/*
 * `@site/chrome`: the parts of the site that appear on pages the package draws (server components). Only the page
 * editor (its canvas and the preview on its Pages screen) and the pages built with it use them.
 *
 * No header or footer in code (both draw `null`) and no structured data; the preview draws blocks without the site's
 * frame. Reference: node_modules/@perafly/admin/docs/adapters.md (`@site/chrome`), docs/site-guide.md.
 */
import type { ReactNode } from "react";
import type { Block } from "@perafly/admin/core/types";
import { texts } from "@perafly/admin/i18n";
import { Motion } from "@perafly/admin/react/Motion";
import { Blocks, hasMotion } from "@perafly/admin/react/render";
import type { SiteData } from "./data";

/* Text shown in the panel is in the panel's language (`ADMIN.lang`, ./config.ts) */
const T = texts({
    tr: { noPreview: "Bu sayfa bulunamadı. Soldaki listeden başka bir sayfa seçin." },
    en: { noPreview: "This page wasn't found. Choose another page from the list on the left." },
});

/** The header in code: none */
export function SiteHeader() {
    return null;
}

/** The footer in code (drawn while the footer's document was never saved): none */
export function CodeFooter() {
    return null;
}

/** A structured data element; draws nothing for an empty string */
export function JsonLd({ json }: { json: string }) {
    if (!json) return null;
    // `<` is escaped: even text containing `</script>` cannot leave the element
    return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json.replace(/</g, "\\u003c") }} />;
}

/** The page frame of the preview on the Pages screen: not interactive, it only scrolls */
export function PagePreview({ blocks, data, header, footer }: { blocks: readonly Block[]; data: SiteData; header: ReactNode; footer: ReactNode }) {
    return (
        <>
            <div inert style={{ display: "contents" }}>
                {header}
                <main>
                    <Blocks blocks={blocks} data={data} />
                </main>
                {footer}
            </div>
            {hasMotion(blocks) ? <Motion /> : null}
        </>
    );
}

/** Stands in for a page that has no preview */
export function NoPreview() {
    return (
        <main>
            <p>{T.noPreview}</p>
        </main>
    );
}
