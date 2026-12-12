"use client";

/*
 * Site Stilleri › Renkler: sitenin beş renkli paleti, hazır paletler ve bölüm renk temalarının bu paletle görünüşü.
 *
 * Temalar burada yalnız gösterilir: bir bölümün teması bölümün kendi panelinde seçilir (Bölümü düzenle › Renkler).
 * Bu sayfada kullanılanlar ayrıca listelenir; palet değişince hepsi birlikte değişir.
 */
import type { CSSProperties } from "react";
import { themes, type ThemeKey } from "../../core/look";
import { paletteLabels, type Palette, type SiteTheme } from "../../core/theme";
import { FONT_STACKS } from "../../react/fonts";
import type { EditorStore } from "../bridge";
import { useStore } from "../useStore";
import { ColorField, Group, Row } from "./ui";
import { PickCard, Swatches } from "./StylesParts";
import { PALETTES, samePalette, themeColors, type Edit } from "./StylesData";
import { UI_LANG } from "../lang";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    palette: "Palet",
    presets: "Hazır paletler",
    themes: "Bölüm renk temaları",
    themesNote: "Temalar bu paletten boyanır. Bir bölümün teması o bölümde, Bölümü düzenle › Renkler’den seçilir.",
    onPage: "Bu sayfada",
    others: "Diğer temalar",
  },
  en: {
    palette: "Palette",
    presets: "Preset palettes",
    themes: "Section color themes",
    themesNote: "Themes are painted from this palette. A section's theme is chosen on that section, under Edit section › Colors.",
    onPage: "On this page",
    others: "Other themes",
  },
});

/** Renk temaları ve paletin renklerinin adları, arayüzün dilinde */
const THEMES = themes(UI_LANG);
const PALETTE_NAMES = paletteLabels(UI_LANG);

export function ColorsView({ theme, edit, store }: { theme: SiteTheme; edit: Edit; store: EditorStore }) {
  const doc = useStore(store, (state) => state.doc);
  const used = new Set<ThemeKey>();
  for (const block of doc.blocks) if (block.look?.theme) used.add(block.look.theme);
  const onPage = THEMES.filter((item) => used.has(item.key));
  const others = THEMES.filter((item) => !used.has(item.key));

  const setColor = (index: number, color: string) =>
    edit(`palette.${index}`, (current) => ({ ...current, palette: current.palette.map((old, at) => (at === index ? color : old)) as unknown as Palette }));

  return (
    <>
      <div className="pfy-preview">
        <Swatches palette={theme.palette} height={64} />
      </div>
      <Group title={T.palette}>
        {theme.palette.map((color, index) => (
          <Row key={PALETTE_NAMES[index]} label={PALETTE_NAMES[index]}>
            <ColorField label={PALETTE_NAMES[index]} value={color} onChange={(next) => setColor(index, next)} />
          </Row>
        ))}
      </Group>
      <Group title={T.presets}>
        <div className="pfy-picks pfy-group-picks">
          {PALETTES.map((palette) => (
            <PickCard key={palette.key} label={palette.name} selected={samePalette(theme.palette, palette.colors)} onClick={() => edit("palette", (current) => ({ ...current, palette: palette.colors }))}>
              <Swatches palette={palette.colors} height={24} />
              <span className="pfy-pick-name">{palette.name}</span>
            </PickCard>
          ))}
        </div>
      </Group>
      <Group title={T.themes} divider>
        <p className="pfy-note">{T.themesNote}</p>
        {onPage.length ? <ThemeBars title={T.onPage} items={onPage} theme={theme} /> : null}
        <ThemeBars title={onPage.length ? T.others : undefined} items={others} theme={theme} />
      </Group>
    </>
  );
}

function ThemeBars({ title, items, theme }: { title?: string; items: readonly (typeof THEMES)[number][]; theme: SiteTheme }) {
  const font = FONT_STACKS[theme.heading.font];
  return (
    <div className="pfy-bars-group">
      {title ? <h4 className="pfy-sub">{title}</h4> : null}
      <ul className="pfy-bars">
        {items.map((item) => {
          const colors = themeColors(item.key, theme.palette);
          return (
            <li key={item.key} className="pfy-bar" style={{ "--pfy-bg": colors.bg, "--pfy-fg": colors.fg } as CSSProperties}>
              <span className="pfy-bar-aa" style={{ fontFamily: font, color: colors.heading }} aria-hidden="true">
                Aa
              </span>
              <span className="pfy-bar-name">{item.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
