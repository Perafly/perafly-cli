"use client";

import { IconLink } from "../../editor/shell/ui";
import { Sheet } from "../../panel/shell/Sheet";
import PanelError from "../panel/error";
import "../../panel/styles/settings.css";

/*
 * Tam ekran bir sayfa (kayıt düzenleyicisi, Ayarlar) yüklenemediğinde görünür: aynı yüzeyde panelin hata iletisi ve
 * "Yeniden dene". Yakalandığı yer sayfanın kendi düzeninin üstündedir, bu yüzden yüzeyi kendisi kurar.
 */
export default function SheetError(props: { error: Error & { digest?: string }; retry?: () => void; reset: () => void }) {
    return (
        <Sheet
            label="Sayfa yüklenemedi"
            layout="settings"
            head={
                <div className="pft-head">
                    <p className="pft-head-title">Yüklenemedi</p>
                    <IconLink href="/admin" icon="close" label="Kapat" />
                </div>
            }
        >
            <PanelError {...props} />
        </Sheet>
    );
}
