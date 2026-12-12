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
import { MAX_RADIUS, SHAPE_RATIOS, effects, fits, formatCrop, imageBlends, parseCrop, parseRadii, shapes, uniformRadius, type Crop, type ImageProps } from "../../core/image";
import { normalizeProps } from "../../core/normalize";
import type { AnyMeta, Props } from "../../core/types";
import { safeSrc } from "../../core/url";
import type { Shell } from "../env";
import { Icon } from "../icons";
import { CropShade, ImageCrop } from "./ImageCrop";
import { EffectView, ShapeGlyph, ShapeView } from "./ImageViews";
import { Button, ColorField, DrillRow, Group, IconButton, NumberBox, Row, Segmented, SelectBox, Slider, Toggle, type Palette } from "./ui";
import "./image.css";
import { UI_LANG } from "../lang";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    sameCorners: "Bütün köşeler aynı",
    eachCorner: "Köşeler ayrı ayrı",
    topLeft: "Sol üst",
    topRight: "Sağ üst",
    bottomLeft: "Sol alt",
    bottomRight: "Sağ alt",
    corner: (where: string) => `${where} köşe`,
    broken: "Önizleme açılamadı",
    noImage: "Görsel yok: İçerik sekmesinden ekleyin",
    noFile: "Görsel seçilmedi",
    cropped: "Kırpıldı",
    removeCrop: "Kırpmayı kaldır",
    edit: "Görseli düzenle",
    image: "Görsel",
    fit: "Yerleşim",
    shape: "Şekil",
    stretch: "Uzat",
    stretchInfo: "Şekil kendi oranını bırakır, bloğun kutusuna gerilir.",
    corners: "Köşeler",
    radius: "Köşe yarıçapı",
    line: "Çerçeve",
    lineInfo: "Görselin çevresinde ince bir çizgi.",
    effect: "Görsel efekti",
    tint: "Kaplama",
    tintInfo: "Görselin üstüne bir renk serer; ne kadar örteceği opaklıktadır.",
    color: "Renk",
    tintColor: "Kaplamanın rengi",
    opacity: "Opaklık",
    tintOpacity: "Kaplamanın opaklığı",
    blend: "Karışım modu",
    zoom: "Büyütme",
    zoomInfo: "Sitede görsele tıklanınca görsel tam ekranda açılır; Escape ya da dışına tıklamak kapatır.",
    linked: "Görselin bağlantısı var: tıklanınca bağlantıya gider, büyütülmez.",
  },
  en: {
    sameCorners: "All corners the same",
    eachCorner: "Each corner separately",
    topLeft: "Top left",
    topRight: "Top right",
    bottomLeft: "Bottom left",
    bottomRight: "Bottom right",
    corner: (where: string) => `${where} corner`,
    broken: "The preview couldn't be loaded",
    noImage: "No image: add one in the Content tab",
    noFile: "No image selected",
    cropped: "Cropped",
    removeCrop: "Remove crop",
    edit: "Edit image",
    image: "Image",
    fit: "Fit",
    shape: "Shape",
    stretch: "Stretch",
    stretchInfo: "The shape drops its own ratio and stretches to fill the block's box.",
    corners: "Corners",
    radius: "Corner radius",
    line: "Border",
    lineInfo: "A thin line around the image.",
    effect: "Image effect",
    tint: "Overlay",
    tintInfo: "Lays a color over the image; the opacity sets how much it covers.",
    color: "Color",
    tintColor: "Overlay color",
    opacity: "Opacity",
    tintOpacity: "Overlay opacity",
    blend: "Blend mode",
    zoom: "Enlarge on click",
    zoomInfo: "On the site, clicking the image opens it full screen; Escape or a click outside closes it.",
    linked: "The image has a link: clicking it follows the link instead of enlarging it.",
  },
});

/** Yerleşimler, şekiller, efektler ve karışım kipleri, adları arayüzün dilinde */
const FITS = fits(UI_LANG);
const SHAPES = shapes(UI_LANG);
const EFFECTS = effects(UI_LANG);
const IMAGE_BLENDS = imageBlends(UI_LANG);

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
  { value: "all", label: T.sameCorners, icon: "square" },
  { value: "each", label: T.eachCorner, icon: "fill" },
] as const;

