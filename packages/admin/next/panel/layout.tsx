import type { Metadata } from "next";
import type { ReactNode } from "react";
import { UI_FONT_CSS } from "../../editor/font";
import { loadPages } from "../../pages/admin";
import { builderEnabled } from "../../pages/enabled";
import { loadPending } from "../../panel/lib/home";
import { readableCollections } from "../../panel/lib/load";
import { requireSession } from "../../panel/lib/session";
import { adminNav } from "../../panel/lib/site";
import { accessOf, tolerate } from "../../panel/shell/data";
import { Frame } from "../../panel/shell/Frame";
import { initialsOf } from "../../panel/shell/model";
import { ADMIN } from "@site/config";
import "../../panel/shell/base.css";
import { UI_LANG } from "../../editor/lang";
import { texts } from "../../i18n";

const T = texts({
    tr: { panel: "Yönetim paneli", skip: "İçeriğe geç" },
    en: { panel: "Admin panel", skip: "Skip to content" },
});

export const metadata: Metadata = { title: { default: T.panel, template: `%s · ${T.panel}` }, robots: { index: false, follow: false } };

/*
 * Panelin çerçevesi: solda kenar çubuğu, sağda sayfa (../../panel/shell/Frame.tsx). `requireSession()` giriş yapmamış
 * olanı giriş sayfasına gönderir. Her sayfa ve her işlem bunu kendisi için yeniden çağırır: düzen her gezinmede yeniden
 * çizilmez, erişim için ona güvenilmez.
 *
 * Kenar çubuğunda ne görüneceği rolün izinlerine göredir (bölümler `adminNav()`, bekleyenler `loadPending()`, arama
 * için sitenin sayfaları `loadPages()`, Ölçüm rolün `analytics` izniyle); neye izin verildiğini API denetler. Bu
 * özetlerden biri okunamazsa o parça boş kalır: çerçeve bir sayı ya da liste yüzünden açılmaz olmaz.
 */
export default async function PanelLayout({ children }: { children: ReactNode }) {
    const { session } = await requireSession();
    const [nav, waiting, pages, collections] = await Promise.all([
        tolerate(adminNav(), null),
        tolerate(loadPending(), []),
        // Düzenleyici kapalıysa sayfalar aramada çıkmaz: açılacakları ekran yoktur
        builderEnabled() ? tolerate(loadPages(), null) : Promise.resolve(null),
        // Bölümler de bunu okur: istek başına bir kez sorulur
        tolerate(readableCollections(), []),
    ]);
    const access = accessOf(session.grants, collections);
    const name = session.user?.name.trim() ?? "";
    const email = session.user?.email ?? "";
    return (
        <div lang={UI_LANG} className="pfs pfa-root">
            {/* Arayüzün yazı tipi: taşınan katmanlar (pencere, açılır kutu) da belgenin kökünden okur */}
            <style>{UI_FONT_CSS}</style>
            <a className="pfa-skip" href="#admin-main">
                {T.skip}
            </a>
            <Frame
                site={{ name: ADMIN.name, mark: ADMIN.mark }}
                sections={nav?.sections ?? []}
                settings={nav?.settings ?? []}
                waiting={waiting}
                access={access}
                pages={(pages?.pages ?? []).map((page) => ({ name: page.name, path: page.path, builtin: page.builtin, recordId: page.recordId }))}
                user={{ name: name || email, initials: initialsOf(name, email, UI_LANG), role: session.role?.label ?? "" }}
            >
                {children}
            </Frame>
        </div>
    );
}
