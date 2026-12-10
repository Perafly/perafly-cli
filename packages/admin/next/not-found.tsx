import { UI_FONT_CSS } from "../editor/font";
import PanelNotFound from "./panel/not-found";
import "../panel/shell/base.css";
import { UI_LANG } from "../editor/lang";

/*
 * Panelin bir düzeni `notFound()` dediğinde görünür: sayfa düzenleyicisi kapalıyken düzenleyicinin ve tuvalin adresleri.
 * O düzenlerin kendi "bulunamadı" sayfası yoktur; bu dosya olmadan adres sitenin genel "bulunamadı" sayfasına düşerdi
 * ve giriş yapmış kişi panelden çıkmış gibi olurdu. Hiçbir düzenin içinde olmadığı için kökünü kendisi kurar; ileti
 * panelinkidir (giriş yapmamış olanı giriş sayfasına gönderir).
 *
 * Panelde karşılığı hiç olmayan adresler buraya gelmez: onları kenar çubuklu panelin içindeki ./panel/rest.tsx karşılar.
 */
export default function AdminNotFound() {
    return (
        <div lang={UI_LANG} className="pfs pfa-root">
            <style>{UI_FONT_CSS}</style>
            <main className="pfa-lone">
                <PanelNotFound />
            </main>
        </div>
    );
}
