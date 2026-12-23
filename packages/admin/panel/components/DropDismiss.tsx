"use client";

/*
 * Mağaza ekranlarının açılır menüleri ve süzgeç paneli `details` ögesidir (./ListChrome.tsx): JavaScript'siz de açılır
 * ve kapanır. Bu parça yalnız alışkanlığı tamamlar: dışarı tıklamak ve Escape açık olanı kapatır, bir menü açılınca
 * öteki kapanır, menüdeki bağlantı seçilince menü kapanır, açılan menü görünür alana yerleşir. Hiçbir şey çizmez.
 * Menüsü olan her yüzey onu koyar (liste araç çubuğu, tam ekran düzenleyici); dinleyiciler sayfada bir kez kurulur,
 * kaç kez konduğu fark etmez.
 *
 * Yerleşim: menü CSS'te düğmesinin altına mutlak konumludur; tablonun son satırlarında bu, tablonun kayan kabının
 * dışında kalır (menü kırpılır, görmek için tabloyu kaydırmak gerekir). Açılınca menü pencereye göre sabitlenir:
 * altta yer yoksa yukarı açılır, kenara taşmaz, sığmıyorsa kendi içinde kayar. Sayfa ya da tablo kayınca menü kapanır
 * (düğmesinden kopmuş bir menü kalmaz); içeriği büyüyünce (bir hata iletisi, alt satıra inen etiketler) yeniden yerleşir.
 */
import { useEffect, type ComponentProps } from "react";

const DROP = "details.pfk-drop";
const OPEN = `${DROP}[open]`;
const MENU = ":scope > .pfk-drop-menu";
/** Menünün düğmesine ve pencere kenarına uzaklığı (piksel) */
const GAP = 4;
const EDGE = 8;
/** Yerine konmuş menünün işareti: değeri, konduğu andaki yüksekliği */
const PLACED = "pfkPlaced";
const PLACEMENT = ["position", "top", "right", "bottom", "left", "max-height", "overflow-y", "overscroll-behavior"] as const;

const menuOf = (drop: Element) => drop.querySelector<HTMLElement>(MENU);

/** İçeriği değişen menüyü izler (yalnız yerine konmuşken) */
let watcher: ResizeObserver | null = null;

const unplace = (drop: Element) => {
    const menu = menuOf(drop);
    if (!menu || !menu.dataset[PLACED]) return;
    watcher?.unobserve(menu);
    for (const property of PLACEMENT) menu.style.removeProperty(property);
    delete menu.dataset[PLACED];
};

const place = (drop: HTMLDetailsElement) => {
    const menu = menuOf(drop);
    const anchor = drop.querySelector<HTMLElement>(":scope > summary");
    if (!menu || !anchor) return;
    unplace(drop);
    const at = anchor.getBoundingClientRect();
    const below = window.innerHeight - at.bottom - GAP - EDGE;
    const above = at.top - GAP - EDGE;
    const up = menu.offsetHeight > below && above > below;
    const room = Math.max(up ? above : below, 0);
    menu.style.position = "fixed";
    menu.style.right = "auto";
    menu.style.bottom = "auto";
    menu.style.top = "0";
    menu.style.left = "0";
    menu.style.maxHeight = `${room}px`;
    menu.style.overflowY = "auto";
    // Menünün sonuna gelen kaydırma sayfaya geçmez: geçseydi sayfa kayar, menü kapanırdı
    menu.style.overscrollBehavior = "contain";
    // Üstteki bir öge (dönüşümlü bir panel) sabit konumun başlangıcını kaydırmış olabilir: sıfır noktası ölçülür
    const origin = menu.getBoundingClientRect();
    const height = origin.height;
    const width = origin.width;
    const top = up ? at.top - GAP - height : at.bottom + GAP;
    const wanted = drop.classList.contains("pfk-drop-start") ? at.left : at.right - width;
    const left = Math.max(EDGE, Math.min(wanted, window.innerWidth - width - EDGE));
    menu.style.top = `${Math.round(top - origin.top)}px`;
    menu.style.left = `${Math.round(left - origin.left)}px`;
    menu.dataset[PLACED] = String(Math.round(height));
    watcher?.observe(menu);
};

const shut = (drop: HTMLDetailsElement) => {
    drop.open = false;
    unplace(drop);
};

const closeAll = (except?: Element | null) => {
    for (const open of document.querySelectorAll<HTMLDetailsElement>(OPEN)) if (open !== except) shut(open);
};

