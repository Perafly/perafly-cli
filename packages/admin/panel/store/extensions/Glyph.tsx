/*
 * Uzantıların yuvarlak simgeleri: kartta, ayrıntı sayfasında ve satış araçlarında. Çizimler bizimdir ve panelin simge
 * dilindedir (../../../editor/icons.tsx: 24'lük ızgara, 1.8 kalınlık, yuvarlak uçlar, `currentColor`); hiçbir markanın
 * logosu değildir. Uzantının `icon` adı ya da kısa adı bir çizim seçer; tanınmazsa ad panelin simge setindeyse o,
 * değilse genel bir parça çizimi kullanılır. Süstür: anlamı yanındaki ad taşır.
 */
import type { CSSProperties } from "react";
import { PATHS } from "../../../editor/iconPaths";

const DRAWINGS: Record<string, string> = {
    // Konuşma balonu ve içinde küçük bir yıldız: siteye bağlanan asistan
    assistant: "M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-4.5 3.5V17H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM12 7.5c.35 1.9 1.1 2.65 3 3-1.9.35-2.65 1.1-3 3-.35-1.9-1.1-2.65-3-3 1.9-.35 2.65-1.1 3-3z",
    // Bir noktadan iki noktaya giden oklar: olayların başka bir adrese gönderilmesi
    webhooks: "M6.5 9.5a2.5 2.5 0 1 0 0-.01M17.5 5.5a2.5 2.5 0 1 0 0-.01M17.5 18.5a2.5 2.5 0 1 0 0-.01M9 8.4l6-2.3M9 10.6l6 6.3M13.5 4.5l1.7 1.6-1.9 1.4M13.2 16.4l1.9.8-.3 2",
    // Etiket ve yayın dalgaları: ürünlerin dışarıya akan listesi
    feed: "M3 9h6l8 8-4.5 4.5L3 12zM6.5 12.5h.01M13 3a8 8 0 0 1 8 8M13 7a4 4 0 0 1 4 4",
    // Kâğıt ve üstünde çubuklar: dönemsel rapor
    report: "M6 3h9l4 4v14H6zM15 3v4h4M9 17v-3M12 17v-6M15 17v-4",
    // Genel: iki parçalı yapboz kutusu
    extension: "M4 9h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H4zM12 9V5h8v8h-4",
};

const ALIASES: Record<string, string> = {
    "product-feed": "feed",
    "order-report": "report",
    webhook: "webhooks",
    hooks: "webhooks",
    mcp: "assistant",
};

/** Simgenin çizimi: önce uzantının simge adı, sonra kısa adı; tanınmazsa panelin simgesi ya da genel çizim */
export const glyphPath = (icon: string | null | undefined, slug?: string): string => {
    for (const key of [icon, slug]) {
        if (!key) continue;
        const name = ALIASES[key] ?? key;
        if (Object.prototype.hasOwnProperty.call(DRAWINGS, name)) return DRAWINGS[name];
    }
    if (icon && Object.prototype.hasOwnProperty.call(PATHS, icon)) return PATHS[icon as keyof typeof PATHS];
    return DRAWINGS.extension;
};

export function ExtensionGlyph({ icon, slug, size = 44 }: { icon?: string | null; slug?: string; size?: number }) {
    const inner = Math.round(size * 0.5);
    return (
        <span className="pfd-glyph" style={{ "--pfd-glyph": `${size}px` } as CSSProperties} aria-hidden="true">
            <svg viewBox="0 0 24 24" width={inner} height={inner} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" focusable="false">
                <path d={glyphPath(icon, slug)} />
            </svg>
        </span>
    );
}
