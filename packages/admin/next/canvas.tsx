import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Canvas } from "../editor/canvas/Canvas";
import { UI_FONT_CSS } from "../editor/font";
import { SiteFooter } from "../pages/FooterDoc";
import { NoPreview, PagePreview, SiteHeader } from "@site/chrome";
import { loadPages, pickPage, type PageQuery } from "../pages/admin";
import { builderEnabled } from "../pages/enabled";
import { getSiteChrome, withChrome, withFooterSource } from "../pages/site";
import { ThemeStyle } from "../react/ThemeStyle";
import { SiteContentProvider } from "@site/client";
import { requireSession } from "../panel/lib/session";
import { getClientData, getSiteSource } from "@site/server";
import { siteData, socialLinks } from "@site/data";
import { texts } from "../i18n";

const T = texts({ tr: { title: "Sayfa tuvali" }, en: { title: "Page canvas" } });

export const metadata: Metadata = { title: T.title, robots: { index: false, follow: false } };

/*
 * Sayfa düzenleyicisinin tuvali. Düzenleyici (/admin/pages/edit) ve Sayfalar ekranı (/admin/pages) bu sayfayı kendi
 * içlerinde bir çerçevede açar; çerçeveye yalnız sitenin kendisi alabilir (next.config.ts). İki hâli vardır:
 *
 *   /admin/canvas                    düzenleme: sayfa hangi belgenin düzenlendiğini bilmez, belgeyi ve site stillerini
 *                                    tarayıcıda, düzenleyicinin deposundan alır (../editor/bridge.ts)
 *   /admin/canvas?view=1&path=/x     önizleme: sayfayı (taslak hâliyle) ve kayıtlı site stillerini sunucu çizer;
 *   /admin/canvas?view=1&id=<kayıt>  etkileşimsizdir
 *
 * İkisinde de sunucudan gelen site içeriği (telefon, hizmetler: blokların okuduğu `data`) ve menü yayındaki hâlleridir.
 * Düzenlemede üst bilginin ayarları ve alt bilginin belgesi de depodan gelir: kaydedilmemiş değişiklikleri görünür.
 */
export default async function CanvasPage({ searchParams }: { searchParams: Promise<PageQuery> }) {
    if (!builderEnabled()) notFound();
    await requireSession();
    const [query, source, clientData, chrome] = await Promise.all([searchParams, getSiteSource(), getClientData(), getSiteChrome()]);
    const header = <SiteHeader />;
    // Tuvalde üst bilginin ayarları kaydedilmemiş olabilir: sosyal medya adresleri her zaman hazır durur
    const social = [...socialLinks(source)];
    const data = { ...withChrome(clientData, chrome, social), social };
    if (query.view !== undefined) {
        const page = pickPage((await loadPages()).pages, query);
        return (
            <SiteContentProvider data={data}>
                <ThemeStyle />
                {page ? (
                    <PagePreview
                        blocks={page.doc.blocks}
                        data={siteData(source)}
                        header={page.settings.hideHeader ? null : header}
                        footer={page.settings.hideFooter ? null : <SiteFooter />}
                    />
                ) : (
                    <NoPreview />
                )}
            </SiteContentProvider>
        );
    }
    return (
        <SiteContentProvider data={data}>
            {/* Tuvalin üstündeki arayüz (araç çubukları, tutamaçlar) düzenleyicinin yazı tipiyle çizilir */}
            <style>{UI_FONT_CSS}</style>
            <Canvas source={withFooterSource(source, chrome)} header={header} />
        </SiteContentProvider>
    );
}