/** Dinleyicileri kurar; dönen işlev kaldırır */
const install = (): (() => void) => {
    const onClick = (event: MouseEvent) => {
        // Yol olay başlarken kurulur. Tıklanan ögeyi React bu dinleyiciden önce sayfadan çıkarmış olabilir (etiketin "×"
        // düğmesi kendi etiketini siler): `closest` o zaman menüyü bulamaz, içerideki tıklama dışarıda sayılırdı
        const path = event.composedPath();
        const at = path.findIndex((node) => node instanceof HTMLDetailsElement && node.matches(DROP));
        const inside = at < 0 ? null : (path[at] as HTMLDetailsElement);
        // Süzgeç panelinin örtüsü panelin `summary`'sidir: tıklaması zaten kapatır
        closeAll(inside);
        if (!inside) return;
        const within = path.slice(0, at);
        if (within.some((node) => node instanceof HTMLElement && node.localName === "summary" && node.parentElement === inside)) {
            // Tıklama menüyü bu olaydan sonra açar ya da kapatır: sonuç ilk çizimden önce okunur ve menü yerine konur
            requestAnimationFrame(() => (inside.open ? place(inside) : unplace(inside)));
            return;
        }
        // Menüdeki bağlantı seçilmiş bir iştir: menü kapanır. Sayfa geçişi menüyü zaten yeniden kurar; indirme ve yeni
        // sekmede açılan bağlantı sayfayı değiştirmez, menü açık kalırdı. Bağlantının kendi işi bu olayda başlamıştır
        if (within.some((node) => node instanceof HTMLAnchorElement && node.hasAttribute("href"))) requestAnimationFrame(() => shut(inside));
    };
    const onKey = (event: KeyboardEvent) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        const open = document.querySelector<HTMLDetailsElement>(OPEN);
        if (!open) return;
        // Escape açık katmanındır: tam ekran sayfayı kapatmaz (../settings/CloseOnEscape.tsx)
        event.preventDefault();
        event.stopPropagation();
        shut(open);
        open.querySelector<HTMLElement>("summary")?.focus();
    };
    // Yerine konmuş menü düğmesiyle birlikte kaymaz: sayfa, tablo ya da pencere oynayınca kapanır
    const closePlaced = (within?: Node | null) => {
        for (const open of document.querySelectorAll<HTMLDetailsElement>(OPEN)) {
            const menu = menuOf(open);
            if (!menu?.dataset[PLACED] || (within && menu.contains(within))) continue;
            shut(open);
        }
    };
    const onScroll = (event: Event) => closePlaced(event.target instanceof Node ? event.target : null);
    const onResize = () => closePlaced();
    // Yüksekliği konduğu andakinden farklıysa menü düğmesine göre yeniden yerleşir (yukarı açılan menü düğmesinin üstüne
    // büyümez). Yerleşim yüksekliği yeniden yazar: aynı ölçü ikinci kez iş çıkarmaz
    watcher =
        typeof ResizeObserver === "function"
            ? new ResizeObserver((entries) => {
                  for (const { target } of entries) {
                      const drop = target.parentElement;
                      if (!(target instanceof HTMLElement) || !(drop instanceof HTMLDetailsElement) || !drop.open || !target.dataset[PLACED]) continue;
                      if (Math.round(target.getBoundingClientRect().height) !== Number(target.dataset[PLACED])) place(drop);
                  }
              })
            : null;
    document.addEventListener("click", onClick);
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
        document.removeEventListener("click", onClick);
        window.removeEventListener("keydown", onKey, true);
        document.removeEventListener("scroll", onScroll, true);
        window.removeEventListener("resize", onResize);
        watcher?.disconnect();
        watcher = null;
    };
};

/** Sayfadaki `DropDismiss` sayısı: dinleyiciler ilkiyle kurulur, sonuncusuyla kalkar */
let mounted = 0;
let uninstall: (() => void) | null = null;

export function DropDismiss() {
    useEffect(() => {
        mounted += 1;
        if (mounted === 1) uninstall = install();
        return () => {
            mounted -= 1;
            if (mounted > 0) return;
            uninstall?.();
            uninstall = null;
        };
    }, []);
    return null;
}

/** Değişince formunu gönderen seçim kutusu (sayfa boyu); JavaScript'siz yanındaki düğmeyle gönderilir */
export function SubmitOnChange({ children, ...rest }: ComponentProps<"select">) {
    return (
        <select
            {...rest}
            onChange={(event) => {
                rest.onChange?.(event);
                event.currentTarget.form?.requestSubmit();
            }}
        >
            {children}
        </select>
    );
}
