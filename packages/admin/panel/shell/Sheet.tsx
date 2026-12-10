import type { ReactNode } from "react";
import "./sheet.css";

/*
 * Tam ekran sayfa: panelin üstüne açılan beyaz yüzey. Kayıt düzenleyicisi ve Ayarlar onunla çizilir. Başvuru panelde bu
 * sayfa panelin üstüne aşağıdan kayarak gelir ve panelden üstte 22 px görünür kalır; bizde ayrı bir rotadır (panelin
 * çerçevesi çizilmez: ../../next/sheet/layout.tsx), görünüşü aynıdır.
 *
 * Yalnız çerçevedir: baş satırı (`head`), isteğe bağlı sol sütun (`aside`: çapa ya da kategori listesi) ve kendi içinde
 * kayan orta alan. Orta alandaki içerik `pfa-sheet-col` sınıflı bir ögeyle sarılır: `settings` yerleşiminde 560 px
 * (kalan alanın ortasında), `editor` yerleşiminde 707 px (pencerenin ortasında).
 *
 * Dar pencerede sol sütun gizlenir (`editor`: 1240 px altı, `settings`: 900 px altı): çağıran, oradaki gezinmeyi
 * içerikte de ulaşılır kılar (Ayarlar'ın ana sayfası kategorileri kart olarak da listeler).
 */
export function Sheet({ label, layout, head, aside, children }: { label: string; layout: "editor" | "settings"; head: ReactNode; aside?: ReactNode; children: ReactNode }) {
    return (
        <div className="pfa-sheet-back">
            <section className={`pfa-sheet pfa-sheet-${layout}`} aria-label={label}>
                <header className="pfa-sheet-head">{head}</header>
                <div className="pfa-sheet-body">
                    {aside ? <div className="pfa-sheet-aside">{aside}</div> : null}
                    <main className="pfa-sheet-main" id="admin-main" tabIndex={-1}>
                        {children}
                    </main>
                </div>
            </section>
        </div>
    );
}
