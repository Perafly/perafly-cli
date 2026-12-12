"use client";

/*
 * Düzenleyicinin arayüz takımı: düğmeler, sekmeler, anahtarlar, kaydırıcılar, alanlar, renk seçici, panel satırları,
 * pencere, yüzen panel, açılır kutu, menü. Düzenleyicinin bütün ekranları bunlarla kurulur; kendi düğme, sekme, anahtar,
 * kaydırıcı ya da pencere CSS'i yazılmaz. Görünüş ./ui.css'tedir.
 *
 * Kurallar:
 *   - Her bileşen `.pfs` sınıflı bir atanın içinde çizilir (değişkenler oradadır). Taşınan katmanlar (pencere, yüzen
 *     panel, açılır kutu, ipucu) `document.body`'ye kendi `.pfs` kabıyla gider ve bulundukları yerin `--pfs-font`
 *     değerini o kaba kopyalar: yazı tipi yalnız düzenleyicinin kökünde tanımlıysa da katmanlarda geçerlidir.
 *   - Bileşenler denetimlidir: değer içeri girer, değişiklik `onChange` ile çıkar. Kopya tutulmaz; yalnız sayı ve renk
 *     kodu kutuları yazılırken taslak metni tutar (Enter ya da odak kaybında işlenir).
 *   - Her düğme `type="button"`dır, her etkileşim klavyeyle yapılabilir, kimlikler `useId` ile üretilir.
 *   - Katmanlar iç içe geçebilir (yüzen panelde renk seçici, pencerede menü). Dışarı tıklama ve odak hapsi iç içe
 *     katmanları içeride sayar: alt katman üst katmanına kendini bildirir (LayerContext).
 */

import {
  cloneElement,
  createContext,
  Fragment,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Link } from "./Link";
import { Icon, type IconName } from "../icons";
import "./ui.css";
import { UI_LANG } from "../lang";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    decrease: (label: string) => `${label}: azalt`,
    increase: (label: string) => `${label}: artır`,
    none: "Yok",
    saturation: "Doygunluk ve parlaklık",
    saturationValue: (saturation: number, brightness: number) => `Doygunluk %${saturation}, parlaklık %${brightness}`,
    hue: "Ton",
    opacity: "Saydamlık",
    percent: (value: number) => `%${value}`,
    hex: "Renk kodu",
    removeColor: "Rengi kaldır",
    palette: "Palet",
    custom: "Özel",
    source: "Renk kaynağı",
    close: "Kapat",
    dismiss: "İletiyi kapat",
    loading: "Yükleniyor",
  },
  en: {
    decrease: (label: string) => `${label}: decrease`,
    increase: (label: string) => `${label}: increase`,
    none: "None",
    saturation: "Saturation and brightness",
    saturationValue: (saturation: number, brightness: number) => `Saturation ${saturation}%, brightness ${brightness}%`,
    hue: "Hue",
    opacity: "Opacity",
    percent: (value: number) => `${value}%`,
    hex: "Color code",
    removeColor: "Remove color",
    palette: "Palette",
    custom: "Custom",
    source: "Color source",
    close: "Close",
    dismiss: "Dismiss message",
    loading: "Loading",
  },
});

/* ─────────────────────────────── Yardımcılar ─────────────────────────────── */

/** Sınıf adlarını birleştirir; boş olanlar atlanır */
export const cx = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join(" ");

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Adımın ondalık basamak sayısı: 0.1 → 1, 0.05 → 2, 1 → 0 */
const decimalsOf = (step: number): number => {
  const text = String(step);
  const dot = text.indexOf(".");
  return dot === -1 ? 0 : text.length - dot - 1;
};

/** Değeri adıma oturtur; kayan nokta artıkları (0.30000000000000004) basamakla kesilir */
const snap = (value: number, step: number, base = 0): number => {
  if (!(step > 0)) return value;
  const snapped = Math.round((value - base) / step) * step + base;
  return Number(snapped.toFixed(decimalsOf(step)));
};

const formatNumber = (value: number, step: number): string => (Number.isFinite(value) ? String(Number(value.toFixed(decimalsOf(step)))) : "");

/** Yazılan metindeki ilk sayı: "16 px", "0,8s", "-12°" kabul edilir */
const parseNumber = (text: string): number | null => {
  const match = /[-+]?(\d+([.,]\d*)?|[.,]\d+)/.exec(text);
  if (!match) return null;
  const value = Number(match[0].replace(",", "."));
  return Number.isFinite(value) ? value : null;
};

/** Sunucuda ve ilk (hidrasyon) çiziminde yanlış, sonra doğru: taşınan katmanlar yalnız tarayıcıda çizilir */
const subscribeNothing = () => () => {};
const useClient = (): boolean =>
  useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );

/** Klavyeyle ulaşılabilen ögeler (görünmeyenler hariç) */
const FOCUSABLE =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, [contenteditable="true"], [tabindex]:not([tabindex="-1"])';
const focusables = (root: HTMLElement): HTMLElement[] =>
  Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((element) => !element.closest("[hidden]") && element.getClientRects().length > 0);

const isFocusVisible = (element: Element | null): boolean => {
  if (!element) return false;
  try {
    return element.matches(":focus-visible");
  } catch {
    return false;
  }
};

/* ─────────────────────────────── Katmanlar ─────────────────────────────── */

/** Bir katmanın (ve içinden açılan alt katmanların) bir düğümü içerip içermediği */
interface LayerHandle {
  contains: (node: Node | null) => boolean;
  add: (child: LayerHandle) => () => void;
}

const LayerContext = createContext<LayerHandle | null>(null);

function useLayer(nodeRef: RefObject<HTMLElement | null>): LayerHandle {
  const parent = useContext(LayerContext);
  const kids = useRef<Set<LayerHandle> | null>(null);
  const handle = useMemo<LayerHandle>(
    () => ({
      contains: (node) => {
        if (!node) return false;
        if (nodeRef.current?.contains(node)) return true;
        for (const kid of kids.current ?? []) if (kid.contains(node)) return true;
        return false;
      },
      add: (kid) => {
        const set = (kids.current ??= new Set());
        set.add(kid);
        return () => {
          set.delete(kid);
        };
      },
    }),
    [nodeRef],
  );
  useEffect(() => parent?.add(handle), [parent, handle]);
  return handle;
}

/**
 * Katmanı `document.body`'ye taşır. Yerinde gizli bir işaret bırakır: kabın `--pfs-font` değeri işaretin bulunduğu
 * yerden kopyalanır (yazı tipi yalnız düzenleyicinin kökünde tanımlı olabilir, gövdede değil).
 */
function LayerPortal({ layer, children }: { layer?: LayerHandle; children: ReactNode }) {
  const client = useClient();
  const marker = useRef<HTMLSpanElement>(null);
  const adopt = useCallback((root: HTMLDivElement | null) => {
    const source = marker.current;
    if (!root || !source) return;
    const font = getComputedStyle(source).getPropertyValue("--pfs-font").trim();
    if (font) root.style.setProperty("--pfs-font", font);
  }, []);
  const content = (
    <div ref={adopt} lang={UI_LANG} className="pfs pfs-layer" data-pfb-ui="">
      {children}
    </div>
  );
  return (
    <>
      <span ref={marker} hidden />
      {client ? createPortal(layer ? <LayerContext.Provider value={layer}>{content}</LayerContext.Provider> : content, document.body) : null}
    </>
  );
}

type Side = "top" | "bottom" | "left" | "right";
type Align = "start" | "center" | "end";
const OPPOSITE: Record<Side, Side> = { top: "bottom", bottom: "top", left: "right", right: "left" };

/** Bir kutuyu çapaya göre yerleştirir: sığmazsa karşı yüze döner, pencerenin içinde kalır */
function place(anchor: DOMRect, width: number, height: number, side: Side, align: Align, gap: number): { x: number; y: number; side: Side } {
  const margin = 8;
  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;
  const fits = (s: Side): boolean => {
    if (s === "bottom") return anchor.bottom + gap + height <= vh - margin;
    if (s === "top") return anchor.top - gap - height >= margin;
    if (s === "right") return anchor.right + gap + width <= vw - margin;
    return anchor.left - gap - width >= margin;
  };
  const final = fits(side) || !fits(OPPOSITE[side]) ? side : OPPOSITE[side];
  let x: number;
  let y: number;
  if (final === "top" || final === "bottom") {
    y = final === "bottom" ? anchor.bottom + gap : anchor.top - gap - height;
    x = align === "start" ? anchor.left : align === "end" ? anchor.right - width : anchor.left + anchor.width / 2 - width / 2;
  } else {
    x = final === "right" ? anchor.right + gap : anchor.left - gap - width;
    y = align === "start" ? anchor.top : align === "end" ? anchor.bottom - height : anchor.top + anchor.height / 2 - height / 2;
  }
  return {
    x: Math.round(clamp(x, margin, Math.max(margin, vw - margin - width))),
    y: Math.round(clamp(y, margin, Math.max(margin, vh - margin - height))),
    side: final,
  };
}

