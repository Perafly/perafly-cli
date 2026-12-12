import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SitePreview } from "../../editor/pages/SitePreview";
import { Empty } from "../../editor/shell/ui";
import { loadPages, pickPage, toSummary, type PageQuery } from "../../pages/admin";
import { builderEnabled } from "../../pages/enabled";
import { requireSession } from "../../panel/lib/session";
import { texts } from "../../i18n";
import "../../panel/shell/website.css";

const T = texts({
    tr: { title: "Web sitesi", empty: "Gösterilecek sayfa yok", emptyText: "Sitenin kodunda ya da Perafly'da kayıtlı bir sayfa bulunamadı." },
    en: { title: "Website", empty: "No page to show", emptyText: "No page was found in the site's code or saved in Perafly." },
});

export const metadata: Metadata = { title: T.title };

/*
 * Panelin "Web sitesi" sayfası: kenar çubuğu yerinde durur, ana alanın tamamı sitenin önizlemesidir (üstünde "Düzenle",
 * sayfanın adı ve durumu, cihaz seçici, stiller, sitede aç: ../../editor/pages/SitePreview.tsx). Gösterilen sayfa
 * adrestedir (`?path=…` ya da `?id=…`, verilmezse ana sayfa); sayfa Sayfalar ekranında seçilir, burada seçici yoktur.
 * Sayfa düzenleyicisi kapalıysa (`SITE_BUILDER=off`) bu sayfa da yoktur.
 */
export default async function WebsitePage({ searchParams }: { searchParams: Promise<PageQuery> }) {
    if (!builderEnabled()) notFound();
    await requireSession();
    const [all, query] = await Promise.all([loadPages(), searchParams]);
    const pages = all.pages.map(toSummary);
    const picked = pickPage(all.pages, query);
    const current = (picked ? pages.find((page) => page.path === picked.path) : undefined) ?? pages[0];
    return (
        // `pfa-bleed`: çerçevenin kenar boşluğu bu sayfada yoktur (../../panel/shell/shell.css)
        <div className="pfa-bleed pfa-website">
            {/* Görünen bir başlık yoktur (ana alanın tamamı önizlemedir); sayfanın adı ekran okuyucu içindir */}
            <h1 className="pfa-sr">{T.title}</h1>
            {current ? (
                <SitePreview
                    current={{ builtin: current.builtin, path: current.path, recordId: current.recordId, name: current.name, status: current.status, updatedAt: current.updatedAt }}
                    styles={all.styles}
                    stamp={JSON.stringify(all.nav)}
                />
            ) : (
                <div className="pfa-website-none">
                    <Empty icon="page" title={T.empty} text={T.emptyText} />
                </div>
            )}
        </div>
    );
}
