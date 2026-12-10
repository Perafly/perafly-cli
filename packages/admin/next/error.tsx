"use client";

import { UI_FONT_CSS } from "../editor/font";
import PanelError from "./panel/error";
import "../panel/shell/base.css";
import { UI_LANG } from "../editor/lang";

/*
 * Panelin bir düzeni çizilemediğinde görünür. Oturumu ve çerçevenin verisini okuyan düzenler (kenar çubuklu panel, tam
 * ekran sayfalar, düzenleyici) içerik hizmetine ulaşamazsa ya da hizmet isteği geri çevirirse hata kendi gruplarının
 * hata sayfasının üstünde doğar ve buraya çıkar. Bu dosya olmadan kişi çıplak bir "sunucu hatası" sayfası görürdü.
 * Hiçbir düzenin içinde olmadığı için kökünü kendisi kurar (takımın değişkenleri ve yazı tipi); ileti panelinkidir.
 */
export default function AdminError(props: { error: Error & { digest?: string }; retry?: () => void; reset: () => void }) {
    return (
        <div lang={UI_LANG} className="pfs pfa-root">
            <style>{UI_FONT_CSS}</style>
            <main className="pfa-lone">
                <PanelError {...props} />
            </main>
        </div>
    );
}
