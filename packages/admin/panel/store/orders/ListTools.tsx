/*
 * Sipariş listesinin kendi araçları (../../../next/store/orders/list.tsx): tarih aralığı menüsü, "Verileri dışa aktar"
 * menüsü, ilgi bekleyen siparişlerin şeridi ve müşteri süzgecinin çipi. Hepsi sunucuda çizilir ve JavaScript'siz
 * çalışır: menüler `details`, tarih menüsü bir GET formudur (öteki süzgeçler ve arama gizli girdiyle korunur), dışa
 * aktarma ve şerit bağlantıdır. Dışarı tıklayınca ve Escape'le kapanmayı araç çubuğundaki `DropDismiss` yapar.
 */
import { Icon } from "../../../editor/icons";
import { Link } from "../../../editor/shell/Link";
import { formatNumber, texts } from "../../../i18n";
import { hiddenInputs, listHref, type ListSpec, type ListState } from "../../lib/listState";
import { storeDate } from "../../lib/storeFormat";
import { isDay } from "./rules";
import "../../styles/kit.css";
import "./orders.css";

const T = texts({
    tr: {
        dates: "Tarih",
        datesOn: (text: string) => `Tarih: ${text}`,
        from: "Başlangıç",
        to: "Bitiş",
        apply: "Uygula",
        clear: "Temizle",
        since: (day: string) => `${day} sonrası`,
        until: (day: string) => `${day} öncesi`,
        exportData: "Verileri dışa aktar",
        exportView: "Bu sekmeyi CSV olarak indir",
        exportAll: "Tüm ödenmiş siparişleri indir",
        exportNote: "Dosyada sekme ve tarih aralığı uygulanır; her ürün satırı bir satırdır. En çok 5.000 sipariş.",
        exportSelected: "Seçilenleri dışa aktar",
        attention: (count: number) => `${formatNumber(count)} sipariş ilgi bekliyor`,
        attentionOn: "Yalnız ilgi bekleyen siparişler gösteriliyor",
        showAll: "Tümünü göster",
        customer: (who: string) => `Müşteri: ${who}`,
        removeCustomer: "Müşteri süzgecini kaldır",
    },
    en: {
        dates: "Date",
        datesOn: (text: string) => `Date: ${text}`,
        from: "From",
        to: "To",
        apply: "Apply",
        clear: "Clear",
        since: (day: string) => `from ${day}`,
        until: (day: string) => `until ${day}`,
        exportData: "Export data",
        exportView: "Download this tab as CSV",
        exportAll: "Download all paid orders",
        exportNote: "The tab and date range apply; each item is one row. At most 5,000 orders.",
        exportSelected: "Export selected",
        attention: (count: number) => (count === 1 ? "1 order needs attention" : `${formatNumber(count)} orders need attention`),
        attentionOn: "Showing only orders that need attention",
        showAll: "Show all",
        customer: (who: string) => `Customer: ${who}`,
        removeCustomer: "Remove customer filter",
    },
});

interface ListProps {
    base: string;
    state: ListState;
    spec: ListSpec;
}

/** Bir günün yazımı ("2026-12-01" → "1 Ara 2026"); gün UTC öğlende okunur, saat dilimi günü kaydırmaz */
const dayLabel = (day: string): string => storeDate(`${day}T12:00:00.000Z`);

/** Seçili aralığın kısa yazısı; aralık yoksa `null` */
export const rangeText = (state: ListState): string | null => {
    const from = state.filters.from?.[0];
    const to = state.filters.to?.[0];
    const a = isDay(from) ? dayLabel(from) : null;
    const b = isDay(to) ? dayLabel(to) : null;
    if (a && b) return `${a} – ${b}`;
    if (a) return T.since(a);
    if (b) return T.until(b);
    return null;
};

