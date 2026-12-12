/*
 * `@site/chrome`: sitenin, paketin çizdiği sayfalarda görünen parçaları (sunucu bileşenleri). Yalnız sayfa
 * düzenleyicisi (tuval, Sayfalar ekranının önizlemesi) ve düzenleyiciyle kurulan sayfalar kullanır.
 *
 * Başlangıç hâlinde kodda üst ve alt bilgi yok (ikisi de `null` çizer), yapısal veri yok; önizleme blokları sitenin
 * çerçevesi olmadan çizer. Site kendi üst ve alt bilgisini yazınca buraya bağlar:
 * node_modules/@perafly/admin/docs/adapters.md (`@site/chrome`), docs/site-guide.md.
 */
import type { ReactNode } from "react";
import type { Block } from "@perafly/admin/core/types";
import { texts } from "@perafly/admin/i18n";
import { Motion } from "@perafly/admin/react/Motion";
import { Blocks, hasMotion } from "@perafly/admin/react/render";
import type { SiteData } from "./data";

/* Panelde görünen metinler panelin dilindedir (`ADMIN.lang`, ./config.ts) */
const T = texts({
    tr: { noPreview: "Bu sayfa bulunamadı. Soldaki listeden başka bir sayfa seçin." },
    en: { noPreview: "This page wasn't found. Choose another page from the list on the left." },
});

/** Koddaki üst bilgi: yok */
export function SiteHeader() {
    return null;
}

/** Koddaki alt bilgi (alt bilginin belgesi kaydedilmemişse çizilir): yok */
export function CodeFooter() {
    return null;
}

/** Yapısal verinin ögesi; metin boşsa hiçbir şey çizmez */
export function JsonLd({ json }: { json: string }) {
    if (!json) return null;
    // `<` kaçırılır: metin `</script>` taşısa da ögenin dışına çıkamaz
    return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json.replace(/</g, "\\u003c") }} />;
}

/** Sayfalar ekranındaki önizlemenin sayfa çerçevesi: etkileşimsiz, yalnız kaydırılır */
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

/** Önizlemesi olmayan sayfanın yerine */
export function NoPreview() {
    return (
        <main>
            <p>{T.noPreview}</p>
        </main>
    );
}
