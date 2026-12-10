import { IconLink } from "../../editor/shell/ui";
import { Sheet } from "../../panel/shell/Sheet";
import PanelNotFound from "../panel/not-found";
import "../../panel/styles/settings.css";

/*
 * Tam ekran sayfalarda (kayıt düzenleyicisi, Ayarlar) `notFound()` çağrıldığında görünür: olmayan ya da rolün
 * okuyamadığı bir kayıt, olmayan bir rol. Bu dosya olmadan öyle bir adres sitenin genel "bulunamadı" sayfasına düşerdi:
 * giriş yapmış kişi panelden çıkmış gibi olurdu. Aynı yüzeyde (../../panel/shell/Sheet.tsx) panelin iletisini çizer;
 * yakalandığı yer sayfanın kendi düzeninin (Ayarlar'ın kategorileri) üstünde olduğu için yüzeyi kendisi kurar.
 */
export default function SheetNotFound() {
    return (
        <Sheet
            label="Sayfa bulunamadı"
            layout="settings"
            head={
                <div className="pft-head">
                    <p className="pft-head-title">Bulunamadı</p>
                    <IconLink href="/admin" icon="close" label="Kapat" />
                </div>
            }
        >
            <PanelNotFound />
        </Sheet>
    );
}
