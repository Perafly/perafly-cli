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

/** Renk seçicinin paleti: sitenin beş rengi, `@1` … `@5` */
export type ColorPalette = readonly { token: string; color: string; label: string }[];

/** Dönüşüm alanlarının adları: görünümde ve animasyonun hâlinde aynı */
export const TRANSFORM_LABELS: Readonly<Record<keyof Transform, string>> = {
  rotate: "Döndür",
  scaleX: "Ölçek X",
  scaleY: "Ölçek Y",
  offsetX: "Kaydır X",
  offsetY: "Kaydır Y",
  skewX: "Eğ X",
  skewY: "Eğ Y",
};

const BLEND_LABELS: Readonly<Record<Blend, string>> = {
  normal: "Normal",
  multiply: "Çoğalt",
  screen: "Ekran",
  overlay: "Kaplama",
  darken: "Koyulaştır",
  lighten: "Açıklaştır",
  "color-dodge": "Renk soldurma",
  "color-burn": "Renk yakma",
  "hard-light": "Sert ışık",
  "soft-light": "Yumuşak ışık",
  difference: "Fark",
  exclusion: "Dışlama",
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
        <Group title="Konum">
          <Row label="Dikey hizalama" info="Blok, ızgaradaki kutusundan kısaysa kutunun neresinde duracağı.">
            <Segmented
              iconOnly
              label="Dikey hizalama"
              value={look.valign ?? "top"}
              onChange={(value) => onLook({ valign: value === "top" ? undefined : value })}
              options={[
                { value: "top", label: "Üste", icon: "valign-top" },
                { value: "center", label: "Ortaya", icon: "valign-middle" },
                { value: "bottom", label: "Alta", icon: "valign-bottom" },
              ]}
            />
          </Row>
          <Row label="Kaydırırken tutun" htmlFor={`${idPrefix}-pin`} info="Sayfa kaydırılırken blok, bölümü ekrandan çıkana dek yerinde kalır.">
            <Toggle id={`${idPrefix}-pin`} label="Kaydırırken tutun" checked={look.pin === true} onChange={(on) => onLook({ pin: on ? true : undefined })} />
          </Row>
        </Group>
      ) : null}
      <Group title="Kutu">
        <Row label="Zemin" htmlFor={`${idPrefix}-bg`}>
          <Toggle id={`${idPrefix}-bg`} label="Zemin" checked={hasBg} onChange={(on) => onLook(on ? { bg: FIRST_BG } : { bg: undefined, radius: undefined, pad: undefined })} />
        </Row>
        {hasBg ? (
          <>
            <Row label="Zemin rengi">
              <ColorField label="Zemin rengi" value={look.bg ?? ""} palette={palette} alpha onChange={(value) => onLook({ bg: value || undefined })} />
            </Row>
            <Row label="Köşe">
              <Slider label="Köşe" min={0} max={200} unit="px" value={look.radius ?? 0} onChange={(value) => onLook({ radius: value })} />
            </Row>
            <Row label="İç boşluk">
              <Slider label="İç boşluk" min={0} max={200} unit="px" value={look.pad ?? 0} onChange={(value) => onLook({ pad: value })} />
            </Row>
          </>
        ) : null}
        <Row label="Çerçeve">
          <Segmented
            iconOnly
            label="Çerçeve"
            value={look.stroke ?? "none"}
            onChange={(value) => onLook(value === "none" ? { stroke: undefined, strokeColor: undefined, strokeWidth: undefined } : { stroke: value, strokeColor: look.strokeColor ?? FIRST_STROKE })}
            options={[
              { value: "none", label: "Çerçeve yok", icon: "stroke-none" },
              { value: "solid", label: "Düz çizgi", icon: "stroke-solid" },
              { value: "dashed", label: "Kesik çizgi", icon: "stroke-dashed" },
            ]}
          />
        </Row>
        {look.stroke ? (
          <>
            <Row label="Çizgi rengi">
              <ColorField label="Çizgi rengi" value={look.strokeColor ?? ""} palette={palette} alpha onChange={(value) => onLook({ strokeColor: value || undefined })} />
            </Row>
            <Row label="Kalınlık">
              <Slider label="Çizgi kalınlığı" min={1} max={20} unit="px" value={look.strokeWidth ?? 1} onChange={(value) => onLook({ strokeWidth: value })} />
            </Row>
          </>
        ) : null}
        <Row label="Karışım" info="Bloğun arkasındaki renklerle nasıl karışacağı.">
          <SelectBox label="Karışım" value={look.blend ?? "normal"} options={BLEND_OPTIONS} onChange={(value) => onLook({ blend: value === "normal" ? undefined : value })} />
        </Row>
        <Row label="Bulanıklık" htmlFor={`${idPrefix}-blur`} info="Bloğun arkasında kalanı buzlu cam gibi bulanıklaştırır; yarı saydam bir zeminle iyi görünür.">
          <Toggle id={`${idPrefix}-blur`} label="Bulanıklık" checked={hasBlur} onChange={(on) => onLook({ blur: on ? FIRST_BLUR : undefined })} />
        </Row>
        {hasBlur ? (
          <Row label="Miktar">
            <Slider label="Bulanıklık miktarı" min={1} max={60} unit="px" value={look.blur ?? FIRST_BLUR} onChange={(value) => onLook({ blur: value })} />
          </Row>
        ) : null}
      </Group>
      <Group title="Dönüşümler" action={<IconButton icon="refresh" label="Dönüşümleri sıfırla" size="sm" tip="top" disabled={!transformed} onClick={() => onLook(RESET)} />}>
        <div className="pfn-rows">
          <Row label="Opaklık">
            <Slider label="Opaklık" min={0} max={100} unit="%" value={look.opacity ?? 100} onChange={(value) => onLook({ opacity: value })} />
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
