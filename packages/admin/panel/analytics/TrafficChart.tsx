"use client";

/*
 * Ölçüm ekranının günlük grafiği (../../next/panel/analytics.tsx): sayfa görüntülemeleri ve ziyaretçiler, gün gün, tek
 * eksende iki çizgi (ikisi de sayıdır; iki ayrı ölçek yoktur).
 *
 * Çizgiler ölçeklenen bir SVG'dir: enine ve boyuna ayrı genişler, çizgiler `vector-effect` ile 2 px kalır. Eksen
 * yazıları, imleç çizgisi, noktalar ve kutu HTML'dir: SVG'nin ölçeklenmesi onları bozmasın diye yerleri yüzdeyle verilir.
 *
 * Fareyle ya da klavyeyle (grafik odaklanınca ← →, Home, End; Escape bırakır) bir gün seçilir: dikey çizgi o güne
 * oturur, kutuda o günün iki sayısı yazar. Kutu tek yol değildir: aynı sayılar sayfadaki gizli tabloda da vardır, renkler
 * ekranın sayı karolarındaki çizgi işaretleriyle adlanır. Hesaplar saftır (../lib/analytics.ts).
 *
 * Tarihler, sayılar ve grafiğin adı sunucuda biçimlenip gelir: tarayıcının tarih ve sayı kuralları (ICU sürümü)
 * sunucununkinden bir boşluk kadar farklı yazabilir; sunucunun çizdiği HTML ile tarayıcınınki aynı kalmalıdır.
 */
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { texts } from "../../i18n";
import { areaPath, linePoints, xOf, yOf } from "../lib/analytics";

const T = texts({
    tr: {
        pageViews: "Sayfa görüntüleme",
        visitors: "Ziyaretçi",
        day: (day: string, views: string, visitors: string) => `${day}: ${views} sayfa görüntüleme, ${visitors} ziyaretçi`,
    },
    en: {
        pageViews: "Page views",
        visitors: "Visitors",
        day: (day: string, views: string, visitors: string) => `${day}: ${views} page views, ${visitors} visitors`,
    },
});

/** Bir gün: sayılar ve sunucuda biçimlenmiş yazılışları */
export interface ChartDay {
    /** Günün başı (UTC) */
    at: string;
    pageViews: number;
    visitors: number;
    /** Eksendeki kısa ad ("13 Kas") */
    short: string;
    /** Kutudaki uzun ad ("13 Kasım 2026 Cum") */
    long: string;
    /** Sayıların arayüzün yerel ayarıyla yazılışı */
    pageViewsText: string;
    visitorsText: string;
}

export interface ChartProps {
    days: readonly ChartDay[];
    /** Dikey eksenin üst sınırı ve çizgileri (../lib/analytics.ts `axisOf`), yazılışlarıyla */
    top: number;
    ticks: readonly { value: number; text: string }[];
    /** Yatay eksende adı yazılan günlerin sırası (`labelIndexes`) */
    labels: readonly number[];
    /** Grafiğin erişilebilir adı */
    label: string;
}

/** SVG'nin iç ölçüsü; ekranda kabın genişliğine ve 240 px boya uzar */
const W = 1000;
const H = 240;

const percent = (value: number, whole: number): string => `${(value / whole) * 100}%`;

