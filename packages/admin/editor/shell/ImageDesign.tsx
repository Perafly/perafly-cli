"use client";

/*
 * Görsel bloğunun "Tasarım" sekmesinin başı: Sığdır | Doldur | Şekil, köşeler, görsel efekti, kaplama, büyütme
 * (ışık kutusu) ve görseli kırpma. Blok paneli bunu `BlockMeta.designPanel === "image"` olan blokta çizer
 * (./BlockPanel.tsx); burada çizilen alanlar blok tanımında `custom: true` taşır (builder/blocks/elements/Image.tsx,
 * ayarların anlamı orada).
 *
 * Başta görselin kartı durur: önizleme (kırpılmışsa kırpılan parçanın dışı karartılmış), "Görseli düzenle" (kırpma
 * penceresi: ./ImageCrop.tsx) ve kırpmayı kaldırma. "Görsel efekti" ve "Şekil" alt görünümdür (./ImageViews.tsx);
 * alt görünüm açıkken panelin öteki grupları gizlenir (./image.css). Her değişiklik tek geri alma adımıdır: birlikte
 * değişen ayarlar (kırpma ve görseli, çerçeve ve köşesi) tek yamada gider.
 */
import { useState, type ReactNode } from "react";
import { EFFECTS, FITS, IMAGE_BLENDS, MAX_RADIUS, SHAPES, SHAPE_RATIOS, formatCrop, parseCrop, parseRadii, uniformRadius, type Crop, type ImageProps } from "../../core/image";
import { normalizeProps } from "../../core/normalize";
import type { AnyMeta, Props } from "../../core/types";
import { safeSrc } from "../../core/url";
import type { Shell } from "../env";
import { Icon } from "../icons";
import { CropShade, ImageCrop } from "./ImageCrop";
import { EffectView, ShapeGlyph, ShapeView } from "./ImageViews";
import { Button, ColorField, DrillRow, Group, IconButton, NumberBox, Row, Segmented, SelectBox, Slider, Toggle, type Palette } from "./ui";
import "./image.css";

export interface ImageDesignProps {
  /** Bloğun türü: ayarları onun alanlarına göre okunur */
  def: AnyMeta;
  /** Bloğun ayarları, varsayılanlarla tamamlanmış */
  props: Props;
  /** Birkaç ayarı tek adımda değiştirir (tek geri alma adımı) */
  onProps: (patch: Props) => void;
  palette: Palette;
  idPrefix: string;
  shell: Shell;
}

type View = "main" | "effect" | "shape";

/** Kaplamanın ilk rengi; ne kadar örteceği opaklık kaydırıcısındadır */
const FIRST_TINT = "#000000";

const CORNER_MODES = [
  { value: "all", label: "Bütün köşeler aynı", icon: "square" },
  { value: "each", label: "Köşeler ayrı ayrı", icon: "fill" },
] as const;

/** Köşe kutuları ekrandaki yerleriyle; `index` köşenin `radii`'deki sırasıdır (sol üst, sağ üst, sağ alt, sol alt) */
const CORNER_BOXES = [
  { index: 0, label: "Sol üst" },
  { index: 1, label: "Sağ üst" },
  { index: 3, label: "Sol alt" },
  { index: 2, label: "Sağ alt" },
] as const;

/** Alt görünümden dönülünce odak, onu açan satıra döner */
const focusButton = (node: HTMLDivElement | null) => {
  node?.querySelector("button")?.focus({ preventScroll: true });
};

