import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { UI_FONT_CSS } from "../../editor/font";
import { texts } from "../../i18n";
import { builderEnabled } from "../../pages/enabled";

const T = texts({ tr: { editor: "Sayfa düzenleyicisi" }, en: { editor: "Page editor" } });

export const metadata: Metadata = { title: { default: T.editor, template: `%s · ${T.editor}` }, robots: { index: false, follow: false } };

/*
 * Sayfalar ekranının ve sayfa düzenleyicisinin düzeni. Panelin çerçevesini (kenar çubuğu) ve stillerini kullanmaz:
 * bütün pencereyi doldurur ve kendi arayüz takımıyla çizilir (../../editor/shell/ui.tsx). Düzenleyici kapalıysa
 * (`SITE_BUILDER=off`) bu ekranlar yoktur.
 */
export default function BuilderLayout({ children }: { children: ReactNode }) {
    if (!builderEnabled()) notFound();
    return (
        <>
            {/* Arayüzün yazı tipi: taşınan katmanlar (pencere, açılır kutu) da belgenin kökünden okur */}
            <style>{UI_FONT_CSS}</style>
            {children}
        </>
    );
}
