import { Link } from "../../editor/shell/Link";
import type { ReactNode } from "react";
import type { ResolvedItem } from "../../core/admin";
import { Icon, type IconName } from "../../editor/icons";
import { texts } from "../../i18n";
import { viewOf } from "../lib/site";
import type { Crumb } from "../shell/PageHeader";
import "../styles/settings.css";

const T = texts({
    tr: { settings: "Ayarlar", single: "Sitenin genelinde kullanılan bilgiler.", crumbs: "Konum" },
    en: { settings: "Settings", single: "Information used across the site.", crumbs: "Breadcrumb" },
});

/*
 * Ayarlar sayfalarının ortak parçaları (../../next/settings/*). Sunucuda çizilirler; etkileşimli hiçbir şey yoktur.
 *
 * Her sayfa aynı başla açılır: konum satırı, 22 px'lik başlık, açıklama ve düğmeler (başvuru panelin ayrıntı sayfası,
 * ../../docs/reference.md §12). Panelin `PageHeader`'ı kenar çubuklu çerçevenin 28 px'lik başlığıdır; tam ekran
 * sayfanın dar orta sütununda başvurunun ölçüsü bu yüzden burada ayrıca yazılır. Dar pencerede kategori listesi gizlenir
 * (../shell/sheet.css): konum satırının ilk halkası her zaman Ayarlar'ın ana sayfasıdır, kategoriler orada kart olarak
 * durur.
 */

/** Ayarlar'ın ana sayfası: konum satırının ilk halkası */
export const SETTINGS_HOME: Crumb = { label: T.settings, href: "/admin/settings" };

/** Tekil koleksiyonun kartındaki açıklama, sitenin tarifi bir cümle vermediyse */
const SINGLE_DESCRIPTION = T.single;

/** Sayfanın orta sütunu: 560 px, kalan alanın ortasında (../shell/sheet.css `pfa-sheet-col`) */
export function SettingsColumn({ children }: { children: ReactNode }) {
    return <div className="pfa-sheet-col pft-col">{children}</div>;
}

/** Konum satırı; son halka geçerli sayfadır (bağlantı değildir) */
export function SettingsCrumbs({ crumbs }: { crumbs: readonly Crumb[] }) {
    return (
        <nav aria-label={T.crumbs} className="pft-crumbs">
            <ol>
                {crumbs.map((crumb, index) => (
                    <li key={`${index}-${crumb.label}`}>{crumb.href ? <Link href={crumb.href}>{crumb.label}</Link> : <span aria-current="page">{crumb.label}</span>}</li>
                ))}
            </ol>
        </nav>
    );
}

export function SettingsHead({ title, crumbs, description, actions }: { title: ReactNode; crumbs?: readonly Crumb[]; description?: ReactNode; actions?: ReactNode }) {
    return (
        <header>
            {crumbs?.length ? <SettingsCrumbs crumbs={crumbs} /> : null}
            <h1 className="pft-title">{title}</h1>
            {description ? <p className="pft-desc">{description}</p> : null}
            {actions ? <div className="pft-actions">{actions}</div> : null}
        </header>
    );
}

/** Küçük büyük harfli etiketle başlayan bölüm */
export function SettingsSection({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
    const headingId = id ? `${id}-baslik` : undefined;
    return (
        <section className="pft-section" id={id} aria-labelledby={headingId}>
            <h2 className="pft-label" id={headingId}>
                {title}
            </h2>
            {children}
        </section>
    );
}

export interface CardEntry {
    href: string;
    icon: IconName;
    name: string;
    description: string;
}

/** Bir kategorinin kartları: her kart bir bağlantıdır */
export function SettingsCards({ cards }: { cards: readonly CardEntry[] }) {
    return (
        <ul className="pft-cards">
            {cards.map((card) => (
                <li key={card.href}>
                    <Link className="pft-card" href={card.href}>
                        <span className="pft-card-icon">
                            <Icon name={card.icon} size={20} />
                        </span>
                        <span className="pft-card-text">
                            <span className="pft-card-name">{card.name}</span>
                            <span className="pft-card-desc">{card.description}</span>
                        </span>
                    </Link>
                </li>
            ))}
        </ul>
    );
}

/**
 * Ayarlar'da duran tekil koleksiyonların kartları ("Site ayarları"): hiçbir bölüme konmamış, rolün okuyabildiği tekil
 * koleksiyonlar (`adminNav().settings`). Kart kaydın düzenleyicisini açar.
 */
export const singleCards = (items: readonly ResolvedItem[]): CardEntry[] =>
    items.map((item) => ({ href: item.href, icon: "sliders", name: item.label, description: viewOf(item.collection).description ?? SINGLE_DESCRIPTION }));
