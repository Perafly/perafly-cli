import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { texts } from "../../i18n";
import { requireSession } from "../../panel/lib/session";
import { adminNav } from "../../panel/lib/site";
import { inSidebarOrder, sectionTarget } from "../../panel/shell/model";
import { PageHeader } from "../../panel/shell/PageHeader";
import "../../panel/shell/cards.css";

const T = texts({
    tr: { title: "İçerik", none: "Rolünüz henüz hiçbir içeriği görmenize izin vermiyor. Sitenin yöneticisine başvurun." },
    en: { title: "Content", none: "Your role doesn't let you see any content yet. Contact the site's administrator." },
});

export const metadata: Metadata = { title: T.title };

/*
 * `/admin/content`: kendi ekranı yoktur, kenar çubuğundaki ilk bölüme gider (üst grup önce, sonra gelen kutuları; tek
 * ögeli bölümde doğrudan o koleksiyona). Rol hiçbir koleksiyonu okuyamıyorsa gidecek yer de yoktur: bunu söyler.
 */
export default async function ContentIndex() {
    await requireSession();
    const { sections } = await adminNav();
    const [first] = inSidebarOrder(sections);
    if (first) redirect(sectionTarget(first));
    return (
        <>
            <PageHeader title={T.title} />
            <p className="pfa-none">{T.none}</p>
        </>
    );
}
