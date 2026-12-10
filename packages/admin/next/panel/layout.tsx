import type { Metadata } from "next";
import type { ReactNode } from "react";
import { UI_FONT_CSS } from "../../editor/font";
import { loadPages } from "../../pages/admin";
import { loadPending } from "../../panel/lib/home";
import { requireSession } from "../../panel/lib/session";
import { adminNav } from "../../panel/lib/site";
import { studioUrl } from "../../panel/lib/studio";
import { accessOf, tolerate } from "../../panel/shell/data";
import { Frame } from "../../panel/shell/Frame";
import { initialsOf } from "../../panel/shell/model";
import { ADMIN } from "@site/config";
import "../../panel/shell/base.css";
import { UI_LANG } from "../../editor/lang";

export const metadata: Metadata = { title: { default: "Yönetim paneli", template: "%s · Yönetim paneli" }, robots: { index: false, follow: false } };

/*
 * Panelin çerçevesi: solda kenar çubuğu, sağda sayfa (../../panel/shell/Frame.tsx). `requireSession()` giriş yapmamış
 * olanı giriş sayfasına gönderir. Her sayfa ve her işlem bunu kendisi için yeniden çağırır: düzen her gezinmede yeniden
 * çizilmez, erişim için ona güvenilmez.
 *
 * Kenar çubuğunda ne görüneceği rolün izinlerine göredir (bölümler `adminNav()`, bekleyenler `loadPending()`, arama
 * için sitenin sayfaları `loadPages()`); neye izin verildiğini API denetler. Bu özetlerden biri okunamazsa o parça boş
 * kalır: çerçeve bir sayı ya da liste yüzünden açılmaz olmaz.
 */
export default async function PanelLayout({ children }: { children: ReactNode }) {
    const { session } = await requireSession();
    const access = accessOf(session.grants);
    const [nav, waiting, pages] = await Promise.all([
        tolerate(adminNav(), null),
        tolerate(loadPending(), []),
        // Düzenleyici kapalıysa sayfalar aramada çıkmaz: açılacakları ekran yoktur
        access.builder ? tolerate(loadPages(), null) : Promise.resolve(null),
    ]);
    const name = session.user?.name.trim() ?? "";
    const email = session.user?.email ?? "";
    return (
        <div lang={UI_LANG} className="pfs pfa-root">
            {/* Arayüzün yazı tipi: taşınan katmanlar (pencere, açılır kutu) da belgenin kökünden okur */}
            <style>{UI_FONT_CSS}</style>
            <a className="pfa-skip" href="#admin-main">
                İçeriğe geç
            </a>
            <Frame
                site={{ name: ADMIN.name, mark: ADMIN.mark }}
                sections={nav?.sections ?? []}
                settings={nav?.settings ?? []}
                waiting={waiting}
                access={access}
                pages={(pages?.pages ?? []).map((page) => ({ name: page.name, path: page.path, builtin: page.builtin, recordId: page.recordId }))}
                user={{ name: name || email, initials: initialsOf(name, email), role: session.role?.label ?? "" }}
                studio={studioUrl(session.project.id)}
            >
                {children}
            </Frame>
        </div>
    );
}
