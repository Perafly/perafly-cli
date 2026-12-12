"use client";

/*
 * Küçük resim: blokları sitenin gerçek bileşenleriyle çizer ve küçültür. "Bölüm ekle" ve "Sayfa ekle" pencereleri ile
 * "Yerleşimler" paneli kullanır. Etkileşimsizdir (tıklanmaz, odak almaz).
 *
 * Küçük resimler sitenin o anki stilleriyle çizilir: onları gösteren pencere ya da panel, bir kez `ThumbTheme` basar.
 *
 * Bloklar 1280 piksellik sanal bir sayfaya dizilir ve `transform: scale()` ile istenen genişliğe küçültülür. Dış kutu
 * küçülmüş boyu taşır: sanal sayfanın boyu bir `ResizeObserver` ile ölçülür (çizim sırasında yerleşim okunmaz).
 *
 * Bir pencere onlarca küçük resim gösterebilir; hepsini birden çizmek pencereyi açılırken kilitlerdi. Bu yüzden:
 *   - küçük resim, kaydırılan kabının görünür alanına yaklaşana dek yalnız açık bir yer tutucudur; bir kez çizilen
 *     kalır;
 *   - çizim bir geçiş (`startTransition`) olarak istenir: React işi parçalara böler, pencere bu arada tıklanır kalır.
 *
 * Kabukta sitenin animasyonları çalışmaz: `Reveal` içeriği hemen görünür, ana sayfa başlığının WebGL sahnesi kurulmaz.
 * Çizerken hata fırlatan blok yalnız kendi küçük resmini boşaltır.
 */
import { Component, startTransition, useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { SiteData } from "@site/data";
import { disableMotion } from "@site/client";
import { themeCss, type SiteTheme } from "../../core/theme";
import type { Block } from "../../core/types";
import { FONT_STACKS } from "../../react/fonts";
import { Blocks } from "../../react/render";
import "./picker.css";
import { texts } from "../../i18n";

const T = texts({
  tr: { broken: "Önizleme çizilemedi" },
  en: { broken: "The preview couldn't be displayed" },
});

// Modül yüklenirken, hiçbir blok çizilmeden önce (tuvalde de böyledir: ../canvas/Canvas.tsx)
if (typeof window !== "undefined") disableMotion();

export interface ThumbProps {
  /** Çizilecek bloklar (bölümler), sayfadaki sırayla */
  blocks: readonly Block[];
  data: SiteData;
  /** Küçük resmin genişliği, piksel */
  width: number;
  /** En çok boyu, piksel; aşan kısım alttan kırpılır. Verilmezse içeriği kadar */
  maxHeight?: number;
}

/** Sanal sayfanın genişliği: bloklar bu genişlikte dizilir, sonra küçültülür */
const PAGE = 1280;

/** Kaydırılan kabın görünür alanına bu kadar yaklaşan küçük resim çizilir */
const AHEAD = "600px 0px";

/** Boyu ölçülmemiş küçük resmin en-boy oranı (yer tutucu): bir bölümün ortalaması */
const RATIO = 0.56;

/** En yakın kaydırılan ata: pencerenin ya da panelin gövdesi. Yoksa (`null`) görünüm alanı */
const scroller = (node: HTMLElement): HTMLElement | null => {
  for (let element = node.parentElement; element; element = element.parentElement) {
    const { overflowY } = getComputedStyle(element);
    if (overflowY === "auto" || overflowY === "scroll") return element;
  }
  return null;
};

/**
 * Öge görünür alana yaklaştı mı. Kök, en yakın kaydırılan atadır: görünüm alanına verilen pay (`rootMargin`), aradaki
 * kaydırma kabının kırptığı ögeye işlemez.
 */
function useNear(target: RefObject<HTMLElement | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const node = target.current;
    if (!node || near) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        startTransition(() => setNear(true));
      },
      { root: scroller(node), rootMargin: AHEAD },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [target, near]);
  return near;
}

interface GuardProps {
  blocks: readonly Block[];
  children: ReactNode;
}

interface GuardState {
  blocks: readonly Block[];
  failed: boolean;
}

/** Küçük resmin hata sınırı. Bloklar değişince yeniden dener */
class Guard extends Component<GuardProps, GuardState> {
  state: GuardState = { blocks: this.props.blocks, failed: false };

  static getDerivedStateFromProps(props: GuardProps, state: GuardState): GuardState | null {
    return props.blocks === state.blocks ? null : { blocks: props.blocks, failed: false };
  }

  static getDerivedStateFromError(): Partial<GuardState> {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <p className="pft-broken">{T.broken}</p> : this.props.children;
  }
}

export function Thumb({ blocks, data, width, maxHeight }: ThumbProps): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const near = useNear(box);
  // Sanal sayfanın boyu (küçültülmeden önce); çizilip ölçülene dek `null`
  const [height, setHeight] = useState<number | null>(null);

  // Sanal sayfa her takıldığında izlenir (hata sınırı onu kaldırıp geri koyabilir). Görseller ve yazı tipleri geldikçe
  // boy değişir: ilk ölçümden sonra da izlenir
  const measure = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setHeight(Math.ceil(entry.contentRect.height));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const scale = width / PAGE;
  const natural = height === null ? width * RATIO : height * scale;
  const shown = Math.max(1, Math.round(maxHeight === undefined ? natural : Math.min(natural, maxHeight)));

  return (
    <div ref={box} className="pft-thumb" style={{ width, height: shown }}>
      {near ? (
        <Guard blocks={blocks}>
          <div ref={measure} className="pf-thumb" inert aria-hidden="true" style={{ transform: `scale(${scale})` }}>
            <Blocks blocks={blocks} data={data} />
          </div>
        </Guard>
      ) : null}
    </div>
  );
}

/** Site stillerini küçük resimlerin içine (yalnız onlara) uygular; küçük resim gösteren her pencere bir kez basar */
export function ThumbTheme({ theme }: { theme: SiteTheme }): ReactNode {
  const css = themeCss(theme, FONT_STACKS, ".pf-thumb");
  return css ? <style>{css}</style> : null;
}
