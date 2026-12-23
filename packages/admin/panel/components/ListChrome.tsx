/*
 * Mağaza listelerinin çevresi: sayılı sekmeler, arama ve araç çubuğu, sıralama menüsü, süzgeç paneli ve sayfa satırı.
 * Hepsi sunucuda çizilir ve JavaScript'siz çalışır: arama ve süzgeç GET formudur, sıralama ve sayfalar bağlantıdır,
 * menüler `details` ögesidir. Listenin durumu adresin kendisidir (../lib/listState.ts): her parça durumu (`state`) ve
 * tanımı (`spec`) alır, bağlantıyı oradan kurar. Sayfanın verisi aynı durumdan okunur (`queryOf`).
 *
 * Kullanım (bir liste sayfası):
 *
 *   const state = parseList(await searchParams, SPEC);
 *   <CountTabs base={BASE} state={state} spec={SPEC} name="view" tabs={[{ value: "all", label, count }, …]} />
 *   <ListToolbar base={BASE} state={state} spec={SPEC} placeholder="Ürün ara">
 *       <FilterPanel … groups={[…]} />
 *       <SortMenu … options={[{ value: "-updated", label }, …]} />
 *   </ListToolbar>
 *   <DataTable … />
 *   <Pager base={BASE} state={state} spec={SPEC} total={page.total} shown={page.data.length} />
 */
import type { ReactNode } from "react";
import { Icon } from "../../editor/icons";
import { Link } from "../../editor/shell/Link";
// Yalnız bileşen: bu dosya sunucuda çizilir ve "use client" bir modülün düz işlevi (`cx` gibi) sunucuda çağrılamaz
import { LinkButton } from "../../editor/shell/ui";
import { formatNumber, texts } from "../../i18n";
import { LIST_PARAMS, filterCount, hiddenInputs, listHref, rangeOf, toggleFilter, type ListSpec, type ListState } from "../lib/listState";
import { DropDismiss, SubmitOnChange } from "./DropDismiss";
import "../styles/list.css";
import "../styles/kit.css";

const T = texts({
    tr: {
        search: "Ara",
        sort: "Sırala",
        sortedBy: (label: string) => `Sırala: ${label}`,
        filter: "Süzgeç",
        filterOn: (count: number) => `Süzgeç, ${formatNumber(count)} etkin`,
        reset: "Tümünü sıfırla",
        apply: "Uygula",
        close: "Kapat",
        range: (from: number, to: number, total: number) => `${formatNumber(from)}–${formatNumber(to)} / ${formatNumber(total)}`,
        none: "Kayıt yok",
        prev: "Önceki sayfa",
        next: "Sonraki sayfa",
        perPage: (size: number) => `Sayfada ${formatNumber(size)}`,
        size: "Sayfa boyu",
        show: "Göster",
        pages: "Sayfalar",
    },
    en: {
        search: "Search",
        sort: "Sort",
        sortedBy: (label: string) => `Sort: ${label}`,
        filter: "Filter",
        filterOn: (count: number) => `Filter, ${formatNumber(count)} active`,
        reset: "Reset all",
        apply: "Apply",
        close: "Close",
        range: (from: number, to: number, total: number) => `${formatNumber(from)}–${formatNumber(to)} of ${formatNumber(total)}`,
        none: "No results",
        prev: "Previous page",
        next: "Next page",
        perPage: (size: number) => `${formatNumber(size)} per page`,
        size: "Page size",
        show: "Show",
        pages: "Pages",
    },
});

interface ListProps {
    /** Listenin adresi, sorgusuz (`/admin/store/products`) */
    base: string;
    state: ListState;
    spec: ListSpec;
}

/** Gizli girdiler: formun değiştirmediği durum (süzgeçler, sıra, sayfa boyu) gönderimde korunur */
function Keep({ state, spec, omit }: { state: ListState; spec: ListSpec; omit: readonly string[] }) {
    return (
        <>
            {hiddenInputs(state, spec, omit).map(([name, value], index) => (
                <input key={`${name}-${index}`} type="hidden" name={name} value={value} />
            ))}
        </>
    );
}

/* ─── Sayılı sekmeler ─── */

export interface CountTab {
    /** Süzgecin değeri; boş dize süzgeci kaldırır ("Tümü") */
    value: string;
    label: string;
    /** Bilinmiyorsa verilmez */
    count?: number;
}

/**
 * Bir tek değerli süzgecin sekmeleri ("Tümü", "Gönderilmemiş", …). Sekmenin bağlantısı süzgeci değiştirir, sayfayı başa
 * alır, öteki süzgeçleri ve aramayı korur. Etkin sekme `aria-current="page"`'dir.
 */
