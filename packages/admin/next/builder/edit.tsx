import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Editor } from "../../editor/Editor";
import { loadPages, pageLinks, pickPage, type PageQuery } from "../../pages/admin";
import { getSiteChrome, withFooterSource } from "../../pages/site";
import { getTheme } from "../../pages/theme";
import { SiteContentProvider } from "@site/client";
import { getClientData, getSiteSource } from "@site/server";
import { texts } from "../../i18n";

const T = texts({ tr: { missing: "Sayfa bulunamadı" }, en: { missing: "Page not found" } });

type Props = { searchParams: Promise<PageQuery> };

/** Adresin gösterdiği sayfa: `?path=/hakkimizda` yerleşik bir sayfadır, `?id=<kayıt>` düzenleyiciyle kurulmuş bir sayfa */
const openPage = async (searchParams: Props["searchParams"]) => {
    // `loadPages()` oturumu ister: giriş yapmamış olan giriş sayfasına gider
    const [all, query] = await Promise.all([loadPages(), searchParams]);
    return { all, query, page: pickPage(all.pages, query) };
};

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
    const { page } = await openPage(searchParams);
    return { title: page?.name ?? T.missing };
}

/*
 * Sayfa düzenleyicisi. Sunucu sayfanın belgesini ve ayarlarını (taslak hâliyle), sitenin kayıtlı stillerini ve içeriğini
 * verir; gerisi tarayıcıdadır (../../editor/Editor.tsx). Kaydetme ve yayınlama Server Action'dır
 * (../../actions/pageActions.ts).
 */
export default async function EditPage({ searchParams }: Props) {
    const { all, query, page } = await openPage(searchParams);
    // Olmayan (ya da başka yerden silinmiş) sayfa: listeye dönülür
    if (!page) redirect("/admin/pages");
    const [links, base, clientData, theme, chrome] = await Promise.all([pageLinks(all.pages), getSiteSource(), getClientData(), getTheme(), getSiteChrome()]);
    // Alt bilginin bölümü blog açık mı ve menüyü de bilir (küçük resimleri ve tuvali aynı içerikle çizilir)
    const source = withFooterSource(base, chrome);
    return (
        // Küçük resimlerdeki istemci bileşenleri (üst bölüm, form) site içeriğini buradan okur
        <SiteContentProvider data={clientData}>
            <Editor
                // Başka bir sayfaya geçilirse düzenleyici sıfırdan kurulur; aynı sayfa yeniden çizilirse durumu yerinde kalır
                key={page.builtin ? page.path : page.recordId}
                doc={page.doc}
                page={page.settings}
                theme={theme}
                header={all.header}
                footer={all.footer}
                library={all.library}
                open={{ path: page.path, builtin: page.builtin ? page.name : null, recordId: page.recordId, status: page.status, dropped: page.dropped }}
                env={{ available: all.available, drafts: all.drafts, rights: all.rights, styles: all.styles, links, source }}
                panel={query.panel === "styles" || query.panel === "header" ? query.panel : undefined}
            />
        </SiteContentProvider>
    );
}
