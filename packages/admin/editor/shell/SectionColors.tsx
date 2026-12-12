"use client";

/*
 * Bölüm panelinin "Renkler" sekmesi: bölümün renk teması (`look.theme`). On tema, sitenin canlı paletinden kendi
 * zemini, yazısı ve vurgusuyla çizilir; eşlem ../../core/look.ts'teki `THEME_PAINT`tir (sitede aynısını
 * ../../react/frame.css uygular). "-2" temaları (canlılar dışında) başlıkları vurgu rengiyle yazar: "Aa" da öyle.
 */
import type { CSSProperties } from "react";
import { THEME_PAINT, themes, type ThemeKey } from "../../core/look";
import type { Palette } from "../../core/theme";
import { Icon } from "../icons";
import { ActionRow, cx } from "./ui";
import { UI_LANG } from "../lang";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    lead: "Bu bölümün renk temasını seçin. Temaların renkleri Site Stilleri'ndeki paletten gelir: palet değişince bölüm de değişir.",
    themes: "Renk temaları",
    remove: "Temayı kaldır",
  },
  en: {
    lead: "Pick a color theme for this section. Theme colors come from the palette in Site Styles: when the palette changes, the section changes too.",
    themes: "Color themes",
    remove: "Remove theme",
  },
});

/** Renk temaları, adları arayüzün dilinde */
const THEMES = themes(UI_LANG);

export interface SectionColorsProps {
  value: ThemeKey | undefined;
  /** Sitenin canlı paleti (Site Stilleri) */
  palette: Palette;
  /** `undefined`: tema kalkar, bölüm kendi renkleriyle çizilir */
  onTheme: (theme: ThemeKey | undefined) => void;
}

export function SectionColors({ value, palette, onTheme }: SectionColorsProps) {
  return (
    <div className="pfn-colors">
      <p className="pfn-lead">{T.lead}</p>
      <div className="pfn-themes" role="group" aria-label={T.themes}>
        {THEMES.map((theme) => {
          const paint = THEME_PAINT[theme.key];
          const on = value === theme.key;
          const style = { "--pfn-bg": palette[paint.bg], "--pfn-fg": palette[paint.fg], "--pfn-ac": palette[paint.ac] } as CSSProperties;
          return (
            <button key={theme.key} type="button" className={cx("pfn-theme", on && "is-on")} aria-pressed={on} style={style} onClick={() => onTheme(theme.key)}>
              <span className={cx("pfn-theme-aa", paint.heading && "is-accent")} aria-hidden="true">
                Aa
              </span>
              <span className="pfn-theme-name">{theme.label}</span>
              <span className="pfn-theme-mark" aria-hidden="true">
                {on ? <Icon name="check" size={16} /> : null}
              </span>
            </button>
          );
        })}
      </div>
      {value ? <ActionRow label={T.remove} icon="close" onClick={() => onTheme(undefined)} /> : null}
    </div>
  );
}
