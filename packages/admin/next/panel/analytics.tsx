import type { Metadata } from "next";
import { canReadAnalytics, isPeraflyError, type Analytics } from "@perafly/site";
import { Icon } from "../../editor/icons";
import { Link } from "../../editor/shell/Link";
import { Empty } from "../../editor/shell/ui";
import { TrafficChart, type ChartProps } from "../../panel/analytics/TrafficChart";
import { NoAccess } from "../../panel/components/NoAccess";
import { RANGES, axisOf, changeOf, hasTraffic, labelIndexes, rangeDays, rangeOf, type Change, type Range } from "../../panel/lib/analytics";
import { requireSession } from "../../panel/lib/session";
import { PageHeader } from "../../panel/shell/PageHeader";
import { dateFormat, formatNumber, texts } from "../../i18n";
import "../../panel/styles/analytics.css";

const T = texts({
    tr: {
        title: "Ölçüm",
        what: "sitenin trafiğini görebilir",
        permission: "ölçümü görme",
        range: "Tarih aralığı",
        ranges: { "7d": "7 gün", "30d": "30 gün", "90d": "90 gün" } as Record<Range, string>,
        period: (span: string) => `${span} · Günler UTC saatine göre`,
        pageViews: "Sayfa görüntüleme",
        visitors: "Ziyaretçi",
        versus: (days: number) => `önceki ${days} güne göre`,
        changed: (direction: Change["direction"], amount: string, days: number) =>
            direction === "flat" ? `önceki ${days} güne göre değişiklik yok` : `önceki ${days} güne göre ${amount} ${direction === "up" ? "artış" : "azalış"}`,
        noCompare: "karşılaştırma yok",
        noCompareText: "Önceki dönemle karşılaştırma yok",
        daily: "Günlük",
        chart: (span: string) => `Günlük sayfa görüntüleme ve ziyaretçi grafiği, ${span}. Bir güne bakmak için ok tuşlarını kullanın; bütün sayılar grafiğin altındaki tabloda.`,
        table: "Günlere göre sayfa görüntüleme ve ziyaretçi",
        day: "Gün",
        topPages: "En çok görüntülenen sayfalar",
        topReferrers: "Ziyaretçilerin geldiği siteler",
        page: "Sayfa",
        site: "Site",
        views: "Görüntüleme",
        newTab: " (yeni sekmede açılır)",
        noPages: "Bu aralıkta görüntülenen sayfa yok.",
        noReferrers: "Bu aralıkta başka bir siteden gelen ziyaret yok.",
        offTitle: "Trafik henüz ölçülmüyor",
        offText: "Bu sitenin ziyaretleri şu an toplanmıyor. Ölçüm Perafly'da açıldığında yeni ziyaretler burada görünmeye başlar.",
        quietTitle: "Bu aralıkta ziyaret yok",
        quietText: (longer: boolean) => `Siteniz ziyaret edildikçe sayfa görüntülemeleri ve ziyaretçiler burada görünür.${longer ? " Daha uzun bir aralık da seçebilirsiniz." : ""}`,
        note: "Ziyaretçi, her günün tekil ziyaretçilerinin toplamıdır: iki ayrı günde gelen kişi iki kez sayılır. Bulunamayan sayfaların görüntülemeleri listeye girmez.",
    },
    en: {
        title: "Analytics",
        what: "see the site's traffic",
        permission: "view analytics",
        range: "Date range",
        ranges: { "7d": "7 days", "30d": "30 days", "90d": "90 days" } as Record<Range, string>,
        period: (span: string) => `${span} · Days in UTC`,
        pageViews: "Page views",
        visitors: "Visitors",
        versus: (days: number) => `vs. previous ${days} days`,
        changed: (direction: Change["direction"], amount: string, days: number) =>
            direction === "flat" ? `no change from the previous ${days} days` : `${direction === "up" ? "up" : "down"} ${amount} from the previous ${days} days`,
        noCompare: "no comparison",
        noCompareText: "No comparison with the previous period",
        daily: "Daily",
        chart: (span: string) => `Daily page views and visitors chart, ${span}. Use the arrow keys to look at a day; every number is also in the table below the chart.`,
        table: "Page views and visitors by day",
        day: "Day",
        topPages: "Top pages",
        topReferrers: "Top referrers",
        page: "Page",
        site: "Site",
        views: "Views",
        newTab: " (opens in a new tab)",
        noPages: "No page views in this period.",
        noReferrers: "No visits from other sites in this period.",
        offTitle: "Traffic isn't measured yet",
        offText: "Visits to this site aren't being collected right now. Once measurement is turned on at Perafly, new visits start to show up here.",
        quietTitle: "No visits in this period",
        quietText: (longer: boolean) => `As people visit your site, page views and visitors show up here.${longer ? " You can also choose a longer range." : ""}`,
        note: "Visitors is the sum of each day's unique visitors: someone who comes on two different days counts twice. Views of pages that weren't found aren't listed.",
    },
});