/** "Tarih" menüsü: başlangıç ve bitiş günü (ikisi de dahil). Boş bırakılan uç sınırsızdır */
export function DateRangeMenu({ base, state, spec }: ListProps) {
    const text = rangeText(state);
    const from = state.filters.from?.[0];
    const to = state.filters.to?.[0];
    return (
        <details className="pfk-drop">
            <summary className="pfs-btn pfs-btn-ghost pfs-btn-lg" aria-label={text ? T.datesOn(text) : T.dates}>
                <Icon name="clock" size={20} />
                <span className="pfs-btn-text">{text ?? T.dates}</span>
            </summary>
            <div className="pfk-drop-menu pfc-pop">
                <form className="pfso-range" action={base} method="get">
                    {hiddenInputs(state, spec, ["from", "to"]).map(([name, value], index) => (
                        <input key={`${name}-${index}`} type="hidden" name={name} value={value} />
                    ))}
                    <label className="pfc-field">
                        <span className="pfc-label">{T.from}</span>
                        <span className="pfs-field pfs-field-sm">
                            <input type="date" name="from" className="pfs-input" defaultValue={isDay(from) ? from : ""} />
                        </span>
                    </label>
                    <label className="pfc-field">
                        <span className="pfc-label">{T.to}</span>
                        <span className="pfs-field pfs-field-sm">
                            <input type="date" name="to" className="pfs-input" defaultValue={isDay(to) ? to : ""} />
                        </span>
                    </label>
                    <div className="pfso-range-foot">
                        <Link href={listHref(base, state, spec, { filters: { from: [], to: [] } })}>{T.clear}</Link>
                        <button type="submit" className="pfs-btn pfs-btn-dark pfs-btn-sm pfs-btn-upper">
                            <span className="pfs-btn-text">{T.apply}</span>
                        </button>
                    </div>
                </form>
            </div>
        </details>
    );
}

/**
 * "Verileri dışa aktar" menüsü: bu sekme (ve tarih aralığı) ya da bütün ödenmiş siparişler. Bağlantı indirmeyi açar;
 * API reddederse liste `?error=<kod>` ile döner ve cümleyi gösterir.
 */
export function ExportMenu({ exportBase, state, spec }: { exportBase: string; state: ListState; spec: ListSpec }) {
    const view = listHref(exportBase, { ...state, q: "", page: 1, filters: Object.fromEntries(["view", "from", "to"].filter((name) => state.filters[name]).map((name) => [name, state.filters[name]])) }, spec);
    return (
        <details className="pfk-drop">
            <summary className="pfs-btn pfs-btn-dark">
                <span className="pfs-btn-text">{T.exportData}</span>
                <Icon name="chevronDown" size={16} />
            </summary>
            <div className="pfk-drop-menu pfc-pop">
                <ul>
                    <li>
                        <a className="pfs-menu-item" href={view}>
                            <span className="pfs-menu-label">{T.exportView}</span>
                        </a>
                    </li>
                    <li>
                        <a className="pfs-menu-item" href={exportBase}>
                            <span className="pfs-menu-label">{T.exportAll}</span>
                        </a>
                    </li>
                </ul>
                <p className="pfso-menu-note">{T.exportNote}</p>
            </div>
        </details>
    );
}

/** Toplu işlem çubuğunun dışa aktarma formu: seçili satırlar (`ids`) dışa aktarma adresine GET ile gider */
export function ExportSelected({ id, exportBase }: { id: string; exportBase: string }) {
    return (
        <form id={id} action={exportBase} method="get">
            <button type="submit" className="pfs-btn pfs-btn-outline pfs-btn-sm">
                <span className="pfs-btn-text">{T.exportSelected}</span>
            </button>
        </form>
    );
}

/**
 * Listenin üstündeki şeritler: ilgi bekleyen sipariş varsa onları süzen bağlantı (ya da süzülmüşken "Tümünü göster"),
 * müşteri süzgeci açıksa kaldırma bağlantılı çip. Gösterecek bir şey yoksa hiçbir şey çizmez.
 */
export function ListNotes({ base, state, spec, attention, customer }: ListProps & { attention: number | null; customer: string | null }) {
    const attentionOn = state.filters.attention?.[0] === "true";
    const showAttention = attentionOn || (attention ?? 0) > 0;
    if (!showAttention && !customer) return null;
    return (
        <div className="pfso-notes">
            {showAttention ? (
                attentionOn ? (
                    <span className="pfso-pill is-attention">
                        <Icon name="warn" size={16} />
                        <span>{T.attentionOn}</span>
                        <Link href={listHref(base, state, spec, { filters: { attention: [] } })}>{T.showAll}</Link>
                    </span>
                ) : (
                    <Link className="pfso-pill is-attention" href={listHref(base, state, spec, { filters: { attention: ["true"] } })}>
                        <Icon name="warn" size={16} />
                        <span>{T.attention(attention ?? 0)}</span>
                    </Link>
                )
            ) : null}
            {customer ? (
                <span className="pfso-pill">
                    <span>{T.customer(customer)}</span>
                    <Link href={listHref(base, state, spec, { filters: { customer: [] } })} aria-label={T.removeCustomer}>
                        <Icon name="close" size={14} />
                    </Link>
                </span>
            ) : null}
        </div>
    );
}
