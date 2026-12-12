"use client";

/*
 * Blok panelinin "Tasarım" sekmesinde, türün kendi alanlarının altındaki görünüm ayarları (../../core/look.ts):
 * ızgaradaki yerleşim, zemin, çerçeve, karışım, bulanıklık ve dönüşümler. Bölüm (kökteki blok) bunları taşımaz.
 * Grup adları ("Konum", "Kutu") türlerin alan gruplarında ("Yerleşim", "Görünüm") geçmez: aynı başlık iki kez görünmez.
 *
 * Her değişiklik bir `look` yamasıdır; `undefined` ayarı kaldırır. Etkisiz değer (saydamlık 100, dönüş 0) depoda
 * atılır (`mergeLook`): panel onu ayrıca temizlemez.
 */
import { BLENDS, TRANSFORM_KEYS, TRANSFORM_RANGES, type Blend, type BlockLook, type Transform } from "../../core/look";
import { ColorField, Group, IconButton, Row, Segmented, SelectBox, Slider, Toggle } from "./ui";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    rotate: "Döndür",
    scaleX: "Ölçek X",
    scaleY: "Ölçek Y",
    offsetX: "Kaydır X",
    offsetY: "Kaydır Y",
    skewX: "Eğ X",
    skewY: "Eğ Y",
    normal: "Normal",
    multiply: "Çoğalt",
    screen: "Ekran",
    overlay: "Kaplama",
    darken: "Koyulaştır",
    lighten: "Açıklaştır",
    colorDodge: "Renk soldurma",
    colorBurn: "Renk yakma",
    hardLight: "Sert ışık",
    softLight: "Yumuşak ışık",
    difference: "Fark",
    exclusion: "Dışlama",
    position: "Konum",
    valign: "Dikey hizalama",
    valignInfo: "Blok, ızgaradaki kutusundan kısaysa kutunun neresinde duracağı.",
    top: "Üste",
    middle: "Ortaya",
    bottom: "Alta",
    pin: "Kaydırırken tutun",
    pinInfo: "Sayfa kaydırılırken blok, bölümü ekrandan çıkana dek yerinde kalır.",
    box: "Kutu",
    bg: "Zemin",
    bgColor: "Zemin rengi",
    radius: "Köşe",
    pad: "İç boşluk",
    stroke: "Çerçeve",
    noStroke: "Çerçeve yok",
    solid: "Düz çizgi",
    dashed: "Kesik çizgi",
    strokeColor: "Çizgi rengi",
    strokeWidth: "Kalınlık",
    strokeWidthLabel: "Çizgi kalınlığı",
    blend: "Karışım",
    blendInfo: "Bloğun arkasındaki renklerle nasıl karışacağı.",
    blur: "Bulanıklık",
    blurInfo: "Bloğun arkasında kalanı buzlu cam gibi bulanıklaştırır; yarı saydam bir zeminle iyi görünür.",
    amount: "Miktar",
    blurAmount: "Bulanıklık miktarı",
    transforms: "Dönüşümler",
    reset: "Dönüşümleri sıfırla",
    opacity: "Opaklık",
  },
  en: {
    rotate: "Rotate",
    scaleX: "Scale X",
    scaleY: "Scale Y",
    offsetX: "Move X",
    offsetY: "Move Y",
    skewX: "Skew X",
    skewY: "Skew Y",
    normal: "Normal",
    multiply: "Multiply",
    screen: "Screen",
    overlay: "Overlay",
    darken: "Darken",
    lighten: "Lighten",
    colorDodge: "Color dodge",
    colorBurn: "Color burn",
    hardLight: "Hard light",
    softLight: "Soft light",
    difference: "Difference",
    exclusion: "Exclusion",
    position: "Position",
    valign: "Vertical alignment",
    valignInfo: "Where the block sits in its grid box when it's shorter than the box.",
    top: "Top",
    middle: "Middle",
    bottom: "Bottom",
    pin: "Stick while scrolling",
    pinInfo: "While the page scrolls, the block stays in place until its section leaves the screen.",
    box: "Box",
    bg: "Background",
    bgColor: "Background color",
    radius: "Corners",
    pad: "Padding",
    stroke: "Border",
    noStroke: "No border",
    solid: "Solid line",
    dashed: "Dashed line",
    strokeColor: "Line color",
    strokeWidth: "Thickness",
    strokeWidthLabel: "Line thickness",
    blend: "Blend",
    blendInfo: "How the block blends with the colors behind it.",
    blur: "Blur",
    blurInfo: "Blurs what's behind the block like frosted glass; it looks best with a semi-transparent background.",
    amount: "Amount",
    blurAmount: "Blur amount",
    transforms: "Transforms",
    reset: "Reset transforms",
    opacity: "Opacity",
  },
});

