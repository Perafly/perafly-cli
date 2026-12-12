import type { Metadata } from "next";
import type { ReactNode } from "react";
import { UI_FONT_CSS } from "../../editor/font";
import { requireSession } from "../../panel/lib/session";
import "../../panel/shell/base.css";
import { UI_LANG } from "../../editor/lang";
import { texts } from "../../i18n";

const T = texts({
    tr: { panel: "Yönetim paneli", skip: "İçeriğe geç" },
    en: { panel: "Admin panel", skip: "Skip to content" },
});

export const metadata: Metadata = { title: { default: T.panel, template: `%s · ${T.panel}` }, robots: { index: false, follow: false } };

/*
 * Tam ekran sayfaların düzeni: kayıt düzenleyicisi ve Ayarlar. Panelin çerçevesini (kenar çubuğu) çizmez; her sayfa
 * kendi yüzeyini `Sheet` ile kurar (../../panel/shell/Sheet.tsx). `requireSession()` giriş yapmamış olanı giriş
 * sayfasına gönderir; her sayfa ve her işlem bunu kendisi için yeniden çağırır.
 */
export default async function SheetLayout({ children }: { children: ReactNode }) {
    await requireSession();
    return (
        <div lang={UI_LANG} className="pfs pfa-root">
            {/* Arayüzün yazı tipi: taşınan katmanlar (pencere, açılır kutu) da belgenin kökünden okur */}
            <style>{UI_FONT_CSS}</style>
            <a className="pfa-skip" href="#admin-main">
                {T.skip}
            </a>
            {children}
        </div>
    );
}
