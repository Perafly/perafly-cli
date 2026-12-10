"use client";

import { Icon } from "../../editor/icons";
import { Button, LinkButton } from "../../editor/shell/ui";
import "../../panel/styles/fields.css";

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
                <h1 className="pfs-empty-title">Bu sayfa yüklenemedi</h1>
                <p className="pfs-empty-text">İçerik hizmeti yanıt vermedi. Hiçbir şey değiştirilmedi.</p>
                <div className="pfs-empty-action pfc-state-actions">
                    <Button variant="dark" upper onClick={again}>
                        Yeniden dene
                    </Button>
                    <LinkButton href="/admin" variant="outline" upper>
                        Ana sayfaya dön
                    </LinkButton>
                </div>
            </div>
        </div>
    );
}
