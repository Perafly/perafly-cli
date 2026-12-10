"use client";

/*
 * Ana sayfanın site kartındaki canlı küçük resim: sitenin ana sayfası 1440 px genişlikte bir çerçevede açılır ve kartın
 * genişliğine küçültülür. Yalnız bakmak içindir: odak almaz, tıklanmaz, ekran okuyucu okumaz.
 *
 * Küçültme oranı kartın genişliğinden çıkar; kart daralıp genişledikçe (sütunlar alt alta geçince) yeniden ölçülür.
 * Ölçülene dek ./home.css'teki oran (475 px'lik kart) geçerlidir.
 */
import { useEffect, useRef } from "react";

/** Çerçevenin gerçek genişliği: sitenin masaüstü görünümü */
const WIDTH = 1440;

export function SiteThumb({ src, title }: { src: string; title: string }) {
    const box = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const node = box.current;
        if (!node) return;
        const fit = () => node.style.setProperty("--pfa-thumb-scale", String(node.clientWidth / WIDTH));
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(node);
        return () => observer.disconnect();
    }, []);

    return (
        <div ref={box} className="pfa-thumb" aria-hidden="true" inert>
            <iframe className="pfa-thumb-frame" src={src} title={title} loading="lazy" tabIndex={-1} />
        </div>
    );
}