/* ─────────────────────────────── Düğmeler ─────────────────────────────── */

type ButtonVariant = "dark" | "light" | "outline" | "ghost" | "blue" | "danger" | "card";

const BUTTON_ICON: Record<"sm" | "md" | "lg", number> = { sm: 14, md: 16, lg: 18 };

/** Dönen halkanın çizimi; düğmenin içinde süstür (durumu `aria-busy` bildirir) */
function SpinGlyph({ size }: { size: number }) {
  return (
    <svg className="pfs-spin" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true" focusable="false">
      <circle className="pfs-spin-track" cx="12" cy="12" r="9" />
      <path d="M21 12a9 9 0 0 0-9-9" />
    </svg>
  );
}

/**
 * dark = birincil siyah (36 yüksek, 12px/500, köşe 3, 0 13px); light = gri dolgu; outline = 1px çizgi; ghost = yalnız
 * yazı; blue = mavi dolgu; danger = beyaz üstünde kırmızı yazı (`solid` ile kırmızı dolgu); card = tuval üstündeki beyaz
 * kart düğme (gölgeli). Etkin olmayan siyah düğme örnekteki temiz "Kaydet" gibidir: gri zemin, açık yazı. `upper`
 * küçük büyük harfli işlem düğmesidir ("BÖLÜMÜ DÜZENLE"). `busy`: yazı yerinde kalır (genişlik değişmez), ortada
 * dönen halka, tıklama yok sayılır.
 */
export function Button({
  variant = "dark",
  size = "md",
  icon,
  trailing,
  block,
  busy,
  upper,
  solid,
  className,
  children,
  type,
  onClick,
  ref,
  ...rest
}: {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  icon?: IconName;
  trailing?: IconName;
  block?: boolean;
  busy?: boolean;
  upper?: boolean;
  solid?: boolean;
  ref?: Ref<HTMLButtonElement>;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const hasText = children !== undefined && children !== null && children !== false && children !== "";
  return (
    <button
      ref={ref}
      type={type ?? "button"}
      {...rest}
      onClick={busy ? undefined : onClick}
      aria-busy={busy || undefined}
      aria-disabled={busy || rest["aria-disabled"] || undefined}
      className={cx(
        "pfs-btn",
        `pfs-btn-${variant}`,
        size !== "md" && `pfs-btn-${size}`,
        !hasText && "pfs-btn-square",
        block && "pfs-btn-block",
        upper && "pfs-btn-upper",
        solid && "pfs-btn-solid",
        className,
      )}
    >
      {icon ? <Icon name={icon} size={BUTTON_ICON[size]} /> : null}
      {hasText ? <span className="pfs-btn-text">{children}</span> : null}
      {trailing ? <Icon name={trailing} size={BUTTON_ICON[size]} /> : null}
      {busy ? (
        <span className="pfs-btn-spin">
          <SpinGlyph size={BUTTON_ICON[size]} />
        </span>
      ) : null}
    </button>
  );
}

/**
 * Düğme görünümünde bağlantı. Tıklaması bir yere götüren her şey ("Düzenle", "Önizle") düğme değil bağlantıdır: yeni
 * sekmede açılabilir, adresi kopyalanabilir. `target="_blank"` yeni sekmede açar. Görünüş `Button`'ınkiyle aynıdır.
 */
export function LinkButton({
  href,
  variant = "dark",
  size = "md",
  icon,
  trailing,
  block,
  upper,
  className,
  children,
  target,
  ...rest
}: {
  href: string;
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  icon?: IconName;
  trailing?: IconName;
  block?: boolean;
  upper?: boolean;
} & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  const hasText = children !== undefined && children !== null && children !== false && children !== "";
  return (
    <Link
      href={href}
      target={target}
      rel={target === "_blank" ? "noreferrer" : undefined}
      {...rest}
      className={cx("pfs-btn", `pfs-btn-${variant}`, size !== "md" && `pfs-btn-${size}`, !hasText && "pfs-btn-square", block && "pfs-btn-block", upper && "pfs-btn-upper", className)}
    >
      {icon ? <Icon name={icon} size={BUTTON_ICON[size]} /> : null}
      {hasText ? <span className="pfs-btn-text">{children}</span> : null}
      {trailing ? <Icon name={trailing} size={BUTTON_ICON[size]} /> : null}
    </Link>
  );
}

const ICON_BUTTON_SIZE: Record<"sm" | "md" | "lg", number> = { sm: 16, md: 18, lg: 20 };

/**
 * Kare simge düğmesi; adı (`label`) ipucunda görünür. `keys` ipucuna tuş çipleri ekler. `active` basılı/açık durumudur
 * (verilirse `aria-pressed` olur). `variant: "card"` tuval üstündeki gölgeli beyaz karedir. `tip={false}` ipucunu kapatır.
 * `off`: düğme şu an çalışmaz ve nedeni budur. Gerçek `disabled` düğme ipucu gösteremez; `off` düğmeyi odaklanabilir
 * bırakır (`aria-disabled`), tıklamayı yok sayar ve ipucunda adın yerine nedeni söyler.
 */
export function IconButton({
  icon,
  label,
  keys,
  tip = "bottom",
  active,
  tone = "default",
  size = "md",
  variant = "plain",
  off,
  className,
  type,
  onClick,
  ref,
  ...rest
}: {
  icon: IconName;
  label: string;
  keys?: readonly string[];
  tip?: Side | false;
  active?: boolean;
  tone?: "default" | "danger" | "blue";
  size?: "sm" | "md" | "lg";
  variant?: "plain" | "card";
  off?: string;
  ref?: Ref<HTMLButtonElement>;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label">) {
  const button = (
    <button
      ref={ref}
      type={type ?? "button"}
      {...rest}
      onClick={off ? undefined : onClick}
      aria-disabled={off ? true : rest["aria-disabled"]}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      className={cx(
        "pfs-ibtn",
        size !== "md" && `pfs-ibtn-${size}`,
        variant === "card" && "pfs-ibtn-card",
        tone !== "default" && `pfs-ibtn-${tone}`,
        active && "is-active",
        off && "is-off",
        className,
      )}
    >
      <Icon name={icon} size={ICON_BUTTON_SIZE[size]} />
    </button>
  );
  if (tip === false) return button;
  return (
    <TipAnchor label={off ?? label} keys={off ? undefined : keys} side={tip} describe={Boolean(off)}>
      {button}
    </TipAnchor>
  );
}

/** Simge düğmesi görünümünde bağlantı (üst çubuktaki "Site stilleri", "Önizle"); adı ipucunda görünür */
export function IconLink({
  href,
  icon,
  label,
  tip = "bottom",
  size = "md",
  active,
  className,
  target,
  ...rest
}: {
  href: string;
  icon: IconName;
  label: string;
  tip?: Side | false;
  size?: "sm" | "md" | "lg";
  active?: boolean;
} & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "aria-label">) {
  const link = (
    <Link
      href={href}
      target={target}
      rel={target === "_blank" ? "noreferrer" : undefined}
      {...rest}
      aria-label={label}
      aria-current={active ? "true" : undefined}
      className={cx("pfs-ibtn", size !== "md" && `pfs-ibtn-${size}`, active && "is-active", className)}
    >
      <Icon name={icon} size={ICON_BUTTON_SIZE[size]} />
    </Link>
  );
  if (tip === false) return link;
  return (
    <TipAnchor label={label} side={tip} describe={false}>
      {link}
    </TipAnchor>
  );
}

/* ─────────────────────────────── İpucu ─────────────────────────────── */

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="pfs-kbd">{children}</kbd>;
}

/**
 * İpucunun kendisi. Çocuğu sarmalayan `display: contents` bir öğe olayları dinler: çocuğun yerleşimine dokunmaz.
 * `describe`: ipucu çocuğun açıklamasıdır (`aria-describedby`). Simge düğmesinde adı zaten `aria-label`'dır: bağlanmaz.
 */
function TipAnchor({ label, keys, side, describe, children }: { label: string; keys?: readonly string[]; side: Side; describe: boolean; children: ReactElement }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);

  const hide = () => {
    window.clearTimeout(timer.current);
    setOpen(false);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useLayoutEffect(() => {
    if (!open) return;
    const target = wrap.current?.firstElementChild;
    const element = bubble.current;
    if (!target || !element) return;
    const at = place(target.getBoundingClientRect(), element.offsetWidth, element.offsetHeight, side, "center", 6);
    element.style.left = `${at.x}px`;
    element.style.top = `${at.y}px`;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open, side, label]);

  const child =
    describe && isValidElement<{ "aria-describedby"?: string }>(children)
      ? cloneElement(children, { "aria-describedby": cx(children.props["aria-describedby"], open && id) || undefined })
      : children;

  return (
    <span
      ref={wrap}
      className="pfs-tip-anchor"
      onPointerEnter={(event) => {
        // Dokunmatikte ipucu yok: basılı tutmak tıklamayla karışır
        if (event.pointerType !== "mouse") return;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setOpen(true), 350);
      }}
      onPointerLeave={hide}
      onPointerDown={hide}
      onFocus={(event) => {
        if (isFocusVisible(event.target)) setOpen(true);
      }}
      onBlur={hide}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          // Yalnız ipucu kapanır; içinde bulunduğu panel değil
          event.stopPropagation();
          hide();
        }
      }}
    >
      {child}
      {open ? (
        <LayerPortal>
          <div ref={bubble} id={id} role="tooltip" className="pfs-tip">
            <span>{label}</span>
            {keys?.length ? (
              <span className="pfs-tip-keys">
                {keys.map((key) => (
                  <Kbd key={key}>{key}</Kbd>
                ))}
              </span>
            ) : null}
          </div>
        </LayerPortal>
      ) : null}
    </span>
  );
}

