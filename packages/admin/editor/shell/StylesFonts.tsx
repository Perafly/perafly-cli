"use client";

/*
 * Site Stilleri › Yazı tipleri: yazı tipi paketleri, temel boyut ve başlık, paragraf ve düğme yazısının ince
 * ayarları. Her denetim temanın tamamını bir `theme` eylemiyle değiştirir (./StylesData.ts `Edit`); anahtar ayarın
 * adıdır, bir kaydırıcıyı sürüklemek tek geri alma adımıdır.
 */
import { useId } from "react";
import { FONT_PACKS, FONTS, type FontKey, type SiteTheme } from "../../core/theme";
import { FONT_STACKS } from "../../react/fonts";
import { ActionRow, DrillRow, Group, NumberBox, Row, Segmented, SelectBox, Slider, Toggle } from "./ui";
import { PickCard, TypeSample } from "./StylesParts";
import { CASE_OPTIONS, fontLabel, LINE_START, packApplied, resetType, setButton, setType, typeIsDefault, weightOptions, type Edit, type TypePart } from "./StylesData";

const FONT_OPTIONS: readonly { value: FontKey; label: string }[] = FONTS.map((font) => ({ value: font.key, label: `${font.label} · ${font.kind}` }));

/** Yazı tipleri görünümünün alt görünümleri */
export type FontsTarget = "heading" | "body" | "button-type";

export function FontsView({ theme, edit, open }: { theme: SiteTheme; edit: Edit; open: (view: FontsTarget) => void }) {
  return (
    <>
      <div className="pfy-preview">
        <TypeSample theme={theme} scaled caption />
      </div>
      <Group title="Yazı tipi paketleri">
        <div className="pfy-picks pfy-group-picks">
          {FONT_PACKS.map((pack) => (
            <PickCard
              key={pack.name}
              label={`${pack.name}: ${fontLabel(pack.heading)} ve ${fontLabel(pack.body)}`}
              selected={packApplied(theme, pack)}
              onClick={() => edit("pack", (current) => ({ ...current, heading: { ...current.heading, font: pack.heading }, body: { ...current.body, font: pack.body } }))}
            >
              <span className="pfy-pack-name" style={{ fontFamily: FONT_STACKS[pack.heading] }}>
                {pack.name}
              </span>
              <span className="pfy-pack-line" style={{ fontFamily: FONT_STACKS[pack.body] }}>
                {fontLabel(pack.heading)} ve {fontLabel(pack.body)}
              </span>
            </PickCard>
          ))}
        </div>
      </Group>
      <Group divider>
        <Row label="Temel boyut" hint="Sitedeki bütün yazılar ve boşluklar bununla büyür ya da küçülür.">
          <NumberBox label="Temel boyut" value={theme.body.size} min={13} max={22} unit="px" stepper onChange={(size) => edit("body.size", (current) => ({ ...current, body: { ...current.body, size } }))} />
        </Row>
        <div data-pfy-to="heading">
          <DrillRow label="Başlıklar" value={fontLabel(theme.heading.font)} onClick={() => open("heading")} />
        </div>
        <div data-pfy-to="body">
          <DrillRow label="Paragraflar" value={fontLabel(theme.body.font)} onClick={() => open("body")} />
        </div>
        <div data-pfy-to="button-type">
          <DrillRow label="Düğmeler" onClick={() => open("button-type")} />
        </div>
        <ActionRow label="Yazı tiplerini sıfırla" icon="refresh" disabled={typeIsDefault(theme)} onClick={() => edit("type-reset", resetType)} />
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
      <Row label="Yazı tipi" stack>
        <SelectBox label="Yazı tipi" block value={style.font} options={FONT_OPTIONS} onChange={(font) => edit(`${part}.font`, setType(part, { font }))} />
      </Row>
      <Row label="Kalınlık" stack>
        <SelectBox label="Kalınlık" block value={String(style.weight)} options={weightOptions(style.weight)} onChange={(weight) => edit(`${part}.weight`, setType(part, { weight: Number(weight) }))} />
      </Row>
      <Row label="Özel satır yüksekliği" htmlFor={lineId} hint={custom ? undefined : "Kapalıyken her bölüm kendi satır yüksekliğini kullanır."}>
        <Toggle id={lineId} label="Özel satır yüksekliği" checked={custom} onChange={(on) => edit(`${part}.line`, setType(part, { line: on ? LINE_START[part] : 0 }))} />
      </Row>
      {custom ? (
        <Row label="Satır yüksekliği" stack>
          <Slider label="Satır yüksekliği" value={style.line} min={0.8} max={2.4} step={0.05} unit="em" onChange={(line) => edit(`${part}.line`, setType(part, { line }))} />
        </Row>
      ) : null}
      <Row label="Harf aralığı" stack>
        <Slider label="Harf aralığı" value={style.spacing} min={-0.1} max={0.4} step={0.005} unit="em" onChange={(spacing) => edit(`${part}.spacing`, setType(part, { spacing }))} />
      </Row>
      <Row label="Büyük/küçük harf" stack>
        <Segmented label="Büyük/küçük harf" block options={CASE_OPTIONS} value={style.transform} onChange={(transform) => edit(`${part}.transform`, setType(part, { transform }))} />
      </Row>
      {part === "heading" ? (
        <Row label="Ölçek" stack hint="Büyük başlıkların boyu; küçük yazılar değişmez.">
          <Slider label="Ölçek" value={theme.heading.scale} min={60} max={160} unit="%" onChange={(scale) => edit("heading.scale", (current) => ({ ...current, heading: { ...current.heading, scale } }))} />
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
      <Row label="Kalınlık" stack>
        <SelectBox label="Düğme yazısının kalınlığı" block value={String(button.weight)} options={weightOptions(button.weight)} onChange={(weight) => edit("button.weight", setButton({ weight: Number(weight) }))} />
      </Row>
      <Row label="Harf aralığı" stack>
        <Slider label="Düğme yazısının harf aralığı" value={button.spacing} min={-0.1} max={0.4} step={0.005} unit="em" onChange={(spacing) => edit("button.spacing", setButton({ spacing }))} />
      </Row>
      <Row label="Büyük/küçük harf" stack>
        <Segmented label="Düğme yazısının büyük/küçük harfi" block options={CASE_OPTIONS} value={button.transform} onChange={(transform) => edit("button.transform", setButton({ transform }))} />
      </Row>
    </>
  );
}