/** Renk seçicinin paleti: sitenin beş rengi, `@1` … `@5` */
export type ColorPalette = readonly { token: string; color: string; label: string }[];

/** Dönüşüm alanlarının adları: görünümde ve animasyonun hâlinde aynı */
export const TRANSFORM_LABELS: Readonly<Record<keyof Transform, string>> = {
  rotate: T.rotate,
  scaleX: T.scaleX,
  scaleY: T.scaleY,
  offsetX: T.offsetX,
  offsetY: T.offsetY,
  skewX: T.skewX,
  skewY: T.skewY,
};

const BLEND_LABELS: Readonly<Record<Blend, string>> = {
  normal: T.normal,
  multiply: T.multiply,
  screen: T.screen,
  overlay: T.overlay,
  darken: T.darken,
  lighten: T.lighten,
  "color-dodge": T.colorDodge,
  "color-burn": T.colorBurn,
  "hard-light": T.hardLight,
  "soft-light": T.softLight,
  difference: T.difference,
  exclusion: T.exclusion,
};

const BLEND_OPTIONS = BLENDS.map((blend) => ({ value: blend, label: BLEND_LABELS[blend] }));

/** Zemin açılınca ilk renk: paletin en açık rengi */
const FIRST_BG = "@1";
/** Çerçeve açılınca ilk renk: paletin vurgu rengi (koyu ve açık bölümde de görünür) */
const FIRST_STROKE = "@3";
/** Bulanıklık açılınca ilk değer, piksel */
const FIRST_BLUR = 12;

/** Dönüşümleri sıfırlayan yama */
const RESET: Partial<BlockLook> = Object.fromEntries([...TRANSFORM_KEYS, "opacity"].map((key) => [key, undefined]));

export interface LookDesignProps {
  look: BlockLook;
  /** Blok serbest bir ızgarada: dikey hizalama ve tutunma da ayarlanır */
  grid: boolean;
  palette: ColorPalette;
  onLook: (patch: Partial<BlockLook>) => void;
  /** Girdi kimliklerinin öneki */
  idPrefix: string;
}

