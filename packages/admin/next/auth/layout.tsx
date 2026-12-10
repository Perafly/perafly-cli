import type { Metadata } from "next";
import Image from "next/image";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { isConfigured } from "@site/server";
import { ADMIN } from "@site/config";
import { UI_FONT_CSS } from "../../editor/font";
import "../../panel/shell/base.css";
import "../../panel/styles/auth.css";
import { UI_LANG } from "../../editor/lang";

export const metadata: Metadata = { title: { default: "Yönetim paneli", template: "%s · Yönetim paneli" }, robots: { index: false, follow: false } };

/*
 * Giriş yapmadan görülen sayfalar: giriş, parolamı unuttum ve davet bağlantısının açtığı sayfa. Panel gibi açıktır:
 * beyaz bir sayfa, ortada tek sütun (sitenin logosu, sayfanın başlığı ve formu), altta siteye dönüş. Kök panelin kökünün
 * aynısıdır (`pfs pfa-root`): arayüz takımının değişkenleri ve yazı tipi burada da geçerlidir.
 *
 * Sitenin bir projeye bağlı olup olmadığına istek anında bakılır (`connection()`): yoksa durağan çizilen sayfa (parolamı
 * unuttum) derlemedeki ortamı dondururdu ve proje kimliği olmadan derlenen site, sonradan bağlansa da "bağlı değil" derdi.
 */
export default async function AuthLayout({ children }: { children: ReactNode }) {
    await connection();
    return (
        <div lang={UI_LANG} className="pfs pfa-root">
            {/* Arayüzün yazı tipi: taşınan katmanlar da belgenin kökünden okur */}
            <style>{UI_FONT_CSS}</style>
            <main className="pfu-page">
                <div className="pfu-col">
                    {/* Logo verilmediyse sitenin adı yazılır (../../contract.ts `ADMIN`) */}
                    {ADMIN.logo ? (
                        <Image className="pfu-logo" src={ADMIN.logo.src} alt={ADMIN.name} width={ADMIN.logo.width} height={ADMIN.logo.height} loading="eager" />
                    ) : (
                        <p className="pfu-brand">{ADMIN.name}</p>
                    )}
                    <p className="pfu-eyebrow">Yönetim paneli</p>
                    {isConfigured() ? (
                        children
                    ) : (
                        <p className="pfu-text">
                            Bu site henüz bir Perafly projesine bağlı değil: ortamında <code>PERAFLY_PROJECT_ID</code> tanımlı olmalı.
                        </p>
                    )}
                    <p className="pfu-foot">
                        {/* Genel sayfalara düz <a> ile gidilir: iki yanın başlıkları ancak yeni bir belgede geçerli olur (next.config.ts) */}
                        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                        <a href="/">Siteye dön</a>
                    </p>
                </div>
            </main>
        </div>
    );
}