/** Adresin son parçası: kartta dosyanın adı */
const fileName = (src: string): string => {
  const last = src.split(/[?#]/)[0].split("/").pop() ?? "";
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
};

/** Görselin kartı: önizleme, adı, kırpma */
function ImageCard({ src, name, crop, onEdit, onClear }: { src: string; name: string; crop: Crop | null; onEdit: () => void; onClear: () => void }): ReactNode {
  /** Açılamayan önizleme adresi */
  const [broken, setBroken] = useState<string | null>(null);
  const shown = src !== "" && broken !== src;
  return (
    <div className="pfn-img-card">
      <div className="pfn-img-thumb">
        {shown ? (
          <div className="pfn-img-thumb-frame">
            {/* Düz `<img>`: herhangi bir https adresi olabilir, Next.js'in görsel işleyicisi yalnız tanımlı kaynakları açar */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" decoding="async" draggable={false} onError={() => setBroken(src)} />
            {crop ? <CropShade rect={crop} /> : null}
          </div>
        ) : (
          <span className="pfn-img-none">
            <Icon name="image" size={20} />
            {src ? "Önizleme açılamadı" : "Görsel yok: İçerik sekmesinden ekleyin"}
          </span>
        )}
      </div>
      <div className="pfn-img-card-foot">
        <span className="pfn-img-name" title={name}>
          <span className="pfn-img-file">{name || "Görsel seçilmedi"}</span>
          {crop ? <span className="pfn-img-tag">Kırpıldı</span> : null}
        </span>
        {crop ? <IconButton icon="refresh" label="Kırpmayı kaldır" size="sm" tip="top" onClick={onClear} /> : null}
        <Button variant="light" size="sm" icon="pencil" disabled={!shown} onClick={onEdit}>
          Görseli düzenle
        </Button>
      </div>
    </div>
  );
}

export function ImageDesign({ def, props, onProps, palette, idPrefix }: ImageDesignProps): ReactNode {
  const [view, setView] = useState<View>("main");
  /** Kişinin en son döndüğü alt görünüm: ana görünüm açılınca odak onun satırına geçer */
  const [from, setFrom] = useState<View | null>(null);
  const [cropping, setCropping] = useState(false);
  // Panel belgedeki ham ayarları alır (yarım yazılmış bir adres de olabilir); burada sitedeki gibi okunur
  const values = normalizeProps(def, props) as unknown as ImageProps;
  const set = (patch: Partial<ImageProps>) => onProps(patch);
  const src = safeSrc(values.image.src);
  // Kırpma yalnız yapıldığı görsel içindir: görsel değiştiyse yok sayılır
  const crop = values.cropSrc === values.image.src ? parseCrop(values.crop) : null;
  const back = (name: View) => () => {
    setFrom(name);
    setView("main");
  };
  // Odak bir kez geçer: satır sonra yeniden çizilirse (yerleşim değişip geri gelince) odak yerinden oynamaz
  const refocus = (name: View) =>
    from === name
      ? (node: HTMLDivElement | null) => {
          if (!node) return;
          focusButton(node);
          setFrom(null);
        }
      : undefined;

  if (view === "effect") return <EffectView src={src} value={values.effect} onPick={(effect) => set({ effect })} onBack={back("effect")} />;
  if (view === "shape") return <ShapeView shape={values.shape} ratio={values.shapeRatio} stretch={values.stretch} idPrefix={idPrefix} onProps={set} onBack={back("shape")} />;

  const radii = parseRadii(values.radii);
  const uniform = uniformRadius(values.radius, values.rounded);
  const shape = SHAPES.find((item) => item.value === values.shape) ?? SHAPES[0];
  const shapeRatio = (SHAPE_RATIOS.find((item) => item.value === values.shapeRatio) ?? SHAPE_RATIOS[0]).ratio;
  const effect = EFFECTS.find((item) => item.value === values.effect) ?? EFFECTS[0];
  const linked = values.link !== "";
  const ids = {
    stretch: `${idPrefix}-img-stretch`,
    line: `${idPrefix}-img-line`,
    tint: `${idPrefix}-img-tint`,
    zoom: `${idPrefix}-img-zoom`,
  };

  return (
    <div className="pfn-img">
      <Group title="Görsel">
        <ImageCard src={src} name={fileName(values.image.src)} crop={crop} onEdit={() => setCropping(true)} onClear={() => set({ crop: "", cropSrc: "" })} />
        <div className="pfn-img-fits">
          <Segmented block label="Yerleşim" options={FITS} value={values.fit} onChange={(fit) => set({ fit })} />
        </div>
        {values.fit === "shape" ? (
          <>
            <div ref={refocus("shape")}>
              <DrillRow
                label="Şekil"
                value={
                  <span className="pfn-img-drill-value">
                    <ShapeGlyph path={shape.path} ratio={shapeRatio} size={16} />
                    {shape.label}
                  </span>
                }
                onClick={() => setView("shape")}
              />
            </div>
            <Row label="Uzat" htmlFor={ids.stretch} info="Şekil kendi oranını bırakır, bloğun kutusuna gerilir.">
              <Toggle id={ids.stretch} label="Uzat" checked={values.stretch} onChange={(stretch) => set({ stretch })} />
            </Row>
          </>
        ) : (
          <>
            <Row label="Köşeler">
              <Segmented
                size="sm"
                iconOnly
                label="Köşeler"
                options={CORNER_MODES}
                value={radii ? "each" : "all"}
                onChange={(mode) => set(mode === "each" ? { radii: [uniform, uniform, uniform, uniform].join(" ") } : { radii: "", radius: radii ? radii[0] : uniform })}
              />
              {radii ? null : <NumberBox label="Köşe yarıçapı" unit="px" min={0} max={MAX_RADIUS} width={72} value={uniform} onChange={(radius) => set({ radius })} />}
            </Row>
            {radii ? (
              <div className="pfn-img-radii">
                {CORNER_BOXES.map((corner) => (
                  <div key={corner.index} className="pfn-img-radius">
                    <span className="pfn-img-radius-label" aria-hidden="true">
                      {corner.label}
                    </span>
                    <NumberBox
                      label={`${corner.label} köşe`}
                      unit="px"
                      min={0}
                      max={MAX_RADIUS}
                      value={radii[corner.index]}
                      onChange={(value) => set({ radii: radii.map((old, index) => (index === corner.index ? value : old)).join(" ") })}
                    />
                  </div>
                ))}
              </div>
            ) : null}
            <Row label="Çerçeve" htmlFor={ids.line} info="Görselin çevresinde ince bir çizgi.">
              {/* Köşe eski davranıştaysa (çerçeveyle gelen 16 px) yerinde kalsın: çizgi kalkınca köşe değişmez */}
              <Toggle id={ids.line} label="Çerçeve" checked={values.rounded} onChange={(rounded) => set(values.radius < 0 ? { rounded, radius: uniform } : { rounded })} />
            </Row>
          </>
        )}
        <div ref={refocus("effect")}>
          <DrillRow label="Görsel efekti" value={effect.label} onClick={() => setView("effect")} />
        </div>
        <Row label="Kaplama" htmlFor={ids.tint} info="Görselin üstüne bir renk serer; ne kadar örteceği opaklıktadır.">
          <Toggle id={ids.tint} label="Kaplama" checked={values.overlay !== ""} onChange={(on) => set({ overlay: on ? FIRST_TINT : "" })} />
        </Row>
        {values.overlay !== "" ? (
          <>
            <Row label="Renk">
              <ColorField label="Kaplamanın rengi" value={values.overlay} palette={palette} onChange={(overlay) => set({ overlay })} />
            </Row>
            <Row label="Opaklık">
              <Slider label="Kaplamanın opaklığı" min={0} max={100} unit="%" value={values.overlayOpacity} onChange={(overlayOpacity) => set({ overlayOpacity })} />
            </Row>
            <Row label="Karışım modu">
              <SelectBox label="Karışım modu" value={values.blend} options={IMAGE_BLENDS} onChange={(blend) => set({ blend })} />
            </Row>
          </>
        ) : null}
        <Row
          label="Büyütme"
          htmlFor={ids.zoom}
          info="Sitede görsele tıklanınca görsel tam ekranda açılır; Escape ya da dışına tıklamak kapatır."
          hint={linked ? "Görselin bağlantısı var: tıklanınca bağlantıya gider, büyütülmez." : undefined}
        >
          <Toggle id={ids.zoom} label="Büyütme" checked={values.lightbox && !linked} disabled={linked} onChange={(lightbox) => set({ lightbox })} />
        </Row>
      </Group>
      {cropping && src ? (
        <ImageCrop
          src={src}
          crop={crop}
          onClose={() => setCropping(false)}
          onApply={(next) => {
            set(next ? { crop: formatCrop(next), cropSrc: values.image.src } : { crop: "", cropSrc: "" });
            setCropping(false);
          }}
        />
      ) : null}
    </div>
  );
}
