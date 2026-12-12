"use client";

import { Icon } from "../../editor/icons";
import { Button, LinkButton } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import "../../panel/styles/fields.css";

const T = texts({
    tr: {
        title: "Bu sayfa yüklenemedi",
        text: "İçerik hizmeti yanıt vermedi. Hiçbir şey değiştirilmedi.",
        retry: "Yeniden dene",
        home: "Ana sayfaya dön",
    },
    en: {
        title: "This page couldn't be loaded",
        text: "The content service didn't respond. Nothing was changed.",
        retry: "Try again",
        home: "Back to home",
    },
});

/*
 * Panelin bir sayfası yüklenemediğinde görünür (örneğin API'ye ulaşılamadığında): çerçevenin içinde, arayüz takımının
 * boş durumu biçiminde. "Yeniden dene" Next'in `retry`'ıdır: sayfanın verisini sunucudan yeniden ister; `reset` yalnız
 * yeniden çizerdi ve aynı hata dönerdi (node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md).
 * `retry` Next.js 16.3'te geldi: daha eski bir 16 sürümünde yoktur, o zaman `reset` kullanılır.
 */
export default function PanelError({ retry, reset }: { error: Error & { digest?: string }; retry?: () => void; reset: () => void }) {
    const again = retry ?? reset;
    return (
        <div className="pfc-state">
            <div className="pfs-empty">
                <span className="pfs-empty-icon">
                    <Icon name="warn" size={18} />
                </span>
                <h1 className="pfs-empty-title">{T.title}</h1>
                <p className="pfs-empty-text">{T.text}</p>
                <div className="pfs-empty-action pfc-state-actions">
                    <Button variant="dark" upper onClick={again}>
                        {T.retry}
                    </Button>
                    <LinkButton href="/admin" variant="outline" upper>
                        {T.home}
                    </LinkButton>
                </div>
            </div>
        </div>
    );
}