/** Köşe kutuları ekrandaki yerleriyle; `index` köşenin `radii`'deki sırasıdır (sol üst, sağ üst, sağ alt, sol alt) */
const CORNER_BOXES = [
  { index: 0, label: T.topLeft },
  { index: 1, label: T.topRight },
  { index: 3, label: T.bottomLeft },
  { index: 2, label: T.bottomRight },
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
            {src ? T.broken : T.noImage}
          </span>
        )}
      </div>
      <div className="pfn-img-card-foot">
        <span className="pfn-img-name" title={name}>
          <span className="pfn-img-file">{name || T.noFile}</span>
          {crop ? <span className="pfn-img-tag">{T.cropped}</span> : null}
        </span>
        {crop ? <IconButton icon="refresh" label={T.removeCrop} size="sm" tip="top" onClick={onClear} /> : null}
        <Button variant="light" size="sm" icon="pencil" disabled={!shown} onClick={onEdit}>
          {T.edit}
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
      <Group title={T.image}>
        <ImageCard src={src} name={fileName(values.image.src)} crop={crop} onEdit={() => setCropping(true)} onClear={() => set({ crop: "", cropSrc: "" })} />
        <div className="pfn-img-fits">
          <Segmented block label={T.fit} options={FITS} value={values.fit} onChange={(fit) => set({ fit })} />
        </div>
        {values.fit === "shape" ? (
          <>
            <div ref={refocus("shape")}>
              <DrillRow
                label={T.shape}
                value={
                  <span className="pfn-img-drill-value">
                    <ShapeGlyph path={shape.path} ratio={shapeRatio} size={16} />
                    {shape.label}
                  </span>
                }
                onClick={() => setView("shape")}
              />
            </div>
            <Row label={T.stretch} htmlFor={ids.stretch} info={T.stretchInfo}>
              <Toggle id={ids.stretch} label={T.stretch} checked={values.stretch} onChange={(stretch) => set({ stretch })} />
            </Row>
          </>
        ) : (
          <>
            <Row label={T.corners}>
              <Segmented
                size="sm"
                iconOnly
                label={T.corners}
                options={CORNER_MODES}
                value={radii ? "each" : "all"}
                onChange={(mode) => set(mode === "each" ? { radii: [uniform, uniform, uniform, uniform].join(" ") } : { radii: "", radius: radii ? radii[0] : uniform })}
              />
              {radii ? null : <NumberBox label={T.radius} unit="px" min={0} max={MAX_RADIUS} width={72} value={uniform} onChange={(radius) => set({ radius })} />}
            </Row>
            {radii ? (
              <div className="pfn-img-radii">
                {CORNER_BOXES.map((corner) => (
                  <div key={corner.index} className="pfn-img-radius">
                    <span className="pfn-img-radius-label" aria-hidden="true">
                      {corner.label}
                    </span>
                    <NumberBox
                      label={T.corner(corner.label)}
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
            <Row label={T.line} htmlFor={ids.line} info={T.lineInfo}>
              {/* Köşe eski davranıştaysa (çerçeveyle gelen 16 px) yerinde kalsın: çizgi kalkınca köşe değişmez */}
              <Toggle id={ids.line} label={T.line} checked={values.rounded} onChange={(rounded) => set(values.radius < 0 ? { rounded, radius: uniform } : { rounded })} />
            </Row>
          </>
        )}
        <div ref={refocus("effect")}>
          <DrillRow label={T.effect} value={effect.label} onClick={() => setView("effect")} />
        </div>
        <Row label={T.tint} htmlFor={ids.tint} info={T.tintInfo}>
          <Toggle id={ids.tint} label={T.tint} checked={values.overlay !== ""} onChange={(on) => set({ overlay: on ? FIRST_TINT : "" })} />
        </Row>
        {values.overlay !== "" ? (
          <>
            <Row label={T.color}>
              <ColorField label={T.tintColor} value={values.overlay} palette={palette} onChange={(overlay) => set({ overlay })} />
            </Row>
            <Row label={T.opacity}>
              <Slider label={T.tintOpacity} min={0} max={100} unit="%" value={values.overlayOpacity} onChange={(overlayOpacity) => set({ overlayOpacity })} />
            </Row>
            <Row label={T.blend}>
              <SelectBox label={T.blend} value={values.blend} options={IMAGE_BLENDS} onChange={(blend) => set({ blend })} />
            </Row>
          </>
        ) : null}
        <Row
          label={T.zoom}
          htmlFor={ids.zoom}
          info={T.zoomInfo}
          hint={linked ? T.linked : undefined}
        >
          <Toggle id={ids.zoom} label={T.zoom} checked={values.lightbox && !linked} disabled={linked} onChange={(lightbox) => set({ lightbox })} />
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
