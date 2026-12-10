import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { UI_FONT_CSS } from "../../editor/font";
import { builderEnabled } from "../../pages/enabled";

export const metadata: Metadata = { title: { default: "Sayfa düzenleyicisi", template: "%s · Sayfa düzenleyicisi" }, robots: { index: false, follow: false } };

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