/** Koyu ipucu; isteğe bağlı tuş çipleriyle. ~350 ms üzerinde durunca ya da klavye odağında görünür. Çocuk tek ögedir. */
export function Tooltip({ label, keys, side = "top", children }: { label: string; keys?: readonly string[]; side?: Side; children: ReactElement }) {
  return (
    <TipAnchor label={label} keys={keys} side={side} describe>
      {children}
    </TipAnchor>
  );
}

/* ─────────────────────────────── Sekmeler ve parçalı seçici ─────────────────────────────── */

/** Ok tuşlarıyla bir sonraki sıra; `null`: tuş bizim değil */
const nextIndex = (key: string, current: number, count: number): number | null => {
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return (current + 1) % count;
    case "ArrowLeft":
    case "ArrowUp":
      return (current - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
};

/** `data-index`'i olan kardeşlerden birine odaklanır */
const focusIndex = (root: HTMLElement | null, index: number) => {
  root?.querySelector<HTMLElement>(`[data-index="${index}"]`)?.focus();
};

/**
 * Altı çizili yazı sekmeleri (panel başlığı: "Tasarım | Arka Plan | Renkler"). Ok tuşları sekmeyi değiştirir.
 * Pencerenin sol sütununda (`Modal` `aside`) alt alta dizilir.
 */
export function Tabs<T extends string>({ tabs, value, onChange, label, stretch }: { tabs: readonly { id: T; label: string }[]; value: T; onChange: (id: T) => void; label: string; stretch?: boolean }) {
  const base = useId();
  const list = useRef<HTMLDivElement>(null);
  const selected = tabs.findIndex((tab) => tab.id === value);
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const current = Number((event.target as HTMLElement).dataset.index ?? selected);
    const next = nextIndex(event.key, Number.isNaN(current) ? 0 : current, tabs.length);
    if (next === null || tabs.length === 0) return;
    event.preventDefault();
    onChange(tabs[next].id);
    focusIndex(list.current, next);
  };
  return (
    <div ref={list} role="tablist" aria-label={label} className={cx("pfs-tabs", stretch && "pfs-tabs-stretch")} onKeyDown={onKeyDown}>
      {tabs.map((tab, index) => {
        const isSelected = index === selected;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${base}-${index}`}
            data-index={index}
            aria-selected={isSelected}
            tabIndex={isSelected || (selected === -1 && index === 0) ? 0 : -1}
            className={cx("pfs-tab", isSelected && "is-selected")}
            onClick={() => onChange(tab.id)}
          >
            <span className="pfs-tab-text">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Parçalı seçici (gri yol, seçili parça beyaz). `iconOnly`: yalnız simgeler, adları ipucunda. `value` `null` olabilir. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  iconOnly,
  size = "md",
  block,
}: {
  options: readonly { value: T; label: string; icon?: IconName }[];
  value: T | null;
  onChange: (value: T) => void;
  label: string;
  iconOnly?: boolean;
  size?: "sm" | "md";
  block?: boolean;
}) {
  const group = useRef<HTMLDivElement>(null);
  const selected = options.findIndex((option) => option.value === value);
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const current = Number((event.target as HTMLElement).dataset.index ?? selected);
    const next = nextIndex(event.key, Number.isNaN(current) ? 0 : current, options.length);
    if (next === null || options.length === 0) return;
    event.preventDefault();
    onChange(options[next].value);
    focusIndex(group.current, next);
  };
  return (
    <div ref={group} role="radiogroup" aria-label={label} className={cx("pfs-seg", size === "sm" && "pfs-seg-sm", block && "pfs-seg-block", iconOnly && "pfs-seg-icons")} onKeyDown={onKeyDown}>
      {options.map((option, index) => {
        const on = index === selected;
        const showIcon = Boolean(option.icon);
        const iconOnlyHere = Boolean(iconOnly && option.icon);
        const button = (
          <button
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={iconOnlyHere ? option.label : undefined}
            data-index={index}
            tabIndex={on || (selected === -1 && index === 0) ? 0 : -1}
            className={cx("pfs-seg-opt", on && "is-on")}
            onClick={() => onChange(option.value)}
          >
            {showIcon && option.icon ? <Icon name={option.icon} size={size === "sm" ? 16 : 18} /> : null}
            {iconOnlyHere ? null : <span>{option.label}</span>}
          </button>
        );
        return iconOnlyHere ? (
          <TipAnchor key={option.value} label={option.label} side="bottom" describe={false}>
            {button}
          </TipAnchor>
        ) : (
          <Fragment key={option.value}>{button}</Fragment>
        );
      })}
    </div>
  );
}

/* ─────────────────────────────── Anahtar, kaydırıcı, sayı ─────────────────────────────── */

/** Anahtar. `label` erişilebilir addır; görünen etiketi `Row` çizer (`Row htmlFor` ile `id` eşleşirse etikete tıklamak da değiştirir). */
export function Toggle({ checked, onChange, label, id, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label: string; id?: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" id={id} aria-checked={checked} aria-label={label} disabled={disabled} className={cx("pfs-toggle", checked && "is-on")} onClick={() => onChange(!checked)}>
      <span className="pfs-toggle-knob" aria-hidden="true" />
    </button>
  );
}

/**
 * Sayı girdisi: yazılırken taslak metin tutar, Enter ya da odak kaybında işler, sınırlara kırpar ve adıma oturtur.
 * Yukarı/aşağı ok bir adım (Shift ile on adım), Escape taslağı bırakır. `inlineUnit`: birim metnin içinde ("100%").
 */
function NumberInput({
  value,
  onChange,
  min,
  max,
  step,
  unit,
  label,
  inlineUnit,
  disabled,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step: number;
  unit: string;
  label: string;
  inlineUnit?: boolean;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const low = min ?? -Infinity;
  const high = max ?? Infinity;
  const shown = draft ?? `${formatNumber(value, step)}${inlineUnit ? unit : ""}`;
  const settle = (next: number) => {
    const result = snap(clamp(next, low, high), step, min ?? 0);
    if (result !== value) onChange(result);
  };
  const commit = () => {
    if (draft === null) return;
    const parsed = parseNumber(draft);
    setDraft(null);
    if (parsed !== null) settle(parsed);
  };
  return (
    <input
      type="text"
      inputMode="decimal"
      role="spinbutton"
      className="pfs-num-input"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuetext={`${formatNumber(value, step)}${unit}`}
      autoComplete="off"
      spellCheck={false}
      disabled={disabled}
      value={shown}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
        } else if (event.key === "Escape" && draft !== null) {
          event.stopPropagation();
          setDraft(null);
        } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          event.preventDefault();
          const from = draft === null ? value : (parseNumber(draft) ?? value);
          setDraft(null);
          settle(from + (event.key === "ArrowUp" ? 1 : -1) * step * (event.shiftKey ? 10 : 1));
        }
      }}
    />
  );
}

/** İnce yollu kaydırıcı ve sağında düzenlenebilir değer kutusu ("100%", "0.8s") */
export function Slider({ value, min, max, step = 1, onChange, label, unit = "", disabled }: { value: number; min: number; max: number; step?: number; onChange: (value: number) => void; label: string; unit?: string; disabled?: boolean }) {
  const current = clamp(value, min, max);
  const percent = max > min ? ((current - min) / (max - min)) * 100 : 0;
  // Değer kutusu aralığın en uzun değerini sığdırır: "-0.025em" 60 px'lik kutuya sığmaz
  const decimals = decimalsOf(step);
  const chars = (min < 0 ? 1 : 0) + String(Math.trunc(Math.max(Math.abs(min), Math.abs(max)))).length + (decimals ? decimals + 1 : 0) + unit.length;
  const width = Math.round(chars * 8.2) + 14;
  return (
    <div className={cx("pfs-slider", disabled && "is-disabled")}>
      <input
        type="range"
        className="pfs-range"
        min={min}
        max={max}
        step={step}
        value={current}
        disabled={disabled}
        aria-label={label}
        aria-valuetext={`${formatNumber(current, step)}${unit}`}
        style={{ "--pfs-pct": `${percent}%` } as CSSProperties}
        onChange={(event) => onChange(snap(Number(event.target.value), step, min))}
      />
      <span className="pfs-num-field" style={width > 60 ? { width } : undefined}>
        <NumberInput value={value} onChange={onChange} min={min} max={max} step={step} unit={unit} label={label} inlineUnit disabled={disabled} />
      </span>
    </div>
  );
}

/** Sayı kutusu; `stepper` − / + düğmeleri ekler ("Temel boyut 16 px − +"). Oklar adım atar, Enter ya da odak kaybında işler, kırpar. */
export function NumberBox({ value, onChange, min, max, step = 1, unit, label, stepper, width }: { value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number; unit?: string; label: string; stepper?: boolean; width?: number }) {
  const nudge = (direction: 1 | -1) => {
    const next = snap(clamp(value + direction * step, min ?? -Infinity, max ?? Infinity), step, min ?? 0);
    if (next !== value) onChange(next);
  };
  return (
    <div className={cx("pfs-num", stepper && "pfs-num-stepper")}>
      <label className="pfs-num-field" style={width ? { width } : undefined}>
        <NumberInput value={value} onChange={onChange} min={min} max={max} step={step} unit={unit ? ` ${unit}` : ""} label={label} />
        {unit ? (
          <span className="pfs-num-unit" aria-hidden="true">
            {unit}
          </span>
        ) : null}
      </label>
      {stepper ? (
        <>
          <IconButton icon="minus" label={T.decrease(label)} size="sm" tip={false} disabled={min !== undefined && value <= min} onClick={() => nudge(-1)} />
          <IconButton icon="plus" label={T.increase(label)} size="sm" tip={false} disabled={max !== undefined && value >= max} onClick={() => nudge(1)} />
        </>
      ) : null}
    </div>
  );
}

/* ─────────────────────────────── Seçim ve metin ─────────────────────────────── */

/** Biçimlenmiş doğal açılır seçim (gri dolgu, sağda ok) */
export function SelectBox<T extends string>({ value, options, onChange, label, block }: { value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void; label: string; block?: boolean }) {
  return (
    <span className={cx("pfs-select-wrap", block && "is-block")}>
      <select
        className="pfs-select"
        value={value}
        aria-label={label}
        onChange={(event) => {
          const next = options.find((option) => option.value === event.target.value);
          if (next) onChange(next.value);
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <Icon name="chevronDown" size={14} />
    </span>
  );
}

/**
 * Gri dolgulu metin kutusu (md 44 yüksek). `native`: girdi `data-pfe-native` taşır (düzenleyicinin geri alma kısayolu
 * böyle girdileri atlar). `onEnter` tek satırda Enter'da çalışır. `trailing` sağ uçtaki parça (simge düğmesi, birim).
 * `disabled` kutuyu kapatır (soluk, odak almaz); `readOnly` değeri gösterir ama değiştirtmez (seçilip kopyalanabilir).
 */
export function TextBox({
  value,
  onChange,
  label,
  placeholder,
  icon,
  trailing,
  multiline,
  rows = 3,
  invalid,
  maxLength,
  autoFocus,
  onEnter,
  type = "text",
  native,
  id,
  size = "md",
  disabled,
  readOnly,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  icon?: IconName;
  trailing?: ReactNode;
  multiline?: boolean;
  rows?: number;
  invalid?: boolean;
  maxLength?: number;
  autoFocus?: boolean;
  onEnter?: () => void;
  type?: "text" | "search" | "url";
  native?: boolean;
  id?: string;
  size?: "sm" | "md";
  disabled?: boolean;
  readOnly?: boolean;
}) {
  const ownId = useId();
  const inputId = id ?? ownId;
  return (
    <div
      className={cx("pfs-field", size === "sm" && "pfs-field-sm", multiline && "pfs-field-multi", invalid && "is-invalid", disabled && "is-disabled", readOnly && "is-readonly")}
      onPointerDown={(event) => {
        // Kutunun boş yerine (ya da simgeye) tıklamak girdiye odaklanır
        if (disabled) return;
        if (event.target instanceof Element && event.target.closest("button, a, input, textarea, select")) return;
        event.preventDefault();
        event.currentTarget.querySelector<HTMLElement>(".pfs-input")?.focus();
      }}
    >
      {icon ? <Icon name={icon} size={size === "sm" ? 16 : 18} /> : null}
      {multiline ? (
        <textarea
          id={inputId}
          className="pfs-input"
          value={value}
          rows={rows}
          aria-label={label}
          aria-invalid={invalid || undefined}
          placeholder={placeholder}
          maxLength={maxLength}
          autoFocus={autoFocus}
          disabled={disabled}
          readOnly={readOnly}
          data-pfe-native={native ? "" : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          id={inputId}
          className="pfs-input"
          type={type}
          value={value}
          aria-label={label}
          aria-invalid={invalid || undefined}
          placeholder={placeholder}
          maxLength={maxLength}
          autoFocus={autoFocus}
          autoComplete="off"
          disabled={disabled}
          readOnly={readOnly}
          data-pfe-native={native ? "" : undefined}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={
            onEnter
              ? (event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    onEnter();
                  }
                }
              : undefined
          }
        />
      )}
      {trailing ? <span className="pfs-field-trail">{trailing}</span> : null}
    </div>
  );
}

/* ─────────────────────────────── Renk ─────────────────────────────── */

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const HEX_RE = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

function parseHex(text: string): Rgba | null {
  const match = HEX_RE.exec(text.trim());
  if (!match) return null;
  const digits = match[1].length <= 4 ? Array.from(match[1], (char) => char + char).join("") : match[1];
  const channel = (index: number) => parseInt(digits.slice(index, index + 2), 16);
  return { r: channel(0), g: channel(2), b: channel(4), a: digits.length === 8 ? channel(6) / 255 : 1 };
}

function parseRgb(text: string): Rgba | null {
  const match = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/i.exec(text.trim());
  if (!match) return null;
  const alpha = match[4] === undefined ? 1 : Number(match[4]) / (match[5] ? 100 : 1);
  return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: clamp(alpha, 0, 1) };
}

const parseColor = (text: string): Rgba | null => parseHex(text) ?? parseRgb(text);

const hex2 = (value: number): string => Math.round(clamp(value, 0, 255)).toString(16).padStart(2, "0");

/** `#rrggbb`; `withAlpha` ve saydamlık varsa `#rrggbbaa` */
const toHex = ({ r, g, b, a }: Rgba, withAlpha: boolean): string => `#${hex2(r)}${hex2(g)}${hex2(b)}${withAlpha && a < 1 ? hex2(a * 255) : ""}`;

function rgbToHsv({ r, g, b }: Rgba): { h: number; s: number; v: number } {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const delta = max - Math.min(red, green, blue);
  let hue = 0;
  if (delta > 0) {
    if (max === red) hue = ((green - blue) / delta) % 6;
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }
  return { h: hue, s: max === 0 ? 0 : delta / max, v: max };
}

function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6;
    return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
  };
  return { r: channel(5), g: channel(3), b: channel(1) };
}

const sameRgb = (left: { r: number; g: number; b: number }, right: { r: number; g: number; b: number }): boolean =>
  Math.round(left.r) === Math.round(right.r) && Math.round(left.g) === Math.round(right.g) && Math.round(left.b) === Math.round(right.b);

/** Sitenin paleti, renk seçicide: `@1`…`@5` ve karşılık gelen renk */
export type Palette = readonly { token: string; color: string; label: string }[];

/** Değerin görünüşü: kutuda çizilecek renk, okunacak ad ve (çözülebiliyorsa) kanalları */
function describeColor(value: string, palette: Palette | undefined): { css: string | null; text: string; rgba: Rgba | null } {
  if (value === "") return { css: null, text: T.none, rgba: null };
  const entry = palette?.find((item) => item.token === value);
  if (entry) return { css: entry.color, text: entry.label, rgba: parseColor(entry.color) };
  const rgba = parseColor(value);
  if (!rgba) return { css: value, text: value, rgba: null };
  const hex = toHex({ ...rgba, a: 1 }, false).toUpperCase();
  return { css: toHex(rgba, true), text: rgba.a < 1 ? `${hex} · ${Math.round(rgba.a * 100)}%` : hex, rgba };
}

function SwatchButton({ label, color, selected, onClick }: { label: string; color: string | null; selected: boolean; onClick: () => void }) {
  return (
    <TipAnchor label={label} side="top" describe={false}>
      <button type="button" className={cx("pfs-swatch-btn", color === null && "is-none")} style={color ? ({ "--pfs-sw": color } as CSSProperties) : undefined} aria-label={label} aria-pressed={selected} onClick={onClick} />
    </TipAnchor>
  );
}

/** Özel renk: doygunluk/parlaklık karesi, ton ve (istenirse) saydamlık kaydırıcısı, renk kodu ve yüzde kutusu */
function CustomColor({ value, onChange, palette, alpha, allowNone }: { value: string; onChange: (value: string) => void; palette?: Palette; alpha: boolean; allowNone: boolean }) {
  const current = describeColor(value, palette).rgba ?? { r: 255, g: 255, b: 255, a: 1 };
  const hsv = rgbToHsv(current);
  // Gri ya da siyahta ton kaybolur: kullanıcının son seçtiği ton, renk onunla aynıysa korunur (değerin kopyası değil)
  const [hueHint, setHueHint] = useState<number | null>(null);
  const hue = hueHint !== null && sameRgb(hsvToRgb(hueHint, hsv.s, hsv.v), current) ? hueHint : hsv.h;
  const opacity = alpha ? current.a : 1;
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const hexShown = hexDraft ?? toHex(current, false).slice(1).toUpperCase();

  const emit = (h: number, s: number, v: number, a: number) => {
    setHueHint(h);
    onChange(toHex({ ...hsvToRgb(h, s, v), a }, alpha));
  };

  const pickAt = (element: HTMLElement, clientX: number, clientY: number) => {
    const box = element.getBoundingClientRect();
    emit(hue, clamp((clientX - box.left) / box.width, 0, 1), clamp(1 - (clientY - box.top) / box.height, 0, 1), opacity);
  };

  const commitHex = () => {
    if (hexDraft === null) return;
    const parsed = parseHex(hexDraft);
    const typedAlpha = /^#?([0-9a-f]{4}|[0-9a-f]{8})$/i.test(hexDraft.trim());
    setHexDraft(null);
    if (!parsed) return;
    onChange(toHex({ ...parsed, a: alpha ? (typedAlpha ? parsed.a : opacity) : 1 }, alpha));
  };

  const solid = toHex(current, false);
  return (
    <>
      <div
        className="pfs-sv"
        role="slider"
        tabIndex={0}
        aria-label={T.saturation}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(hsv.s * 100)}
        aria-valuetext={T.saturationValue(Math.round(hsv.s * 100), Math.round(hsv.v * 100))}
        style={{ "--pfs-hue": Math.round(hue) } as CSSProperties}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          event.currentTarget.focus({ preventScroll: true });
          pickAt(event.currentTarget, event.clientX, event.clientY);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) pickAt(event.currentTarget, event.clientX, event.clientY);
        }}
        onKeyDown={(event) => {
          const amount = event.shiftKey ? 0.1 : 0.01;
          let { s, v } = hsv;
          if (event.key === "ArrowLeft") s -= amount;
          else if (event.key === "ArrowRight") s += amount;
          else if (event.key === "ArrowUp") v += amount;
          else if (event.key === "ArrowDown") v -= amount;
          else return;
          event.preventDefault();
          emit(hue, clamp(s, 0, 1), clamp(v, 0, 1), opacity);
        }}
      >
        <span className="pfs-sv-thumb" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, "--pfs-sw": solid } as CSSProperties} />
      </div>
      <input type="range" className="pfs-range pfs-hue" min={0} max={360} step={1} value={Math.round(hue)} aria-label={T.hue} onChange={(event) => emit(Number(event.target.value), hsv.s, hsv.v, opacity)} />
      {alpha ? (
        <input
          type="range"
          className="pfs-range pfs-alpha"
          min={0}
          max={100}
          step={1}
          value={Math.round(opacity * 100)}
          aria-label={T.opacity}
          aria-valuetext={T.percent(Math.round(opacity * 100))}
          style={{ "--pfs-rgb": `${Math.round(current.r)} ${Math.round(current.g)} ${Math.round(current.b)}` } as CSSProperties}
          onChange={(event) => emit(hue, hsv.s, hsv.v, Number(event.target.value) / 100)}
        />
      ) : null}
      <div className="pfs-picker-row">
        <div className="pfs-field pfs-field-sm">
          <span className="pfs-picker-hash" aria-hidden="true">
            #
          </span>
          <input
            className="pfs-input"
            value={hexShown}
            aria-label={T.hex}
            maxLength={alpha ? 9 : 7}
            autoComplete="off"
            spellCheck={false}
            data-pfe-native=""
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => setHexDraft(event.target.value)}
            onBlur={commitHex}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commitHex();
              } else if (event.key === "Escape" && hexDraft !== null) {
                event.stopPropagation();
                setHexDraft(null);
              }
            }}
          />
        </div>
        {alpha ? (
          <span className="pfs-num-field">
            <NumberInput value={Math.round(opacity * 100)} onChange={(percent) => emit(hue, hsv.s, hsv.v, percent / 100)} min={0} max={100} step={1} unit="%" label={T.opacity} inlineUnit />
          </span>
        ) : null}
      </div>
      {allowNone && !palette?.length ? (
        <Button variant="ghost" size="sm" icon="close" onClick={() => onChange("")} disabled={value === ""}>
          {T.removeColor}
        </Button>
      ) : null}
    </>
  );
}