export function TrafficChart({ days, top: axisTop, ticks, labels, label }: ChartProps) {
    const [active, setActive] = useState<number | null>(null);
    // Klavyeyle seçilen gün ekran okuyucuya da söylenir; fare hareketi söylenmez
    const [spoken, setSpoken] = useState("");
    const count = days.length;
    if (count === 0) return null;

    const views = days.map((day) => day.pageViews);
    const visitors = days.map((day) => day.visitors);
    const left = (index: number): string => percent(xOf(index, count, W), W);
    const top = (value: number): string => percent(yOf(value, axisTop, H), H);
    const describe = (index: number): string => T.day(days[index].long, days[index].pageViewsText, days[index].visitorsText);

    const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
        const box = event.currentTarget.getBoundingClientRect();
        if (box.width <= 0) return;
        const ratio = (event.clientX - box.left) / box.width;
        setActive(Math.max(0, Math.min(count - 1, Math.round(ratio * (count - 1)))));
    };

    /** Tuşun seçtiği gün: ilk ok basışı en son günü seçer, sonrakiler bir gün sola ya da sağa; başka tuşta `null` */
    const target = (key: string): number | null => {
        if (key === "Home") return 0;
        if (key === "End") return count - 1;
        if (key !== "ArrowLeft" && key !== "ArrowRight") return null;
        if (active === null) return count - 1;
        return Math.max(0, Math.min(count - 1, active + (key === "ArrowLeft" ? -1 : 1)));
    };

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === "Escape") {
            setActive(null);
            return;
        }
        const index = target(event.key);
        if (index === null) return;
        event.preventDefault();
        setActive(index);
        setSpoken(describe(index));
    };

    const day = active === null ? null : days[active];
    // Kutu imlecin sağında durur; grafiğin sağ yarısında soluna geçer, kenardan taşmasın
    const flip = active !== null && xOf(active, count, W) > W * 0.6;

    return (
        <div className="pfm-chart">
            <div className="pfm-y" aria-hidden="true">
                {ticks.map((tick) => (
                    <span key={tick.value} className="pfm-y-tick" style={{ top: top(tick.value) }}>
                        {tick.text}
                    </span>
                ))}
            </div>
            <div className="pfm-body">
                <div
                    className="pfm-plot"
                    role="img"
                    aria-label={label}
                    tabIndex={0}
                    onPointerMove={fromPointer}
                    onPointerDown={fromPointer}
                    onPointerLeave={() => setActive(null)}
                    onKeyDown={onKeyDown}
                    onBlur={() => setActive(null)}
                >
                    <svg className="pfm-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
                        {ticks.map((tick) => (
                            <line key={tick.value} className="pfm-grid" x1={0} x2={W} y1={yOf(tick.value, axisTop, H)} y2={yOf(tick.value, axisTop, H)} vectorEffect="non-scaling-stroke" />
                        ))}
                        <path className="pfm-area" d={areaPath(views, axisTop, W, H)} />
                        <polyline className="pfm-line is-views" points={linePoints(views, axisTop, W, H)} vectorEffect="non-scaling-stroke" />
                        <polyline className="pfm-line is-visitors" points={linePoints(visitors, axisTop, W, H)} vectorEffect="non-scaling-stroke" />
                    </svg>
                    {day && active !== null ? (
                        <>
                            <span className="pfm-cross" style={{ left: left(active) }} aria-hidden="true" />
                            <span className="pfm-dot is-views" style={{ left: left(active), top: top(day.pageViews) }} aria-hidden="true" />
                            <span className="pfm-dot is-visitors" style={{ left: left(active), top: top(day.visitors) }} aria-hidden="true" />
                            <div className={flip ? "pfm-tip is-flipped" : "pfm-tip"} style={{ left: left(active) }} aria-hidden="true">
                                <p className="pfm-tip-day">{day.long}</p>
                                <p className="pfm-tip-row">
                                    <span className="pfm-key is-views" />
                                    <strong>{day.pageViewsText}</strong>
                                    <span>{T.pageViews}</span>
                                </p>
                                <p className="pfm-tip-row">
                                    <span className="pfm-key is-visitors" />
                                    <strong>{day.visitorsText}</strong>
                                    <span>{T.visitors}</span>
                                </p>
                            </div>
                        </>
                    ) : null}
                </div>
                <div className="pfm-x" aria-hidden="true">
                    {labels.map((index) => (
                        <span
                            key={index}
                            className={index === 0 && count > 1 ? "pfm-x-tick is-first" : index === count - 1 && count > 1 ? "pfm-x-tick is-last" : "pfm-x-tick"}
                            style={{ left: left(index) }}
                        >
                            {days[index].short}
                        </span>
                    ))}
                </div>
            </div>
            <p className="pfa-sr" aria-live="polite">
                {spoken}
            </p>
        </div>
    );
}
