"use client";

/*
 * Site Stilleri › Yazı tipleri: yazı tipi paketleri, temel boyut ve başlık, paragraf ve düğme yazısının ince
 * ayarları. Her denetim temanın tamamını bir `theme` eylemiyle değiştirir (./StylesData.ts `Edit`); anahtar ayarın
 * adıdır, bir kaydırıcıyı sürüklemek tek geri alma adımıdır.
 */
import { useId } from "react";
import { fontPacks, fonts, type FontKey, type SiteTheme } from "../../core/theme";
import { FONT_STACKS } from "../../react/fonts";
import { ActionRow, DrillRow, Group, NumberBox, Row, Segmented, SelectBox, Slider, Toggle } from "./ui";
import { PickCard, TypeSample } from "./StylesParts";
import { CASE_OPTIONS, fontLabel, LINE_START, packApplied, resetType, setButton, setType, typeIsDefault, weightOptions, type Edit, type TypePart } from "./StylesData";
import { UI_LANG } from "../lang";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    packs: "Yazı tipi paketleri",
    pair: (name: string, heading: string, body: string) => `${name}: ${heading} ve ${body}`,
    and: (heading: string, body: string) => `${heading} ve ${body}`,
    baseSize: "Temel boyut",
    baseSizeHint: "Sitedeki bütün yazılar ve boşluklar bununla büyür ya da küçülür.",
    headings: "Başlıklar",
    paragraphs: "Paragraflar",
    buttons: "Düğmeler",
    reset: "Yazı tiplerini sıfırla",
    font: "Yazı tipi",
    weight: "Kalınlık",
    customLine: "Özel satır yüksekliği",
    customLineHint: "Kapalıyken her bölüm kendi satır yüksekliğini kullanır.",
    line: "Satır yüksekliği",
    spacing: "Harf aralığı",
    case: "Büyük/küçük harf",
    scale: "Ölçek",
    scaleHint: "Büyük başlıkların boyu; küçük yazılar değişmez.",
    buttonWeight: "Düğme yazısının kalınlığı",
    buttonSpacing: "Düğme yazısının harf aralığı",
    buttonCase: "Düğme yazısının büyük/küçük harfi",
  },
  en: {
    packs: "Font pairs",
    pair: (name: string, heading: string, body: string) => `${name}: ${heading} and ${body}`,
    and: (heading: string, body: string) => `${heading} and ${body}`,
    baseSize: "Base size",
    baseSizeHint: "All text and spacing on the site grows or shrinks with this.",
    headings: "Headings",
    paragraphs: "Paragraphs",
    buttons: "Buttons",
    reset: "Reset fonts",
    font: "Font",
    weight: "Weight",
    customLine: "Custom line height",
    customLineHint: "When off, each section uses its own line height.",
    line: "Line height",
    spacing: "Letter spacing",
    case: "Capitalization",
    scale: "Scale",
    scaleHint: "The size of large headings; small text doesn't change.",
    buttonWeight: "Button text weight",
    buttonSpacing: "Button text letter spacing",
    buttonCase: "Button text capitalization",
  },
});

const FONT_OPTIONS: readonly { value: FontKey; label: string }[] = fonts(UI_LANG).map((font) => ({ value: font.key, label: `${font.label} · ${font.kind}` }));

/** Hazır yazı tipi çiftleri, adları arayüzün dilinde */
const FONT_PACKS = fontPacks(UI_LANG);

/** Yazı tipleri görünümünün alt görünümleri */
export type FontsTarget = "heading" | "body" | "button-type";