export function LookDesign({ look, grid, palette, onLook, idPrefix }: LookDesignProps) {
  const hasBg = look.bg !== undefined;
  const hasBlur = look.blur !== undefined;
  const transformed = look.opacity !== undefined || TRANSFORM_KEYS.some((key) => look[key] !== undefined);
  return (
    <>
      {grid ? (
        <Group title={T.position}>
          <Row label={T.valign} info={T.valignInfo}>
            <Segmented
              iconOnly
              label={T.valign}
              value={look.valign ?? "top"}
              onChange={(value) => onLook({ valign: value === "top" ? undefined : value })}
              options={[
                { value: "top", label: T.top, icon: "valign-top" },
                { value: "center", label: T.middle, icon: "valign-middle" },
                { value: "bottom", label: T.bottom, icon: "valign-bottom" },
              ]}
            />
          </Row>
          <Row label={T.pin} htmlFor={`${idPrefix}-pin`} info={T.pinInfo}>
            <Toggle id={`${idPrefix}-pin`} label={T.pin} checked={look.pin === true} onChange={(on) => onLook({ pin: on ? true : undefined })} />
          </Row>
        </Group>
      ) : null}
      <Group title={T.box}>
        <Row label={T.bg} htmlFor={`${idPrefix}-bg`}>
          <Toggle id={`${idPrefix}-bg`} label={T.bg} checked={hasBg} onChange={(on) => onLook(on ? { bg: FIRST_BG } : { bg: undefined, radius: undefined, pad: undefined })} />
        </Row>
        {hasBg ? (
          <>
            <Row label={T.bgColor}>
              <ColorField label={T.bgColor} value={look.bg ?? ""} palette={palette} alpha onChange={(value) => onLook({ bg: value || undefined })} />
            </Row>
            <Row label={T.radius}>
              <Slider label={T.radius} min={0} max={200} unit="px" value={look.radius ?? 0} onChange={(value) => onLook({ radius: value })} />
            </Row>
            <Row label={T.pad}>
              <Slider label={T.pad} min={0} max={200} unit="px" value={look.pad ?? 0} onChange={(value) => onLook({ pad: value })} />
            </Row>
          </>
        ) : null}
        <Row label={T.stroke}>
          <Segmented
            iconOnly
            label={T.stroke}
            value={look.stroke ?? "none"}
            onChange={(value) => onLook(value === "none" ? { stroke: undefined, strokeColor: undefined, strokeWidth: undefined } : { stroke: value, strokeColor: look.strokeColor ?? FIRST_STROKE })}
            options={[
              { value: "none", label: T.noStroke, icon: "stroke-none" },
              { value: "solid", label: T.solid, icon: "stroke-solid" },
              { value: "dashed", label: T.dashed, icon: "stroke-dashed" },
            ]}
          />
        </Row>
        {look.stroke ? (
          <>
            <Row label={T.strokeColor}>
              <ColorField label={T.strokeColor} value={look.strokeColor ?? ""} palette={palette} alpha onChange={(value) => onLook({ strokeColor: value || undefined })} />
            </Row>
            <Row label={T.strokeWidth}>
              <Slider label={T.strokeWidthLabel} min={1} max={20} unit="px" value={look.strokeWidth ?? 1} onChange={(value) => onLook({ strokeWidth: value })} />
            </Row>
          </>
        ) : null}
        <Row label={T.blend} info={T.blendInfo}>
          <SelectBox label={T.blend} value={look.blend ?? "normal"} options={BLEND_OPTIONS} onChange={(value) => onLook({ blend: value === "normal" ? undefined : value })} />
        </Row>
        <Row label={T.blur} htmlFor={`${idPrefix}-blur`} info={T.blurInfo}>
          <Toggle id={`${idPrefix}-blur`} label={T.blur} checked={hasBlur} onChange={(on) => onLook({ blur: on ? FIRST_BLUR : undefined })} />
        </Row>
        {hasBlur ? (
          <Row label={T.amount}>
            <Slider label={T.blurAmount} min={1} max={60} unit="px" value={look.blur ?? FIRST_BLUR} onChange={(value) => onLook({ blur: value })} />
          </Row>
        ) : null}
      </Group>
      <Group title={T.transforms} action={<IconButton icon="refresh" label={T.reset} size="sm" tip="top" disabled={!transformed} onClick={() => onLook(RESET)} />}>
        <div className="pfn-rows">
          <Row label={T.opacity}>
            <Slider label={T.opacity} min={0} max={100} unit="%" value={look.opacity ?? 100} onChange={(value) => onLook({ opacity: value })} />
          </Row>
          {TRANSFORM_KEYS.map((key) => {
            const range = TRANSFORM_RANGES[key];
            return (
              <Row key={key} label={TRANSFORM_LABELS[key]}>
                <Slider label={TRANSFORM_LABELS[key]} min={range.min} max={range.max} unit={range.unit} value={look[key] ?? range.neutral} onChange={(value) => onLook({ [key]: value })} />
              </Row>
            );
          })}
        </div>
      </Group>
    </>
  );
}