function ColorPicker({ value, onChange, palette, allowNone, alpha }: { value: string; onChange: (value: string) => void; palette?: Palette; allowNone: boolean; alpha: boolean }) {
  const hasPalette = Boolean(palette?.length);
  const fromPalette = value === "" || Boolean(palette?.some((item) => item.token === value));
  const [tab, setTab] = useState<"palette" | "custom">(hasPalette && fromPalette ? "palette" : "custom");
  return (
    <div className="pfs-picker">
      {hasPalette ? (
        <Tabs
          tabs={[
            { id: "palette", label: T.palette },
            { id: "custom", label: T.custom },
          ]}
          value={tab}
          onChange={setTab}
          label={T.source}
          stretch
        />
      ) : null}
      {hasPalette && tab === "palette" ? (
        <div className="pfs-palette" role="group" aria-label={T.palette}>
          {allowNone ? <SwatchButton label={T.none} color={null} selected={value === ""} onClick={() => onChange("")} /> : null}
          {palette?.map((item) => (
            <SwatchButton key={item.token} label={item.label} color={item.color} selected={value === item.token} onClick={() => onChange(item.token)} />
          ))}
        </div>
      ) : (
        <CustomColor value={value} onChange={onChange} palette={palette} alpha={alpha} allowNone={allowNone} />
      )}
    </div>
  );
}