export function CountTabs({ base, state, spec, name, tabs, label }: ListProps & { name: string; tabs: readonly CountTab[]; label: string }) {
    const current = state.filters[name]?.[0] ?? "";
    return (
        <nav className="pfc-tabs" aria-label={label}>
            <ul className="pfc-tabs-list">
                {tabs.map((tab) => (
                    <li key={tab.value || "all"}>
                        <Link
                            className="pfc-tab"
                            href={listHref(base, state, spec, { filters: { [name]: tab.value ? [tab.value] : [] } })}
                            aria-current={tab.value === current ? "page" : undefined}
                        >
                            {tab.label}
                            {tab.count !== undefined ? <span className="pfk-tab-count">{formatNumber(tab.count)}</span> : null}
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
    );
}

/* ─── Araç çubuğu ─── */

/**
 * Arama kutusu (GET formu, `q`) ve sağında araçlar (`children`: süzgeç, sıralama, sütunlar, dışa aktarma bağlantısı).
 * Enter aramayı gönderir; süzgeçler, sıra ve sayfa boyu korunur, sayfa başa döner.
 */
export function ListToolbar({ base, state, spec, placeholder, children }: ListProps & { placeholder?: string; children?: ReactNode }) {
    return (
        <div className="pfc-toolbar pfk-toolbar">
            <form className="pfk-search-form" action={base} method="get" role="search">
                <label className="pfc-search">
                    <Icon name="search" size={18} />
                    <span className="pfs-vh">{placeholder ?? T.search}</span>
                    <input
                        type="search"
                        name={LIST_PARAMS.q}
                        className="pfc-search-input"
                        placeholder={placeholder ?? T.search}
                        autoComplete="off"
                        spellCheck={false}
                        defaultValue={state.q}
                        maxLength={spec.maxQuery ?? 100}
                    />
                </label>
                <Keep state={state} spec={spec} omit={[LIST_PARAMS.q]} />
                <button type="submit" className="pfk-search-go">
                    {T.search}
                </button>
            </form>
            {children ? <div className="pfc-tools">{children}</div> : null}
            <DropDismiss />
        </div>
    );
}

/* ─── Sıralama menüsü ─── */

export interface SortOption {
    /** `spec.sorts` içindeki değer (`-updated`) */
    value: string;
    label: string;
}

/** "Sırala" menüsü: her seçenek bir bağlantıdır, seçili olan işaretlidir */
export function SortMenu({ base, state, spec, options }: ListProps & { options: readonly SortOption[] }) {
    const active = options.find((option) => option.value === state.sort);
    return (
        <details className="pfk-drop">
            <summary className="pfs-btn pfs-btn-ghost pfs-btn-lg" aria-label={active ? T.sortedBy(active.label) : T.sort}>
                <Icon name="sort" size={20} />
                <span className="pfs-btn-text">{T.sort}</span>
            </summary>
            <div className="pfk-drop-menu pfc-pop">
                <ul>
                    {options
                        .filter((option) => spec.sorts.includes(option.value))
                        .map((option) => (
                            <li key={option.value}>
                                <Link href={listHref(base, state, spec, { sort: option.value })} className="pfs-menu-item" aria-current={option.value === state.sort ? "true" : undefined}>
                                    <span className="pfc-pop-check">{option.value === state.sort ? <Icon name="check" size={16} /> : null}</span>
                                    <span className="pfs-menu-label">{option.label}</span>
                                </Link>
                            </li>
                        ))}
                </ul>
            </div>
        </details>
    );
}

/* ─── Süzgeç paneli ─── */

export interface FilterOption {
    value: string;
    label: string;
    count?: number;
}

export interface FilterGroupSpec {
    /** Süzgecin adres adı (`spec.filters` anahtarı) */
    name: string;
    label: string;
    options: readonly FilterOption[];
}

/**
 * "Süzgeç" düğmesi ve sağdan açılan panel: onay kutusu grupları, "Tümünü sıfırla" bağlantısı ve "Uygula" düğmesi. Panel
 * bir GET formudur: gönderilince adres seçilenlerle yeniden kurulur, sayfa başa döner. Tek değerli bir süzgecin grubu
 * radyo düğmeleri olur. `except` sekmelerin süzgecidir: sayıya ve sıfırlamaya girmez, gizli girdiyle korunur.
 */
export function FilterPanel({ base, state, spec, groups, except = [], title }: ListProps & { groups: readonly FilterGroupSpec[]; except?: readonly string[]; title?: string }) {
    const count = filterCount(state, [...except, ...Object.keys(state.filters).filter((name) => !groups.some((group) => group.name === name))]);
    const owned = groups.map((group) => group.name);
    const reset = listHref(base, state, spec, { filters: Object.fromEntries(owned.map((name) => [name, []])) });
    return (
        <details className="pfk-drop pfk-filter">
            <summary className="pfs-btn pfs-btn-ghost pfs-btn-lg" aria-label={count ? T.filterOn(count) : T.filter}>
                <Icon name="sliders" size={20} />
                <span className="pfs-btn-text">
                    {T.filter}
                    {count ? (
                        <>
                            {" "}
                            <span className="pfc-count">{formatNumber(count)}</span>
                        </>
                    ) : null}
                </span>
            </summary>
            <div className="pfk-sheet" role="dialog" aria-label={title ?? T.filter}>
                <form className="pfk-sheet-form" action={base} method="get">
                    <div className="pfk-sheet-head">
                        <h2 className="pfk-sheet-title">{title ?? T.filter}</h2>
                        <Link className="pfk-sheet-link" href={reset}>
                            {T.reset}
                        </Link>
                    </div>
                    <div className="pfk-sheet-body">
                        {groups.map((group) => {
                            const multi = spec.filters?.[group.name]?.multi ?? false;
                            const chosen = state.filters[group.name] ?? [];
                            return (
                                <fieldset key={group.name} className="pfk-group">
                                    <legend className="pfk-group-title">{group.label}</legend>
                                    {group.options.map((option) => (
                                        <label key={option.value} className="pfk-option">
                                            <input type={multi ? "checkbox" : "radio"} name={group.name} value={option.value} defaultChecked={chosen.includes(option.value)} />
                                            <span>{option.label}</span>
                                            {option.count !== undefined ? <span className="pfk-option-count">{formatNumber(option.count)}</span> : null}
                                        </label>
                                    ))}
                                </fieldset>
                            );
                        })}
                        <Keep state={state} spec={spec} omit={owned} />
                    </div>
                    <div className="pfk-sheet-foot">
                        <button type="submit" className="pfs-btn pfs-btn-dark pfs-btn-upper pfs-btn-block">
                            <span className="pfs-btn-text">{T.apply}</span>
                        </button>
                    </div>
                </form>
            </div>
        </details>
    );
}

/**
 * Bir süzgeç değerini açıp kapatan bağlantının adresi (çiplerle süzme, "Stokta yok" kısayolu gibi). Ad ve değer
 * tanımda yoksa adres değişmez.
 */
export const filterToggleHref = (base: string, state: ListState, spec: ListSpec, name: string, value: string): string => listHref(base, toggleFilter(state, spec, name, value), spec);

/* ─── Sayfa satırı ─── */

/** "1–50 / 120", önceki ve sonraki sayfa, sayfa boyu seçimi. Sayfa boyu değişince sayfa başa döner. */
export function Pager({ base, state, spec, total, shown }: ListProps & { total: number; shown: number }) {
    const range = rangeOf(state, total, shown);
    const sizes = spec.sizes ?? [25, 50, 100];
    return (
        <div className="pfk-pager">
            <p className="pfk-pager-range" aria-live="polite">
                {range.total ? T.range(range.from, range.to, range.total) : T.none}
            </p>
            <nav className="pfk-pager-nav" aria-label={T.pages}>
                {range.prev ? (
                    <LinkButton href={listHref(base, state, spec, { page: range.prev })} variant="outline" size="sm" icon="chevronLeft" aria-label={T.prev} />
                ) : (
                    <span className="pfs-btn pfs-btn-outline pfs-btn-sm pfs-btn-square" aria-disabled="true" aria-label={T.prev}>
                        <Icon name="chevronLeft" size={16} />
                    </span>
                )}
                {range.next ? (
                    <LinkButton href={listHref(base, state, spec, { page: range.next })} variant="outline" size="sm" icon="chevron" aria-label={T.next} />
                ) : (
                    <span className="pfs-btn pfs-btn-outline pfs-btn-sm pfs-btn-square" aria-disabled="true" aria-label={T.next}>
                        <Icon name="chevron" size={16} />
                    </span>
                )}
            </nav>
            <form className="pfk-pager-size" action={base} method="get">
                <Keep state={state} spec={spec} omit={[LIST_PARAMS.size, LIST_PARAMS.page]} />
                <span className="pfs-select-wrap">
                    <SubmitOnChange name={LIST_PARAMS.size} defaultValue={String(state.size)} aria-label={T.size} className="pfs-select">
                        {sizes.map((size) => (
                            <option key={size} value={size}>
                                {T.perPage(size)}
                            </option>
                        ))}
                    </SubmitOnChange>
                    <Icon name="chevronDown" size={14} />
                </span>
                <noscript>
                    <button type="submit" className="pfs-btn pfs-btn-outline pfs-btn-sm">
                        <span className="pfs-btn-text">{T.show}</span>
                    </button>
                </noscript>
            </form>
        </div>
    );
}
