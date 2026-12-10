import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireSession } from "../../panel/lib/session";
import { adminNav } from "../../panel/lib/site";
import { inSidebarOrder, sectionTarget } from "../../panel/shell/model";
import { PageHeader } from "../../panel/shell/PageHeader";
import "../../panel/shell/cards.css";

export const metadata: Metadata = { title: "İçerik" };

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
            <PageHeader title="İçerik" />
            <p className="pfa-none">Rolünüz henüz hiçbir içeriği görmenize izin vermiyor. Sitenin yöneticisine başvurun.</p>
        </>
    );
}
