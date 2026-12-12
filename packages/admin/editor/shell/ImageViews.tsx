"use client";

/*
 * Görsel panelinin alt görünümleri (./ImageDesign.tsx): "Görsel efekti" (Yok ve beş efekt karosu) ve "Şekil" (1:1 |
 * 2:3 | 3:2 sekmeleri, on iki şekil, "Uzat"). Alt görünüm açıkken panelin öteki grupları gizlenir (./image.css
 * `pfn-img-sub`); başındaki geri düğmesi ana görünüme döner.
 *
 * Efekt karolarının yazısı yoktur: adları ipucunda ve erişilebilir addadır. Karo bloğun kendi görselini gösterir;
 * üzerine gelince efektin küçük bir önizlemesi oynar (hareket azaltma isteyende oynamaz).
 */
import type { ReactNode } from "react";
import { SHAPE_RATIOS, effects, shapes, type ImageProps } from "../../core/image";
import { Icon } from "../icons";
import { Row, Tabs, Toggle, Tooltip, cx } from "./ui";
import { UI_LANG } from "../lang";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    effect: "Görsel efekti",
    effectLead: "Ziyaretçi görselin üzerine gelince oynar. Hareket azaltmayı seçen ziyaretçide görsel olduğu gibi durur.",
    shape: "Şekil",
    ratio: "Şeklin oranı",
    stretch: "Uzat",
    stretchInfo: "Şekil kendi oranını bırakır, bloğun kutusuna gerilir.",
  },
  en: {
    effect: "Image effect",
    effectLead: "Plays when a visitor hovers over the image. For visitors who prefer reduced motion, the image stays as it is.",
    shape: "Shape",
    ratio: "Shape ratio",
    stretch: "Stretch",
    stretchInfo: "The shape drops its own ratio and stretches to fill the block's box.",
  },
});

/** Efektler ve şekiller, adları arayüzün dilinde */
const EFFECTS = effects(UI_LANG);
const SHAPES = shapes(UI_LANG);

/** Alt görünüme girince odak geri düğmesine geçer */
const focusNode = (node: HTMLElement | null) => {
  node?.focus({ preventScroll: true });
};

/** Alt görünümün başı: geri düğmesi ve görünümün adı */
function SubHead({ label, onBack }: { label: string; onBack: () => void }) {
  return (
    <button ref={focusNode} type="button" className="pfn-img-back" onClick={onBack}>
      <Icon name="chevronLeft" size={18} />
      <span>{label}</span>
    </button>
  );
}

/** Şeklin küçük çizimi: 100 × 100'lük yol, şeklin oranına gerilmiş */
export function ShapeGlyph({ path, ratio, size }: { path: string; ratio: number; size: number }) {
  const width = ratio >= 1 ? size : Math.round(size * ratio);
  const height = ratio >= 1 ? Math.round(size / ratio) : size;
  return (
    <svg className="pfn-img-glyph" viewBox="0 0 100 100" preserveAspectRatio="none" width={width} height={height} aria-hidden="true" focusable="false">
      <path d={path} />
    </svg>
  );
}

export function EffectView({ src, value, onPick, onBack }: { src: string; value: ImageProps["effect"]; onPick: (effect: ImageProps["effect"]) => void; onBack: () => void }): ReactNode {
  return (
    <div className="pfn-img pfn-img-sub">
      <SubHead label={T.effect} onBack={onBack} />
      <p className="pfn-img-lead">{T.effectLead}</p>
      <div className="pfn-img-tiles" role="group" aria-label={T.effect}>
        {EFFECTS.map((effect) =>
          effect.value === "none" ? (
            <button key={effect.value} type="button" className="pfn-img-tile is-none" aria-pressed={value === "none"} onClick={() => onPick("none")}>
              {effect.label}
            </button>
          ) : (
            <Tooltip key={effect.value} label={effect.hint}>
              <button type="button" className={cx("pfn-img-tile", `is-${effect.value}`)} aria-pressed={value === effect.value} aria-label={effect.label} onClick={() => onPick(effect.value)}>
                <span className="pfn-img-tile-media" aria-hidden="true">
                  {src ? (
                    // Düz `<img>`: herhangi bir https adresi olabilir, Next.js'in görsel işleyicisi yalnız tanımlı kaynakları açar
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={src} alt="" decoding="async" draggable={false} />
                  ) : null}
                  {effect.value === "shine" ? <span className="pfn-img-tile-glint" /> : null}
                </span>
              </button>
            </Tooltip>
          ),
        )}
      </div>
    </div>
  );
}

export function ShapeView({
  shape,
  ratio,
  stretch,
  idPrefix,
  onProps,
  onBack,
}: {
  shape: ImageProps["shape"];
  ratio: ImageProps["shapeRatio"];
  stretch: boolean;
  idPrefix: string;
  onProps: (patch: Partial<ImageProps>) => void;
  onBack: () => void;
}): ReactNode {
  const current = SHAPE_RATIOS.find((item) => item.value === ratio) ?? SHAPE_RATIOS[0];
  const stretchId = `${idPrefix}-img-stretch-sub`;
  return (
    <div className="pfn-img pfn-img-sub">
      <SubHead label={T.shape} onBack={onBack} />
      <div className="pfn-img-ratios">
        <Tabs label={T.ratio} stretch value={ratio} onChange={(next) => onProps({ shapeRatio: next })} tabs={SHAPE_RATIOS.map((item) => ({ id: item.value, label: item.label }))} />
      </div>
      <div className="pfn-img-shapes" role="group" aria-label={T.shape}>
        {SHAPES.map((item) => (
          <Tooltip key={item.value} label={item.label}>
            <button type="button" className="pfn-img-shape" aria-pressed={item.value === shape} aria-label={item.label} onClick={() => onProps({ fit: "shape", shape: item.value })}>
              <ShapeGlyph path={item.path} ratio={current.ratio} size={40} />
            </button>
          </Tooltip>
        ))}
      </div>
      <Row label={T.stretch} htmlFor={stretchId} info={T.stretchInfo}>
        <Toggle id={stretchId} label={T.stretch} checked={stretch} onChange={(next) => onProps({ stretch: next })} />
      </Row>
    </div>
  );
}
