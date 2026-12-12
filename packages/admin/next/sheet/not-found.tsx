import { IconLink } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import { Sheet } from "../../panel/shell/Sheet";
import PanelNotFound from "../panel/not-found";
import "../../panel/styles/settings.css";

const T = texts({
    tr: { label: "Sayfa bulunamadı", title: "Bulunamadı", close: "Kapat" },
    en: { label: "Page not found", title: "Not found", close: "Close" },
});

/*
 * Tam ekran sayfalarda (kayıt düzenleyicisi, Ayarlar) `notFound()` çağrıldığında görünür: olmayan ya da rolün
 * okuyamadığı bir kayıt, olmayan bir rol. Bu dosya olmadan öyle bir adres sitenin genel "bulunamadı" sayfasına düşerdi:
 * giriş yapmış kişi panelden çıkmış gibi olurdu. Aynı yüzeyde (../../panel/shell/Sheet.tsx) panelin iletisini çizer;
 * yakalandığı yer sayfanın kendi düzeninin (Ayarlar'ın kategorileri) üstünde olduğu için yüzeyi kendisi kurar.
 */
export default function SheetNotFound() {
    return (
        <Sheet
            label={T.label}
            layout="settings"
            head={
                <div className="pft-head">
                    <p className="pft-head-title">{T.title}</p>
                    <IconLink href="/admin" icon="close" label={T.close} />
                </div>
            }
        >
            <PanelNotFound />
        </Sheet>
    );
}
