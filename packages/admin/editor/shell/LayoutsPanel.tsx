"use client";

/*
 * "Yerleşimler" paneli: bölümün hazır yerleşimleri (`BlockMeta.layouts`), küçük resimleriyle. Yüzen bir paneldir.
 *
 * Her yerleşim, bölümün bugünkü içeriği o yerleşimin ayarlarıyla çizilerek gösterilir: kişi kendi metnini ve
 * görselini yeni dizilişte görür. Ayarları bölümünkilerle aynı olan yerleşim "geçerli" sayılır. Seçmek, yerleşimin
 * ayarlarını bölüme yazar (tek geri alma adımı); içerik olduğu gibi kalır.
 */
import { useMemo, type ReactNode } from "react";
import { BLOCKS } from "@site/blocks";
import { find } from "../../core/tree";
import type { Block, LayoutVariant, Props } from "../../core/types";
import type { PanelSpot, Shell } from "../env";
import { useStore } from "../useStore";
import { Thumb, ThumbTheme } from "./Thumb";
import { Chip, Empty, FloatingPanel, cx } from "./ui";
import "./picker.css";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    title: "Yerleşimler",
    current: "Geçerli",
    none: "Bu bölümün hazır yerleşimi yok",
    noneText: "Görünümünü “Bölümü düzenle” panelinden değiştirebilirsiniz.",
  },
  en: {
    title: "Layouts",
    current: "Current",
    none: "This section has no preset layouts",
    noneText: "You can change its look in the “Edit section” panel.",
  },
});

export interface LayoutsPanelProps {
  shell: Shell;
  /** Bölümün kimliği */
  id: string;
  at: PanelSpot;
  onClose: () => void;
}

/** Küçük resmin ölçüsü: panelin gövdesinin genişliği (320 − 2 × 21) */
const WIDTH = 278;
const MAX_HEIGHT = 170;

/** İki ayar değeri aynı mı (görsel, liste gibi nesne değerler de) */
const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Yerleşimin bütün ayarları bölümünkilerle aynı mı. Bölümde yazılmamış ayar, türün varsayılanıdır */
const isCurrent = (variant: LayoutVariant, props: Props, defaults: Props): boolean =>
  Object.entries(variant.props).every(([name, value]) => same(name in props ? props[name] : defaults[name], value));

export function LayoutsPanel({ shell, id, at, onClose }: LayoutsPanelProps): ReactNode {
  const { store } = shell.bridge;
  const block = useStore(store, (state) => find(state.doc, id)?.block ?? null);
  const theme = useStore(store, (state) => state.theme);
  const meta = block ? BLOCKS.get(block.type) : undefined;

  // Her yerleşim için bölümün o yerleşimle çizilecek hâli; bölüm değişmedikçe aynı nesneler (küçük resimler yeniden çizilmez)
  const cards = useMemo(
    () =>
      block && meta?.layouts
        ? meta.layouts.map((variant) => ({
            variant,
            current: isCurrent(variant, block.props, meta.defaults as Props),
            blocks: [{ ...block, props: { ...block.props, ...variant.props } }] as readonly Block[],
          }))
        : [],
    [block, meta],
  );

  if (!block) return null;

  return (
    <FloatingPanel label={T.title} initial={at} onClose={onClose}>
      <ThumbTheme theme={theme} />
      {cards.length ? (
        <ul className="pft-layouts">
          {cards.map(({ variant, current, blocks }) => (
            <li key={variant.name} className={cx("pft-card", current && "is-current")}>
              <div className="pft-frame">
                <Thumb blocks={blocks} data={shell.data} width={WIDTH} maxHeight={MAX_HEIGHT} />
              </div>
              <div className="pft-meta">
                <button type="button" className="pft-pick" aria-pressed={current} onClick={() => store.dispatch({ type: "props", id, patch: variant.props, at: Date.now() })}>
                  {variant.label}
                </button>
                {current ? <Chip>{T.current}</Chip> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon="grid" title={T.none} text={T.noneText} />
      )}
    </FloatingPanel>
  );
}