export function FontsView({ theme, edit, open }: { theme: SiteTheme; edit: Edit; open: (view: FontsTarget) => void }) {
  return (
    <>
      <div className="pfy-preview">
        <TypeSample theme={theme} scaled caption />
      </div>
      <Group title={T.packs}>
        <div className="pfy-picks pfy-group-picks">
          {FONT_PACKS.map((pack) => (
            <PickCard
              key={pack.key}
              label={T.pair(pack.name, fontLabel(pack.heading), fontLabel(pack.body))}
              selected={packApplied(theme, pack)}
              onClick={() => edit("pack", (current) => ({ ...current, heading: { ...current.heading, font: pack.heading }, body: { ...current.body, font: pack.body } }))}
            >
              <span className="pfy-pack-name" style={{ fontFamily: FONT_STACKS[pack.heading] }}>
                {pack.name}
              </span>
              <span className="pfy-pack-line" style={{ fontFamily: FONT_STACKS[pack.body] }}>
                {T.and(fontLabel(pack.heading), fontLabel(pack.body))}
              </span>
            </PickCard>
          ))}
        </div>
      </Group>
      <Group divider>
        <Row label={T.baseSize} hint={T.baseSizeHint}>
          <NumberBox label={T.baseSize} value={theme.body.size} min={13} max={22} unit="px" stepper onChange={(size) => edit("body.size", (current) => ({ ...current, body: { ...current.body, size } }))} />
        </Row>
        <div data-pfy-to="heading">
          <DrillRow label={T.headings} value={fontLabel(theme.heading.font)} onClick={() => open("heading")} />
        </div>
        <div data-pfy-to="body">
          <DrillRow label={T.paragraphs} value={fontLabel(theme.body.font)} onClick={() => open("body")} />
        </div>
        <div data-pfy-to="button-type">
          <DrillRow label={T.buttons} onClick={() => open("button-type")} />
        </div>
        <ActionRow label={T.reset} icon="refresh" disabled={typeIsDefault(theme)} onClick={() => edit("type-reset", resetType)} />
      </Group>
    </>
  );
}

/** Başlıkların ya da paragrafların ayarları; ölçek yalnız başlıklarda */
export function TypeView({ part, theme, edit }: { part: TypePart; theme: SiteTheme; edit: Edit }) {
  const lineId = useId();
  const style = theme[part];
  const custom = style.line !== 0;
  return (
    <>
      <Row label={T.font} stack>
        <SelectBox label={T.font} block value={style.font} options={FONT_OPTIONS} onChange={(font) => edit(`${part}.font`, setType(part, { font }))} />
      </Row>
      <Row label={T.weight} stack>
        <SelectBox label={T.weight} block value={String(style.weight)} options={weightOptions(style.weight)} onChange={(weight) => edit(`${part}.weight`, setType(part, { weight: Number(weight) }))} />
      </Row>
      <Row label={T.customLine} htmlFor={lineId} hint={custom ? undefined : T.customLineHint}>
        <Toggle id={lineId} label={T.customLine} checked={custom} onChange={(on) => edit(`${part}.line`, setType(part, { line: on ? LINE_START[part] : 0 }))} />
      </Row>
      {custom ? (
        <Row label={T.line} stack>
          <Slider label={T.line} value={style.line} min={0.8} max={2.4} step={0.05} unit="em" onChange={(line) => edit(`${part}.line`, setType(part, { line }))} />
        </Row>
      ) : null}
      <Row label={T.spacing} stack>
        <Slider label={T.spacing} value={style.spacing} min={-0.1} max={0.4} step={0.005} unit="em" onChange={(spacing) => edit(`${part}.spacing`, setType(part, { spacing }))} />
      </Row>
      <Row label={T.case} stack>
        <Segmented label={T.case} block options={CASE_OPTIONS} value={style.transform} onChange={(transform) => edit(`${part}.transform`, setType(part, { transform }))} />
      </Row>
      {part === "heading" ? (
        <Row label={T.scale} stack hint={T.scaleHint}>
          <Slider label={T.scale} value={theme.heading.scale} min={60} max={160} unit="%" onChange={(scale) => edit("heading.scale", (current) => ({ ...current, heading: { ...current.heading, scale } }))} />
        </Row>
      ) : null}
    </>
  );
}

/** Düğme yazısının ayarları: hem Yazı tipleri › Düğmeler'de hem Düğmeler görünümünde */
export function ButtonTypeControls({ theme, edit }: { theme: SiteTheme; edit: Edit }) {
  const { button } = theme;
  return (
    <>
      <Row label={T.weight} stack>
        <SelectBox label={T.buttonWeight} block value={String(button.weight)} options={weightOptions(button.weight)} onChange={(weight) => edit("button.weight", setButton({ weight: Number(weight) }))} />
      </Row>
      <Row label={T.spacing} stack>
        <Slider label={T.buttonSpacing} value={button.spacing} min={-0.1} max={0.4} step={0.005} unit="em" onChange={(spacing) => edit("button.spacing", setButton({ spacing }))} />
      </Row>
      <Row label={T.case} stack>
        <Segmented label={T.buttonCase} block options={CASE_OPTIONS} value={button.transform} onChange={(transform) => edit("button.transform", setButton({ transform }))} />
      </Row>
    </>
  );
}