export const metadata: Metadata = { title: T.title };

type Query = Record<string, string | string[] | undefined>;

/* Günler UTC'dir: API günü UTC gece yarısında böler; saat dilimine çevrilirse bir önceki güne kayar */
const DAY = dateFormat({ day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const SHORT_DAY = dateFormat({ day: "numeric", month: "short", timeZone: "UTC" });
const LONG_DAY = dateFormat({ weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** Eksenin sayısı: 10.000'e varan eksende kısa biçim (10 B; 10K), altında tam sayı */
const tickText = (value: number, top: number): string => (top >= 10000 ? formatNumber(value, { notation: "compact", maximumFractionDigits: 1 }) : formatNumber(value));

/** Grafiğin verisi; bütün yazılışlar burada, sunucuda biçimlenir (../../panel/analytics/TrafficChart.tsx) */
const chartOf = (series: Analytics["series"], span: string): ChartProps => {
    const axis = axisOf(series.flatMap((point) => [point.pageViews, point.visitors]));
    return {
        days: series.map((point) => {
            const at = new Date(point.at);
            return {
                at: point.at,
                pageViews: point.pageViews,
                visitors: point.visitors,
                short: SHORT_DAY.format(at),
                long: LONG_DAY.format(at),
                pageViewsText: formatNumber(point.pageViews),
                visitorsText: formatNumber(point.visitors),
            };
        }),
        top: axis.top,
        ticks: axis.ticks.map((value) => ({ value, text: tickText(value, axis.top) })),
        // Yedi güne kadar her gün yazılır; daha uzun aralıkta beş gün (ilki, sonuncusu ve aralarındakiler)
        labels: labelIndexes(series.length, series.length <= 7 ? 7 : 5),
        label: T.chart(span),
    };
};

/** Karodaki sayı: milyonu geçince kısa biçim (1,2 Mn; 1.2M), altında tam */
const figure = (value: number): string => (value >= 1_000_000 ? formatNumber(value, { notation: "compact", maximumFractionDigits: 1 }) : formatNumber(value));

/** Yüzde, arayüzün yerel ayarıyla: "%12" ya da "12%" */
const percentText = (value: number): string => formatNumber(value / 100, { style: "percent", maximumFractionDigits: 0 });

/**
 * Sayfanın yayındaki adresi: sitenin adresi http(s) ise ve yol sitenin içinde kalıyorsa; değilse bağlantı olmaz. Yol
 * ziyaretçinin isteğinden gelir: `/\kotu.site` gibi bir yolu ayrıştırıcı `//kotu.site` okur, bu yüzden sonuç adresin
 * kökeni sitenin kökeniyle karşılaştırılır.
 */
const liveUrl = (site: string, path: string): string | null => {
    if (!/^https?:\/\//i.test(site) || !path.startsWith("/") || path.startsWith("//")) return null;
    try {
        const url = new URL(path, site);
        return url.origin === new URL(site).origin ? url.toString() : null;
    } catch {
        return null;
    }
};

/** Tarih aralığı seçici: başvurudaki gibi sağ üstte; seçenekler adres değiştirir (`?range=`), sayfa sunucuda çizilir */
function RangePicker({ range }: { range: Range }) {
    return (
        <nav aria-label={T.range} className="pfs-seg pfm-range">
            {RANGES.map((option) => (
                <Link
                    key={option}
                    href={`/admin/analytics?range=${option}`}
                    className={option === range ? "pfs-seg-opt is-on" : "pfs-seg-opt"}
                    aria-current={option === range ? "page" : undefined}
                    scroll={false}
                >
                    {T.ranges[option]}
                </Link>
            ))}
        </nav>
    );
}

/** Karonun altındaki değişim: ok ve yüzde (yeşil artış, kırmızı azalış), yanında hangi döneme göre olduğu */
function ChangeLine({ change, days }: { change: Change | null; days: number }) {
    if (!change) {
        return (
            <p className="pfm-change">
                <span className="pfm-change-figure" aria-hidden="true">
                    —
                </span>
                <span className="pfm-change-note" aria-hidden="true">
                    {T.noCompare}
                </span>
                <span className="pfa-sr">{T.noCompareText}</span>
            </p>
        );
    }
    const amount = percentText(change.percent);
    return (
        <p className={`pfm-change is-${change.direction}`}>
            <span className="pfm-change-figure" aria-hidden="true">
                {change.direction === "flat" ? null : <Icon name={change.direction === "up" ? "arrow-up" : "arrow-down"} size={12} />}
                {amount}
            </span>
            <span className="pfm-change-note" aria-hidden="true">
                {T.versus(days)}
            </span>
            <span className="pfa-sr">{T.changed(change.direction, amount, days)}</span>
        </p>
    );
}

function Tile({ label, series, value, previous, days }: { label: string; series: "views" | "visitors"; value: number | null; previous: number | null; days: number }) {
    return (
        <li className="pfm-tile">
            <p className="pfm-tile-label">
                <span className={`pfm-key is-${series}`} aria-hidden="true" />
                {label}
            </p>
            <p className="pfm-tile-value">{value === null ? "—" : figure(value)}</p>
            <ChangeLine change={changeOf(value, previous)} days={days} />
        </li>
    );
}

/** Grafiğin ekran okuyucu karşılığı: her gün bir satır */
function DayTable({ data }: { data: Analytics }) {
    return (
        <table className="pfa-sr">
            <caption>{T.table}</caption>
            <thead>
                <tr>
                    <th scope="col">{T.day}</th>
                    <th scope="col">{T.pageViews}</th>
                    <th scope="col">{T.visitors}</th>
                </tr>
            </thead>
            <tbody>
                {data.series.map((point) => (
                    <tr key={point.at}>
                        <th scope="row">{LONG_DAY.format(new Date(point.at))}</th>
                        <td>{formatNumber(point.pageViews)}</td>
                        <td>{formatNumber(point.visitors)}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

function TopList({ id, title, head, rows, empty }: { id: string; title: string; head: string; rows: readonly { key: string; label: string; href: string | null; count: number }[]; empty: string }) {
    return (
        <section aria-labelledby={id}>
            <h2 id={id} className="pfm-list-title">
                {title}
            </h2>
            {rows.length ? (
                <table className="pfm-table">
                    <thead>
                        <tr>
                            <th scope="col">{head}</th>
                            <th scope="col" className="is-num">
                                {T.views}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row) => (
                            <tr key={row.key}>
                                <td>
                                    {row.href ? (
                                        <a className="pfm-cell" href={row.href} target="_blank" rel="noopener noreferrer" title={row.label}>
                                            {row.label}
                                            <span className="pfa-sr">{T.newTab}</span>
                                        </a>
                                    ) : (
                                        <span className="pfm-cell" title={row.label}>
                                            {row.label}
                                        </span>
                                    )}
                                </td>
                                <td className="is-num">{formatNumber(row.count)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            ) : (
                <p className="pfm-none">{empty}</p>
            )}
        </section>
    );
}

/*
 * Ölçüm: sitenin trafik özeti (backend docs/API.md §23.10), rolü `analytics` izni taşıyana. Sağ üstte aralık (7, 30,
 * 90 gün; varsayılan 30), iki sayı karosu (sayfa görüntüleme, ziyaretçi; önceki aynı uzunluktaki döneme göre değişim),
 * günlük grafik, en çok görüntülenen sayfalar ve ziyaretçilerin geldiği siteler.
 *
 * Barındırıcının trafiği toplanmıyorsa (`measured: false`) sayılar yoktur: sayfa bunu bir cümleyle söyler. Aralıkta hiç
 * ziyaret yoksa karolar sıfırı gösterir, grafiğin ve listelerin yerinde boş durum durur. Hesaplar saftır
 * (../../panel/lib/analytics.ts); grafik istemcidedir (../../panel/analytics/TrafficChart.tsx).
 */
export default async function AnalyticsScreen({ searchParams }: { searchParams: Promise<Query> }) {
    const { perafly, session } = await requireSession();
    if (!canReadAnalytics(session.grants)) return <NoAccess what={T.what} permission={T.permission} />;
    const raw = (await searchParams).range;
    const range = rangeOf(Array.isArray(raw) ? raw[0] : raw);
    let data: Analytics;
    try {
        data = await perafly.analytics({ range });
    } catch (error) {
        // Rol izni oturum açıldıktan sonra kaldırıldıysa API reddeder: sayfa aynı şeyi söyler
        if (isPeraflyError(error, "forbidden")) return <NoAccess what={T.what} permission={T.permission} />;
        throw error;
    }

    if (!data.measured) {
        return (
            <div className="pfm-root">
                <PageHeader title={T.title} />
                <div className="pfm-state">
                    <Empty icon="stat" title={T.offTitle} text={T.offText} />
                </div>
            </div>
        );
    }

    const days = rangeDays(data.range);
    const series = data.series;
    const span = series.length ? DAY.formatRange(new Date(series[0].at), new Date(series[series.length - 1].at)) : null;
    const pages = data.topPages.map((row) => ({ key: row.path, label: row.path, href: liveUrl(session.project.url, row.path), count: row.pageViews }));
    const referrers = data.topReferrers.map((row) => ({ key: row.host, label: row.host, href: null, count: row.pageViews }));

    return (
        <div className="pfm-root">
            <PageHeader title={T.title} subtitle={span ? T.period(span) : undefined} actions={<RangePicker range={data.range} />} />
            <ul className="pfm-tiles">
                <Tile label={T.pageViews} series="views" value={data.pageViews} previous={data.previous?.pageViews ?? null} days={days} />
                <Tile label={T.visitors} series="visitors" value={data.visitors} previous={data.previous?.visitors ?? null} days={days} />
            </ul>
            {hasTraffic(data) ? (
                <>
                    <section className="pfm-card" aria-labelledby="pfm-daily">
                        <h2 id="pfm-daily" className="pfm-card-title">
                            {T.daily}
                        </h2>
                        <TrafficChart {...chartOf(series, span ?? "")} />
                        <DayTable data={data} />
                    </section>
                    <div className="pfm-lists">
                        <TopList id="pfm-pages" title={T.topPages} head={T.page} rows={pages} empty={T.noPages} />
                        <TopList id="pfm-referrers" title={T.topReferrers} head={T.site} rows={referrers} empty={T.noReferrers} />
                    </div>
                    <p className="pfm-note">{T.note}</p>
                </>
            ) : (
                <div className="pfm-state">
                    <Empty icon="stat" title={T.quietTitle} text={T.quietText(data.range !== RANGES[RANGES.length - 1])} />
                </div>
            )}
        </div>
    );
}
