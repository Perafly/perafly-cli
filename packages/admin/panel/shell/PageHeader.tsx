import { Link } from "../../editor/shell/Link";
import type { ReactNode } from "react";
import { texts } from "../../i18n";
import "./page.css";

const T = texts({ tr: { crumbs: "Konum" }, en: { crumbs: "Breadcrumb" } });

/*
 * Panel sayfalarının başı: isteğe bağlı konum satırı (ekmek kırıntısı), başlık, altında küçük gri bir satır (kayıt
 * sayısı, açıklama) ve sağ üstte sayfanın düğmeleri. Panelin bütün sayfaları aynı başı kullanır: başlık her sayfada aynı
 * yerde ve aynı boyda durur.
 *
 * Ölçüler (1512 px genişlikte): başlık 28/32 px, kalınlık 500, harf aralığı -0,56 px; alt satır 12/16 px, gri, başlığın
 * altından 11 px aşağıda. Sayfanın kenar boşluğunu panelin çerçevesi verir (../../next/panel/layout.tsx).
 */

export interface Crumb {
    label: string;
    /** Verilmezse geçerli sayfadır: bağlantı olmaz */
    href?: string;
}

export function PageHeader({ title, subtitle, actions, crumbs }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; crumbs?: readonly Crumb[] }) {
    return (
        <header className="pfa-page-head">
            <div className="pfa-page-titles">
                {crumbs?.length ? (
                    <nav aria-label={T.crumbs} className="pfa-crumbs">
                        <ol>
                            {crumbs.map((crumb, index) => (
                                <li key={`${index}-${crumb.label}`}>
                                    {crumb.href ? <Link href={crumb.href}>{crumb.label}</Link> : <span aria-current="page">{crumb.label}</span>}
                                </li>
                            ))}
                        </ol>
                    </nav>
                ) : null}
                <h1 className="pfa-page-title">{title}</h1>
                {subtitle ? <p className="pfa-page-sub">{subtitle}</p> : null}
            </div>
            {actions ? <div className="pfa-page-actions">{actions}</div> : null}
        </header>
    );
}
