"use client";

import { IconLink } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import { Sheet } from "../../panel/shell/Sheet";
import PanelError from "../panel/error";
import "../../panel/styles/settings.css";

const T = texts({
    tr: { label: "Sayfa yüklenemedi", title: "Yüklenemedi", close: "Kapat" },
    en: { label: "Page couldn't be loaded", title: "Couldn't load", close: "Close" },
});

/*
 * Tam ekran bir sayfa (kayıt düzenleyicisi, Ayarlar) yüklenemediğinde görünür: aynı yüzeyde panelin hata iletisi ve
 * "Yeniden dene". Yakalandığı yer sayfanın kendi düzeninin üstündedir, bu yüzden yüzeyi kendisi kurar.
 */
export default function SheetError(props: { error: Error & { digest?: string }; retry?: () => void; reset: () => void }) {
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
            <PanelError {...props} />
        </Sheet>
    );
}