/**
 * Renk: bir renk kutusu düğmesi; açılır kutuda "Palet" (verilen renkler) | "Özel" (doygunluk/parlaklık karesi, ton,
 * renk kodu, `alpha` ile saydamlık). Değer `""` (yok; `allowNone` ile), `#rrggbb` / `#rrggbbaa` ya da paletteki bir
 * `token`'ın kendisidir ("@3").
 */
export function ColorField({ value, onChange, label, palette, allowNone = false, alpha = false }: { value: string; onChange: (value: string) => void; label: string; palette?: Palette; allowNone?: boolean; alpha?: boolean }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const shown = describeColor(value, palette);
  return (
    <>
      <button ref={anchor} type="button" className="pfs-color" aria-label={`${label}: ${shown.text}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((was) => !was)}>
        <span className={cx("pfs-swatch", shown.css === null && "is-none")} style={shown.css ? ({ "--pfs-sw": shown.css } as CSSProperties) : undefined} aria-hidden="true" />
        <span className="pfs-color-text" aria-hidden="true">
          {shown.text}
        </span>
      </button>
      <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} label={label} side="bottom" align="end" width={256}>
        <ColorPicker value={value} onChange={onChange} palette={palette} allowNone={allowNone} alpha={alpha} />
      </Popover>
    </>
  );
}

/* ─────────────────────────────── Panel satırları ─────────────────────────────── */

/** (i) simgesi; açıklaması ipucundadır */
export function InfoDot({ text }: { text: string }) {
  return (
    <TipAnchor label={text} side="top" describe={false}>
      <button type="button" className="pfs-info" aria-label={text}>
        <Icon name="info" size={14} />
      </button>
    </TipAnchor>
  );
}

/** Panel satırı: solda etiket, sağda denetim, en az 44 yüksek. `stack`: denetim etiketin altında. `info` (i) ipucu ekler. */
export function Row({ label, info, htmlFor, children, stack, hint }: { label: ReactNode; info?: string; htmlFor?: string; children?: ReactNode; stack?: boolean; hint?: ReactNode }) {
  return (
    <div className={cx("pfs-row", stack && "pfs-row-stack")}>
      <div className="pfs-row-main">
        <div className="pfs-row-head">
          {htmlFor ? (
            <label htmlFor={htmlFor} className="pfs-row-label">
              {label}
            </label>
          ) : (
            <span className="pfs-row-label">{label}</span>
          )}
          {info ? <InfoDot text={info} /> : null}
        </div>
        {children !== undefined && children !== null ? <div className="pfs-row-control">{children}</div> : null}
      </div>
      {hint ? <div className="pfs-row-hint">{hint}</div> : null}
    </div>
  );
}

/** Küçük büyük harfli başlıklı (11px, "IZGARA") grup; sağda isteğe bağlı işlem. `divider` üste çizgi çeker. */
export function Group({ title, action, children, divider }: { title?: string; action?: ReactNode; children: ReactNode; divider?: boolean }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={title ? id : undefined} className={cx("pfs-group", divider && "pfs-group-divider")}>
      {title || action ? (
        <div className="pfs-group-head">
          {title ? (
            <h3 id={id} className="pfs-group-title">
              {title}
            </h3>
          ) : null}
          {action ? <div className="pfs-group-action">{action}</div> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

/** Alt görünüme geçen satır: etiket, isteğe bağlı değer, ok */
export function DrillRow({ label, value, icon, onClick, disabled }: { label: string; value?: ReactNode; icon?: IconName; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="pfs-drill" onClick={onClick} disabled={disabled}>
      {icon ? <Icon name={icon} size={18} /> : null}
      <span className="pfs-drill-label">{label}</span>
      {value !== undefined && value !== null ? <span className="pfs-drill-value">{value}</span> : null}
      <span className="pfs-drill-chev">
        <Icon name="chevron" size={16} />
      </span>
    </button>
  );
}

/** Büyük harfli, simgeli işlem satırı ("SAYFAYI ÇOĞALT") */
export function ActionRow({ label, icon, onClick, tone = "default", disabled }: { label: string; icon?: IconName; onClick: () => void; tone?: "default" | "danger"; disabled?: boolean }) {
  return (
    <button type="button" className={cx("pfs-action", tone === "danger" && "is-danger")} onClick={onClick} disabled={disabled}>
      {icon ? <Icon name={icon} size={16} /> : null}
      <span>{label}</span>
    </button>
  );
}

/* ─────────────────────────────── Kalıp pencere ─────────────────────────────── */

/** Açık pencere sayısı gövdede tutulur: iç içe pencerelerde kaydırma kilidi en sonuncusu kapanınca kalkar */
function lockBodyScroll(): () => void {
  const body = document.body;
  const count = Number(body.dataset.pfsLock ?? "0");
  if (count === 0) {
    body.dataset.pfsOverflow = body.style.overflow;
    body.style.overflow = "hidden";
  }
  body.dataset.pfsLock = String(count + 1);
  return () => {
    const left = Number(body.dataset.pfsLock ?? "1") - 1;
    if (left > 0) {
      body.dataset.pfsLock = String(left);
      return;
    }
    body.style.overflow = body.dataset.pfsOverflow ?? "";
    delete body.dataset.pfsLock;
    delete body.dataset.pfsOverflow;
  };
}

/**
 * Katman ilk çizildiğinde odaktaki öge; kapanınca odak ona döner. Etkide değil çizimde okunur: içerideki bir girdi
 * `autoFocus` ile odağı etki çalışmadan alır. `visibleOnly`: yalnız klavye odağıysa (fareyle açılanda odağa dokunulmaz).
 */
function useOpener(visibleOnly = false): HTMLElement | null {
  const [opener] = useState<HTMLElement | null>(() => {
    if (typeof document === "undefined") return null;
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || active === document.body) return null;
    return visibleOnly && !isFocusVisible(active) ? null : active;
  });
  return opener;
}

/**
 * Ortada, örtülü pencere. "wide": en çok 1240 genişlik, üstten 40 piksel, yüksekliği doldurur (Sayfa ekle, Bölüm ekle);
 * "medium": ~900x680 (Sayfa ayarları); "small": ~420 (onay). `aside` sol sütundur (wide'da 336, medium'da gri ve
 * "KAPAT", başlık onun içindedir). Odak hapsi, Escape, odağın geri dönüşü, gövde kaydırma kilidi, örtüye tıklayınca
 * kapanır. `title` her zaman erişilebilir addır; `hideTitle` onu yalnız gözden gizler.
 */
export function Modal({
  title,
  onClose,
  children,
  size = "medium",
  aside,
  hideTitle,
  footer,
  closeLabel = T.close,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  size?: "wide" | "medium" | "small";
  aside?: ReactNode;
  hideTitle?: boolean;
  footer?: ReactNode;
  closeLabel?: string;
}) {
  const client = useClient();
  const titleId = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const layer = useLayer(dialog);
  const downOnOverlay = useRef(false);
  const opener = useOpener();

  useEffect(lockBodyScroll, []);

  // Açılınca odak pencereye girer (içeride `autoFocus` ile odaklanan varsa o kalır); kapanınca açan ögeye döner
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (!node.contains(document.activeElement)) node.focus({ preventScroll: true });
    const guard = (event: FocusEvent) => {
      // Odak pencerenin (ve alt katmanlarının) dışına çıkamaz
      if (event.target instanceof Node && !layer.contains(event.target)) node.focus({ preventScroll: true });
    };
    document.addEventListener("focusin", guard);
    return () => {
      document.removeEventListener("focusin", guard);
      const active = document.activeElement;
      // Yalnız gerçekten kalkınca: StrictMode etkiyi yeniden kurarken düğüm yerinde kalır, odak taşınmaz
      if (!node.isConnected && opener?.isConnected && (active === null || active === document.body)) opener.focus({ preventScroll: true });
    };
  }, [client, layer, opener]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const node = dialog.current;
    const active = document.activeElement;
    // Odak bir alt katmandaysa (açılır kutu) sırayı o yönetir
    if (!node || (active !== node && !node.contains(active))) return;
    const items = focusables(node);
    if (items.length === 0) {
      event.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && (active === first || active === node)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const titleNode = (
    <h2 id={titleId} className={cx("pfs-modal-title", hideTitle && "pfs-vh")}>
      {title}
    </h2>
  );
  const closeButton = <IconButton className="pfs-modal-x" icon="close" label={closeLabel} tip={false} onClick={onClose} />;
  const footNode = footer ? <div className="pfs-modal-foot">{footer}</div> : null;
  const sideColumn = size === "medium" && aside;

  return (
    <LayerPortal layer={layer}>
      <div
        className="pfs-overlay"
        aria-hidden="true"
        onPointerDown={(event) => {
          downOnOverlay.current = event.target === event.currentTarget;
        }}
        onClick={(event) => {
          if (downOnOverlay.current && event.target === event.currentTarget) onClose();
          downOnOverlay.current = false;
        }}
      />
      <div className={cx("pfs-modal-pos", `pfs-modal-pos-${size}`)}>
        <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className={cx("pfs-modal", `pfs-modal-${size}`, Boolean(aside) && "has-aside")} onKeyDown={onKeyDown}>
          {sideColumn ? (
            <>
              <div className="pfs-modal-aside">
                <button type="button" className="pfs-modal-close-text" onClick={onClose}>
                  {closeLabel}
                </button>
                {titleNode}
                <div className="pfs-modal-aside-body">{aside}</div>
              </div>
              <div className="pfs-modal-content">
                <div className="pfs-modal-main">{children}</div>
                {footNode}
              </div>
            </>
          ) : (
            <>
              <div className={cx("pfs-modal-head", hideTitle && "pfs-vh")}>{titleNode}</div>
              {closeButton}
              <div className="pfs-modal-body">
                {aside ? <div className="pfs-modal-aside">{aside}</div> : null}
                <div className="pfs-modal-main">{children}</div>
              </div>
              {footNode}
            </>
          )}
        </div>
      </div>
    </LayerPortal>
  );
}

/* ─────────────────────────────── Yüzen panel ─────────────────────────────── */

const EDGE = 16;

/**
 * Yüzen beyaz panel (köşe 11, gölge). Başlığından sürüklenir, sürüklerken, içeriği büyürken ve pencere boyu değişince
 * görünür alanın içinde tutulur. Kalıp değildir (örtü yok, odak hapsi yok); odak içerideyken Escape kapatır. `initial`
 * ilk konumdur (`left` ya da `right`, `top`; `minTop` panelin çıkabileceği en üst noktadır, verilmezse pencerenin
 * kenar payı). `header` başlık alanının yerine geçer (ör. <Tabs/>); `back` alt
 * görünümlerde geri oku ve adı gösterir. Gövde kayar; genişlik 320, en çok yükseklik pencere − 32. `bare`: başlık
 * satırı hiç çizilmez (başlık, kapatma düğmesi, sürükleme yok): içeriği kendi başlayan menüler içindir ("Blok ekle"
 * doğrudan arama kutusuyla başlar); nasıl kapanacağına kullanan karar verir (Escape yine kapatır). `closable={false}`:
 * başlık satırı kalır ama kapatma düğmesi çizilmez; dışına tıklanınca kapanan paneller içindir (kapatan yine kullanandır).
 */
export function FloatingPanel({
  label,
  title,
  onClose,
  children,
  width = 320,
  height,
  initial,
  header,
  footer,
  back,
  draggable = true,
  flush,
  bare,
  closable = true,
}: {
  label: string;
  title?: string;
  onClose: () => void;
  children: ReactNode;
  width?: number;
  height?: number;
  initial: { left?: number; right?: number; top: number; minTop?: number };
  header?: ReactNode;
  footer?: ReactNode;
  back?: { label: string; onClick: () => void } | null;
  draggable?: boolean;
  flush?: boolean;
  bare?: boolean;
  closable?: boolean;
}) {
  const client = useClient();
  const panel = useRef<HTMLElement>(null);
  const layer = useLayer(panel);
  // `dragged`: konumu kullanıcı seçti. Seçmediyse pencere her değiştiğinde `initial`den yeniden hesaplanır
  const [pos, setPos] = useState<{ x: number; y: number; dragged: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const grab = useRef<{ dx: number; dy: number } | null>(null);
  const opener = useOpener(true);

  /** Panelin çıkabileceği en üst nokta: düzenleyicide üst çubuğun altı */
  const floor = initial.minTop ?? EDGE;

  /** Paneli görünür alana sığdıran konum */
  const fit = (x: number, y: number): { x: number; y: number } => {
    const element = panel.current;
    const w = element?.offsetWidth ?? width;
    const h = element?.offsetHeight ?? 0;
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    return { x: Math.round(clamp(x, EDGE, Math.max(EDGE, vw - w - EDGE))), y: Math.round(clamp(y, floor, Math.max(floor, vh - h - EDGE))) };
  };

  const keepInside = useEffectEvent(() => {
    const element = panel.current;
    if (!element || grab.current) return;
    if (pos?.dragged) {
      const box = element.getBoundingClientRect();
      const next = fit(box.left, box.top);
      if (Math.abs(next.x - box.left) > 0.5 || Math.abs(next.y - box.top) > 0.5) setPos({ ...next, dragged: true });
      return;
    }
    // Sürüklenmemiş panel kendi yerine döner: pencere daralıp yeniden genişlerse sağdaki panel sağda kalır
    const natural = { x: initial.left ?? document.documentElement.clientWidth - element.offsetWidth - (initial.right ?? EDGE), y: initial.top };
    const next = fit(natural.x, natural.y);
    if (Math.abs(next.x - natural.x) <= 0.5 && Math.abs(next.y - natural.y) <= 0.5) {
      if (pos) setPos(null);
    } else if (!pos || pos.x !== next.x || pos.y !== next.y) {
      setPos({ ...next, dragged: false });
    }
  });

  // Pencere boyu ya da panelin içeriği değişince (sekme, alt görünüm) panel görünür alanda kalır
  useEffect(() => {
    const element = panel.current;
    if (!element) return;
    const onChange = () => keepInside();
    const observer = new ResizeObserver(onChange);
    observer.observe(element);
    window.addEventListener("resize", onChange);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onChange);
    };
  }, [client]);

  // Klavyeyle açıldıysa odak panele girer, kapanınca açan düğmeye döner; fareyle açıldıysa odağa dokunulmaz
  useEffect(() => {
    const node = panel.current;
    if (!node) return;
    if (opener && !node.contains(document.activeElement)) node.focus({ preventScroll: true });
    return () => {
      const now = document.activeElement;
      if (!node.isConnected && opener?.isConnected && (now === null || now === document.body)) opener.focus({ preventScroll: true });
    };
  }, [client, opener]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggable || event.button !== 0) return;
    // Başlıktaki denetimlerden (sekme, düğme) sürükleme başlamaz; panelin kendi `tabIndex`i sayılmaz
    const control = event.target instanceof Element ? event.target.closest("button, a, input, select, textarea, [role='tab'], [tabindex]") : null;
    if (control && event.currentTarget.contains(control)) return;
    const element = panel.current;
    if (!element) return;
    const box = element.getBoundingClientRect();
    grab.current = { dx: event.clientX - box.left, dy: event.clientY - box.top };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
    setDragging(true);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const offset = grab.current;
    if (!offset) return;
    setPos({ ...fit(event.clientX - offset.dx, event.clientY - offset.dy), dragged: true });
  };
  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!grab.current) return;
    grab.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setDragging(false);
  };

  const style: CSSProperties = pos
    ? { left: pos.x, top: pos.y, width }
    : {
        left: initial.left,
        right: initial.left === undefined ? (initial.right ?? EDGE) : undefined,
        top: initial.top,
        width,
      };
  if (floor !== EDGE) style.maxHeight = `calc(100dvh - ${floor + EDGE}px)`;
  if (height !== undefined) style.height = `min(${height}px, calc(100vh - ${floor + EDGE}px))`;

  return (
    <LayerPortal layer={layer}>
      <section
        ref={panel}
        role="dialog"
        aria-label={label}
        tabIndex={-1}
        className="pfs-float"
        style={style}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.defaultPrevented) {
            event.stopPropagation();
            onClose();
          }
        }}
      >
        {bare ? null : (
          <div
            className={cx("pfs-float-head", Boolean(header) && !back && "has-custom", draggable && "is-draggable", dragging && "is-dragging")}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            {back ? (
              <button type="button" className="pfs-float-back" onClick={back.onClick}>
                <Icon name="chevronLeft" size={18} />
                <span>{back.label}</span>
              </button>
            ) : header ? (
              <div className="pfs-float-custom">{header}</div>
            ) : (
              <h2 className="pfs-float-title">{title ?? label}</h2>
            )}
            {closable ? <IconButton className="pfs-float-x" icon="close" label={T.close} size="sm" tip={false} onClick={onClose} /> : null}
          </div>
        )}
        <div className={cx("pfs-float-body", flush && "is-flush")}>{children}</div>
        {footer ? <div className="pfs-float-foot">{footer}</div> : null}
      </section>
    </LayerPortal>
  );
}

/* ─────────────────────────────── Açılır kutu ve menü ─────────────────────────────── */

function PopoverBox({
  onClose,
  anchor,
  children,
  side,
  align,
  dim,
  label,
  width,
}: {
  onClose: () => void;
  anchor: RefObject<HTMLElement | null>;
  children: ReactNode;
  side: Side;
  align: Align;
  dim?: boolean;
  label: string;
  width?: number;
}) {
  const client = useClient();
  const box = useRef<HTMLDivElement>(null);
  const layer = useLayer(box);
  const close = useEffectEvent(onClose);

  // Konum: çapaya göre; kaydırmada, pencere boyunda ve içerik büyüdükçe yeniden. Sığmazsa karşı yüze döner.
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const update = () => {
      const target = anchor.current;
      if (!target) return;
      const at = place(target.getBoundingClientRect(), element.offsetWidth, element.offsetHeight, side, align, 6);
      element.style.left = `${at.x}px`;
      element.style.top = `${at.y}px`;
      element.dataset.side = at.side;
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [client, anchor, side, align]);

  // Dışarı basınca (çapa ve alt katmanlar içeridir), pencere odağı kaybedince (tuvale tıklamak) ve Escape'te kapanır
  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (layer.contains(target) || anchor.current?.contains(target ?? null)) return;
      close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) close();
    };
    const onBlur = () => close();
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, [layer, anchor]);

  // Açılınca odak içerideki ilk ögeye girer; kapanınca odak içerideyse çapaya döner
  useEffect(() => {
    const element = box.current;
    const target = anchor.current;
    if (!element) return;
    if (!element.contains(document.activeElement)) (focusables(element)[0] ?? element).focus({ preventScroll: true });
    return () => {
      const active = document.activeElement;
      if (!element.isConnected && target?.isConnected && (active === null || active === document.body)) target.focus({ preventScroll: true });
    };
  }, [client, anchor]);

  return (
    <LayerPortal layer={layer}>
      {dim ? <div className="pfs-dim" aria-hidden="true" /> : null}
      <div
        ref={box}
        role="dialog"
        aria-label={label}
        tabIndex={-1}
        className="pfs-pop"
        style={width ? { width } : undefined}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            event.preventDefault();
            onClose();
          }
        }}
      >
        {children}
      </div>
    </LayerPortal>
  );
}

/**
 * Çapaya bağlı açılır kutu. `dim` arkasına örtü serer ("kaydetmeden çık" sorusu). Escape'te ve dışarı basınca kapanır;
 * kaydırmada ve pencere boyunda yeniden yerleşir, sığmazsa karşı yüze döner.
 */
export function Popover({
  open,
  onClose,
  anchor,
  children,
  side = "bottom",
  align = "start",
  dim,
  label,
  width,
}: {
  open: boolean;
  onClose: () => void;
  anchor: RefObject<HTMLElement | null>;
  children: ReactNode;
  side?: Side;
  align?: Align;
  dim?: boolean;
  label: string;
  width?: number;
}) {
  if (!open) return null;
  return (
    <PopoverBox onClose={onClose} anchor={anchor} side={side} align={align} dim={dim} label={label} width={width}>
      {children}
    </PopoverBox>
  );
}

type MenuItem = { id: string; label: string; icon?: IconName; keys?: readonly string[]; tone?: "danger"; checked?: boolean; disabled?: boolean };

/** Dikey menü (açılır kutunun içinde): simge, tuş çipleri, işaret, tehlike rengi, "divider". Oklar, Home/End, Enter. */
export function Menu({ items, onSelect, label }: { items: readonly (MenuItem | "divider")[]; onSelect: (id: string) => void; label: string }) {
  const list = useRef<HTMLDivElement>(null);
  const hasCheck = items.some((item) => item !== "divider" && item.checked !== undefined);
  const firstEnabled = items.findIndex((item) => item !== "divider" && !item.disabled);
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const root = list.current;
    if (!root) return;
    const entries = Array.from(root.querySelectorAll<HTMLButtonElement>(".pfs-menu-item:not(:disabled)"));
    if (entries.length === 0) return;
    const current = entries.findIndex((entry) => entry === document.activeElement);
    let next: number;
    switch (event.key) {
      case "ArrowDown":
        next = current === -1 ? 0 : (current + 1) % entries.length;
        break;
      case "ArrowUp":
        next = current === -1 ? entries.length - 1 : (current - 1 + entries.length) % entries.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = entries.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    entries[next].focus();
  };
  return (
    <div ref={list} role="menu" aria-label={label} className="pfs-menu" onKeyDown={onKeyDown}>
      {items.map((item, index) =>
        item === "divider" ? (
          <div key={`divider-${index}`} role="separator" className="pfs-menu-sep" />
        ) : (
          <button
            key={item.id}
            type="button"
            role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
            aria-checked={item.checked}
            tabIndex={index === firstEnabled ? 0 : -1}
            disabled={item.disabled}
            className={cx("pfs-menu-item", item.tone === "danger" && "is-danger")}
            onPointerMove={(event) => {
              if (document.activeElement !== event.currentTarget) event.currentTarget.focus({ preventScroll: true });
            }}
            onClick={() => onSelect(item.id)}
          >
            {hasCheck ? <span className="pfs-menu-check">{item.checked ? <Icon name="check" size={16} /> : null}</span> : null}
            {item.icon ? <Icon name={item.icon} size={16} /> : null}
            <span className="pfs-menu-label">{item.label}</span>
            {item.keys?.length ? (
              <span className="pfs-menu-keys">
                {item.keys.map((key) => (
                  <Kbd key={key}>{key}</Kbd>
                ))}
              </span>
            ) : null}
          </button>
        ),
      )}
    </div>
  );
}

/* ─────────────────────────────── Küçük parçalar ─────────────────────────────── */

/** Küçük büyük harfli etiket çipi (mavi: zemin #027aff, beyaz, köşe 3, 9.75px/16px) */
export function Chip({ children, tone = "blue" }: { children: ReactNode; tone?: "blue" | "dark" | "light" }) {
  return <span className={cx("pfs-chip", tone !== "blue" && `pfs-chip-${tone}`)}>{children}</span>;
}

const NOTICE_ICON: Record<"ok" | "error" | "info", IconName> = { ok: "check", error: "warn", info: "info" };

/** Satır içi ileti (kaydetme sonucu, hata). Hata `role="alert"`tır, diğerleri `role="status"`. */
export function Notice({ kind, children, onClose }: { kind: "ok" | "error" | "info"; children: ReactNode; onClose?: () => void }) {
  return (
    <div className={cx("pfs-notice", `pfs-notice-${kind}`)} role={kind === "error" ? "alert" : "status"}>
      <Icon name={NOTICE_ICON[kind]} size={16} />
      <div className="pfs-notice-text">{children}</div>
      {onClose ? <IconButton icon="close" label={T.dismiss} size="sm" tip={false} onClick={onClose} /> : null}
    </div>
  );
}

/** Dönen halka; ekran okuyucuya "Yükleniyor" der */
export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <span role="status" aria-label={T.loading} style={{ display: "inline-flex", lineHeight: 0 }}>
      <SpinGlyph size={size} />
    </span>
  );
}

/** Boş durum: simge, başlık, açıklama, işlem */
export function Empty({ title, text, action, icon }: { title: string; text?: string; action?: ReactNode; icon?: IconName }) {
  return (
    <div className="pfs-empty">
      {icon ? (
        <span className="pfs-empty-icon">
          <Icon name={icon} size={18} />
        </span>
      ) : null}
      <p className="pfs-empty-title">{title}</p>
      {text ? <p className="pfs-empty-text">{text}</p> : null}
      {action ? <div className="pfs-empty-action">{action}</div> : null}
    </div>
  );
}
