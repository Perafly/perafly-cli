import type { Metadata } from "next";
import { PagesScreen } from "../../editor/pages/PagesScreen";
import { loadPages, pickPage, toSummary, type PageQuery } from "../../pages/admin";
import { getTheme } from "../../pages/theme";
import { SiteContentProvider } from "@site/client";
import { getClientData, getSiteSource } from "@site/server";
import { ADMIN } from "@site/config";
import { texts } from "../../i18n";

const T = texts({ tr: { title: "Sayfalar" }, en: { title: "Pages" } });

export const metadata: Metadata = { title: T.title };

/*
 * Sitenin sayfaları ve sayfa düzenleyicisine giriş.
 *
 * İki tür sayfa vardır. Yerleşik sayfalar sitenin koduyla gelir (ana sayfa, hakkımızda…): düzenlenip yayınlanınca
 * site o kaydı çizer, kayıt silinince ("Varsayılana dön") koddaki hâline döner. Diğerleri düzenleyiciyle sıfırdan
 * kurulur ve kendi adreslerinde durur.
 *
 * Seçili sayfa adres çubuğundadır (`?path=/hakkimizda` ya da `?id=<kayıt>`); sağdaki önizleme tuval rotasıdır
 * (/admin/canvas?view=1&…). Belgeler tarayıcıya gönderilmez: ekran yalnız sayfaların özetini alır. `?settings=1` seçili
 * sayfanın ayarlar penceresini açık başlatır, `?settings=seo` aynı pencereyi SEO sekmesinde.
 */
export default async function PagesPage({ searchParams }: { searchParams: Promise<PageQuery> }) {
    // `loadPages()` oturumu ister: giriş yapmamış olan giriş sayfasına gider
    const [all, query] = await Promise.all([loadPages(), searchParams]);
    const [source, clientData, theme] = await Promise.all([getSiteSource(), getClientData(), getTheme()]);
    const pages = all.pages.map(toSummary);
    const picked = pickPage(all.pages, query);
    // Sitede hiç sayfa yoksa (kodda sayfa tanımlanmamış, henüz sayfa eklenmemiş) seçili sayfa da yoktur
    const current = (picked ? pages.find((page) => page.path === picked.path) : undefined) ?? pages[0] ?? null;
    return (
        // Küçük resimlerdeki istemci bileşenleri (üst bölüm, form) site içeriğini buradan okur
        <SiteContentProvider data={clientData}>
            <PagesScreen
                pages={pages}
                strays={all.strays}
                current={current}
                available={all.available}
                drafts={all.drafts}
                rights={all.rights}
                styles={all.styles}
                source={source}
                theme={theme}
                site={{ name: ADMIN.name, url: ADMIN.url }}
                nav={all.nav}
                navSaved={all.navSaved}
                settings={query.settings === "seo" ? "seo" : query.settings === "1"}
            />
        </SiteContentProvider>
    );
}
