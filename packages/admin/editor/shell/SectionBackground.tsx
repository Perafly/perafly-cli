"use client";

/*
 * Bölüm panelinin "Arka plan" sekmesi: bölümün arka planı (görsel, video ya da sanat), genişliği ve karartması.
 *
 * Üstteki "Görsel | Video | Sanat" arka planın türüdür (`look.media`): sekme görünümün türünü izler, sekme seçmek türü
 * görünüme yazar. Adresi yazılmamış video görünümde tutulamaz (../../core/look.ts `normalizeLook` atar); türü
 * taşımayan görünümde sekme panelin kendi seçimidir. Tür değişince öteki türün ayarları gider (videonun adresi;
 * desenin renkleri, hızı ve ölçeği; sanata geçilince süzgeç), görsel kalır: videoda kapaktır, sanatta çizilmez,
 * görsele dönülünce yeniden arka plandır.
 *
 *   - Görsel: görsel (yükle, değiştir, kaldır), odak noktası ve süzgeç. Önizlemeye tıklamak ya da üzerinde sürüklemek
 *     odak noktasını koyar (`focalX`/`focalY`, yüzde): bölüm daralıp görsel kırpılırken o nokta görünür kalır.
 *   - Video: videonun adresi, kapak görseli ve süzgeç. Yükleme yalnız görseldir (../fields/upload.tsx): videonun
 *     adresi yazılır. Adres kişi yazarken, oynatılabilir olduğu anda uygulanır.
 *   - Sanat: desen (her karo desenin canlı bir küçük kopyasıdır: sitenin kendi bileşeni ve CSS'i, bölümün renk
 *     temasıyla), iki renk, hız ve ölçek.
 *
 * Arka plan kalkınca odak, süzgeç, genişlik ve karartma da kalkar (`normalizeLook`).
 *
 * Karoların önizleme alanı, büyütmesi ve seçili hâlinin halkası satır içi stildir: bu panelin kendi CSS dosyası yok,
 * karolar panellerin ortak karosudur (./panels.css `pfn-preset`).
 */
import { useId, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { videoSource } from "../../core/video";
import { ARTS, THEME_PAINT, arts, filterCss, filters, type BlockLook, type FilterKey } from "../../core/look";
import { safeSrc } from "../../core/url";
import { Backdrop } from "../../react/Backdrop";
import { phaseText, useImageUpload } from "../fields/upload";
import { Icon } from "../icons";
import { Button, ColorField, IconButton, Notice, Row, Segmented, Slider, Spinner, TextBox, type Palette } from "./ui";
import { UI_LANG } from "../lang";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    image: "Görsel",
    video: "Video",
    art: "Sanat",
    kind: "Arka planın türü",
    addImage: "Görsel ekle",
    width: "Arka plan genişliği",
    full: "Boydan boya",
    inset: "İçe çekik",
    overlay: "Karartma",
    overlayInfo: "Arka planın üstüne bölümün zemin renginde serilen örtü: bölümdeki yazı arka planın üstünde okunur kalsın.",
    broken: "Önizleme açılamadı",
    focal: "Odak noktası",
    focalValue: (x: number, y: number) => `Yatay %${x}, dikey %${y}`,
    focalHint: "Odak noktası için görsele tıklayın",
    replace: "Değiştir",
    removeImage: "Görseli kaldır",
    uploading: "Yükleniyor…",
    none: "Yok",
    filter: "Süzgeç",
    filterAmount: "Süzgeç gücü",
    badUrl: "Adres https:// ile ya da sitedeki bir yolla (/…) başlamalı.",
    frameUrl: "YouTube ve Vimeo bağlantıları arka planda oynatılamaz: videonun .mp4 ya da .webm dosyasının adresini yazın.",
    notVideo: "Bu adres bir video dosyası değil: .mp4 ya da .webm ile biten bir adres yazın.",
    videoUrl: "Video adresi",
    videoHint: "Bir .mp4 ya da .webm dosyasının adresi: https://… ya da sitede /…",
    videoNote: "Video sessiz ve döngüde oynar. Hareketi azaltmak isteyen ziyaretçiler kapak görselini görür.",
    addCover: "Kapak görseli ekle",
    pattern: "Desen",
    color1: "Renk 1",
    color2: "Renk 2",
    themeColor: "Temanın rengine dön",
    colorNote: "Değiştirmediğiniz renk bölümün renk temasından gelir: tema değişince o da değişir.",
    speed: "Hız",
    speedInfo: "Sıfırda desen durur.",
    scale: "Ölçek",
  },
  en: {
    image: "Image",
    video: "Video",
    art: "Pattern",
    kind: "Background type",
    addImage: "Add image",
    width: "Background width",
    full: "Full width",
    inset: "Inset",
    overlay: "Overlay",
    overlayInfo: "A layer in the section's background color laid over the background, so the section's text stays readable on top of it.",
    broken: "The preview couldn't be loaded",
    focal: "Focal point",
    focalValue: (x: number, y: number) => `Horizontal ${x}%, vertical ${y}%`,
    focalHint: "Click the image to set the focal point",
    replace: "Replace",
    removeImage: "Remove image",
    uploading: "Uploading…",
    none: "None",
    filter: "Filter",
    filterAmount: "Filter strength",
    badUrl: "The URL must start with https:// or be a path on the site (/…).",
    frameUrl: "YouTube and Vimeo links can't play as a background: enter the URL of the video's .mp4 or .webm file.",
    notVideo: "This URL isn't a video file: enter a URL ending in .mp4 or .webm.",
    videoUrl: "Video URL",
    videoHint: "The URL of an .mp4 or .webm file: https://… or /… on the site",
    videoNote: "The video plays muted and on a loop. Visitors who prefer reduced motion see the cover image.",
    addCover: "Add cover image",
    pattern: "Pattern",
    color1: "Color 1",
    color2: "Color 2",
    themeColor: "Use the theme color",
    colorNote: "A color you don't change comes from the section's color theme and changes with it.",
    speed: "Speed",
    speedInfo: "At zero, the pattern stands still.",
    scale: "Scale",
  },
});

/** Sanat desenleri, adları arayüzün dilinde */
const ART_TILES = arts(UI_LANG);

const clampPercent = (value: number): number => Math.round(Math.min(100, Math.max(0, value)));

/** Adresin son parçası: dosyanın adı */
const fileName = (src: string): string => {
  const last = src.split(/[?#]/)[0].split("/").pop() || src;
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
};

type OnLook = (patch: Partial<BlockLook>) => void;

export interface SectionBackgroundProps {
  look: BlockLook;
  onLook: OnLook;
  /** Sitenin paleti: sanat zemininin renklerinde sunulur */
  palette?: Palette;
}

type Kind = "image" | "video" | "art";

const KINDS: readonly { value: Kind; label: string }[] = [
  { value: "image", label: T.image },
  { value: "video", label: T.video },
  { value: "art", label: T.art },
];

const kindOf = (look: BlockLook): Kind => (look.media === "video" ? "video" : look.media === "art" ? "art" : "image");

export function SectionBackground({ look, onLook, palette }: SectionBackgroundProps) {
  const kind = kindOf(look);
  const [chosen, setChosen] = useState<Kind>(kind);
  const tab = look.media ? kind : chosen;
  const filled = Boolean(look.image || look.video || look.art);

  const choose = (next: Kind) => {
    setChosen(next);
    if (next === kind) return;
    if (next === "image") onLook({ media: undefined });
    // Adressiz video görünüme yazılamaz: yalnız varsa sanat kalkar, görsel (kapak) arka plan olur
    else if (next === "video") onLook({ media: "video" });
    else onLook({ media: "art", art: ARTS[0].key });
  };

  return (
    <div className="pfn-bg">
      <Segmented block label={T.kind} value={tab} onChange={choose} options={KINDS} />
      {tab === "image" ? (
        <>
          <ImageCard look={look} onLook={onLook} addLabel={T.addImage} />
          {look.image ? <FilterTiles look={look} onLook={onLook} /> : null}
        </>
      ) : tab === "video" ? (
        <VideoTab look={look} onLook={onLook} />
      ) : (
        <ArtTab look={look} onLook={onLook} palette={palette} />
      )}
      {filled ? (
        <>
          <Row label={T.width} stack>
            <Segmented
              block
              label={T.width}
              value={look.inset ? "inset" : "full"}
              onChange={(value) => onLook({ inset: value === "inset" ? true : undefined })}
              options={[
                { value: "full", label: T.full, icon: "full-bleed" },
                { value: "inset", label: T.inset, icon: "inset" },
              ]}
            />
          </Row>
          <Row label={T.overlay} stack info={T.overlayInfo}>
            <Slider label={T.overlay} min={0} max={100} unit="%" value={look.overlay ?? 0} onChange={(value) => onLook({ overlay: value })} />
          </Row>
        </>
      ) : null}
    </div>
  );
}

/* ─────────────────────────────── Görsel ─────────────────────────────── */

/** Görsel kartı: görsel yokken kesik çizgili ekleme kutusu, varken önizleme (odak noktası), adı ve işlemleri */
function ImageCard({ look, onLook, addLabel }: { look: BlockLook; onLook: OnLook; addLabel: string }) {
  const image = look.image;
  const src = image?.src ?? "";
  // Yeni görselin odağı eskisinden kalmaz
  const upload = useImageUpload(src, (next) => onLook({ image: { src: next, alt: image?.alt ?? "" }, focalX: undefined, focalY: undefined }));
  /** Açılamayan önizleme adresi */
  const [broken, setBroken] = useState<string | null>(null);
  const x = look.focalX ?? 50;
  const y = look.focalY ?? 50;

  const focus = (nextX: number, nextY: number) => {
    const fx = clampPercent(nextX);
    const fy = clampPercent(nextY);
    if (fx !== x || fy !== y) onLook({ focalX: fx, focalY: fy });
  };
  const pick = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (!box.width || !box.height) return;
    focus(((event.clientX - box.left) / box.width) * 100, ((event.clientY - box.top) / box.height) * 100);
  };

  return (
    <>
      {upload.input}
      <span className="pfs-vh" role="status">
        {phaseText(upload.phase)}
      </span>
      {image ? (
        <div className="pfn-bg-card">
          <div className="pfn-bg-stage" aria-busy={upload.busy || undefined}>
            {broken === src ? (
              <span className="pfn-bg-broken">
                <Icon name="image" size={20} />
                {T.broken}
              </span>
            ) : (
              <div
                className="pfn-bg-frame"
                role="slider"
                tabIndex={0}
                aria-label={T.focal}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={x}
                aria-valuetext={T.focalValue(x, y)}
                onPointerDown={(event) => {
                  if (event.button !== 0) return;
                  event.preventDefault();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  event.currentTarget.focus({ preventScroll: true });
                  pick(event);
                }}
                onPointerMove={(event) => {
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) pick(event);
                }}
                onKeyDown={(event) => {
                  const by = event.shiftKey ? 10 : 1;
                  if (event.key === "ArrowLeft") focus(x - by, y);
                  else if (event.key === "ArrowRight") focus(x + by, y);
                  else if (event.key === "ArrowUp") focus(x, y - by);
                  else if (event.key === "ArrowDown") focus(x, y + by);
                  else return;
                  event.preventDefault();
                }}
              >
                {/* Düz `<img>`: herhangi bir https adresi olabilir, Next.js'in görsel işleyicisi yalnız tanımlı kaynakları açar */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" decoding="async" draggable={false} onError={() => setBroken(src)} />
                <span className="pfn-bg-focal" style={{ left: `${x}%`, top: `${y}%` }} aria-hidden="true" />
              </div>
            )}
          </div>
          <div className="pfn-bg-meta">
            <span className="pfn-bg-name" title={src}>
              {fileName(src)}
            </span>
            <span className="pfn-bg-hint">{T.focalHint}</span>
          </div>
          <div className="pfn-bg-actions">
            <Button variant="ghost" size="sm" upper onClick={upload.open} busy={upload.busy}>
              {T.replace}
            </Button>
            <IconButton icon="trash" label={T.removeImage} tone="danger" size="sm" tip="top" disabled={upload.busy} onClick={() => onLook({ image: undefined })} />
          </div>
        </div>
      ) : (
        <button type="button" className="pfn-bg-add" onClick={upload.open} disabled={upload.busy} aria-busy={upload.busy || undefined}>
          {upload.busy ? <Spinner size={20} /> : <Icon name="plus" size={20} />}
          <span>{upload.busy ? T.uploading : addLabel}</span>
        </button>
      )}
      {upload.error ? (
        <Notice kind="error" onClose={upload.clearError}>
          {upload.error}
        </Notice>
      ) : null}
    </>
  );
}

/* ─────────────────────────────── Karolar ─────────────────────────────── */

/** Karonun önizleme alanı (panellerin ortak karosunun sahnesinden daha yüksek; içindeki görsel ya da desen kırpılır) */
const STAGE: CSSProperties = { position: "relative", height: 44, overflow: "hidden", borderRadius: 4 };
const COVER: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" };
/** Desen karoda dört kat büyük çizilir ve dörtte birine küçültülür: bölümün tamamında nasılsa küçükte de öyle görünür */
const ZOOM: CSSProperties = { position: "absolute", left: 0, top: 0, width: "400%", height: "400%", transform: "scale(0.25)", transformOrigin: "0 0" };
/** Seçili karo: mavi halka (ortak karonun koyu çerçevesi yerine; renk teması çubuklarıyla aynı vurgu) */
const RING: CSSProperties = { boxShadow: "inset 0 0 0 2px var(--pfs-blue)" };
/** Görseli olmayan videonun süzgeç karoları: süzgecin etkisi renkli bir örnekte görünür */
const SAMPLE = "linear-gradient(135deg, #f2b33d, #e8553f 45%, #3a8fd6)";

const FILTER_TILES: readonly { key: FilterKey | null; label: string }[] = [{ key: null, label: T.none }, ...filters(UI_LANG)];

/** Süzgeç karoları (görselle ya da kapakla çizilir) ve seçili süzgecin gücü */
function FilterTiles({ look, onLook }: { look: BlockLook; onLook: OnLook }) {
  const src = look.image?.src;
  const position = `${look.focalX ?? 50}% ${look.focalY ?? 50}%`;
  return (
    <>
      <Row label={T.filter} stack>
        <div className="pfn-presets" role="group" aria-label={T.filter}>
          {FILTER_TILES.map(({ key, label }) => {
            const on = (look.filter ?? null) === key;
            // Küçük karoda tam bulanıklık görseli siler: karo süzgecin türünü gösterir, gücünü değil
            const filter = key ? filterCss({ filter: key, filterAmount: key === "blur" ? 25 : undefined }) : undefined;
            return (
              <button key={key ?? "none"} type="button" className="pfn-preset" aria-pressed={on} style={on ? RING : undefined} onClick={() => onLook({ filter: key ?? undefined })}>
                <span className="pfn-preset-stage" style={STAGE}>
                  {src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={src} alt="" decoding="async" draggable={false} style={{ ...COVER, objectPosition: position, filter }} />
                  ) : (
                    <span style={{ ...COVER, background: SAMPLE, filter }} />
                  )}
                </span>
                <span className="pfn-preset-label">{label}</span>
              </button>
            );
          })}
        </div>
      </Row>
      {look.filter ? (
        <Row label={T.filterAmount} stack>
          <Slider label={T.filterAmount} min={1} max={100} unit="%" value={look.filterAmount ?? 100} onChange={(value) => onLook({ filterAmount: value })} />
        </Row>
      ) : null}
    </>
  );
}

/* ─────────────────────────────── Video ─────────────────────────────── */

/** Adres arka planda oynatılamıyorsa nedeni; oynatılabiliyorsa `null`. Kural Video bloğununkidir (`videoSource`) */
const videoIssue = (text: string): string | null => {
  if (!safeSrc(text)) return T.badUrl;
  const source = videoSource(text);
  if (source?.kind === "file") return null;
  if (source?.kind === "frame") return T.frameUrl;
  return T.notVideo;
};

function VideoTab({ look, onLook }: { look: BlockLook; onLook: OnLook }) {
  const id = useId();
  const saved = look.video ?? "";
  /** Yazılan adres; `null` iken görünümdeki gösterilir */
  const [draft, setDraft] = useState<string | null>(null);
  /** Son onaylanan (Enter, odak kaybı) adresin sorunu */
  const [problem, setProblem] = useState<string | null>(null);
  const issue = problem ?? (draft === null && saved ? videoIssue(saved) : null);

  // Oynatılabilir adres yazıldığı anda uygulanır (tuval hemen gösterir); boşaltılan adres videoyu kaldırır. Hatalı
  // adres yalnız onaylanınca söylenir: yazılırken her adres bir süre hatalıdır
  const apply = (text: string, final: boolean) => {
    const clean = text.trim();
    const trouble = clean ? videoIssue(clean) : null;
    if (trouble !== null) {
      if (final) setProblem(trouble);
      return;
    }
    if (!clean) {
      if (saved) onLook({ video: undefined });
    } else if (clean !== saved) onLook({ media: "video", video: clean });
    if (final) setDraft(null);
  };
  const commit = () => {
    if (draft !== null) apply(draft, true);
  };

  return (
    <>
      <Row label={T.videoUrl} stack htmlFor={`${id}-video`} hint={T.videoHint}>
        <div onBlur={commit}>
          <TextBox
            id={`${id}-video`}
            type="url"
            icon="link"
            value={draft ?? saved}
            label={T.videoUrl}
            placeholder="https://…/video.mp4"
            invalid={issue !== null}
            native
            onChange={(value) => {
              setDraft(value);
              setProblem(null);
              apply(value, false);
            }}
            onEnter={commit}
          />
        </div>
      </Row>
      {issue ? <Notice kind="error">{issue}</Notice> : null}
      <p className="pfn-note">{T.videoNote}</p>
      <ImageCard look={look} onLook={onLook} addLabel={T.addCover} />
      {look.video || look.image ? <FilterTiles look={look} onLook={onLook} /> : null}
    </>
  );
}

/* ─────────────────────────────── Sanat ─────────────────────────────── */

/**
 * Temasız bölümün renkleri: sitenin kendi renkleri, paletin sırasıyla (zemin en koyu, yazı en açık, vurgu). Palet
 * mürekkep ve marka skalasına böyle eşlenir (../../core/theme.ts `themeCss`).
 */
const SITE_PAINT = { bg: 4, fg: 0, ac: 2 } as const;

/**
 * Karonun renkleri: desen sitedeki değişkenlerden okur (../../react/backdrop.css); karo bölümün temasındaki zemin,
 * yazı ve vurgu rengini ve paletin kendisini (desen rengi bir palet sırası olabilir) o değişkenlere yazar.
 */
const paintVars = (palette: Palette | undefined, paint: { bg: number; fg: number; ac: number }): Record<string, string> => {
  if (!palette?.length) return {};
  const vars: Record<string, string> = {};
  palette.forEach((entry, index) => {
    vars[`--pf-p${index + 1}`] = entry.color;
  });
  const color = (index: number): string => palette[index]?.color ?? "";
  vars["--color-ink-950"] = color(paint.bg);
  vars["--color-ink-50"] = color(paint.fg);
  vars["--color-brand-500"] = color(paint.ac);
  return vars;
};

function ArtTab({ look, onLook, palette }: { look: BlockLook; onLook: OnLook; palette?: Palette }) {
  const paint = look.theme ? THEME_PAINT[look.theme] : SITE_PAINT;
  const stage = { ...STAGE, ...paintVars(palette, paint) } as CSSProperties;
  // Verilmemiş renk temanın rengidir: alan onu paletteki adıyla gösterir
  const themed = (index: number): string => (palette?.length ? `@${index + 1}` : "");
  return (
    <>
      <div className="pfn-presets" role="group" aria-label={T.pattern}>
        {ART_TILES.map(({ key, label }) => {
          const on = look.art === key;
          return (
            <button key={key} type="button" className="pfn-preset" aria-pressed={on} style={on ? RING : undefined} onClick={() => onLook({ media: "art", art: key })}>
              <span className="pfn-preset-stage" style={stage}>
                <span style={ZOOM}>
                  <Backdrop look={{ media: "art", art: key, artColor: look.artColor, artColor2: look.artColor2, artSpeed: look.artSpeed, artScale: look.artScale }} />
                </span>
              </span>
              <span className="pfn-preset-label">{label}</span>
            </button>
          );
        })}
      </div>
      <Row label={T.color1}>
        <ColorField label={T.color1} value={look.artColor ?? themed(paint.ac)} palette={palette} onChange={(value) => onLook({ artColor: value || undefined })} />
        {look.artColor ? <IconButton icon="refresh" label={T.themeColor} size="sm" tip="top" onClick={() => onLook({ artColor: undefined })} /> : null}
      </Row>
      <Row label={T.color2}>
        <ColorField label={T.color2} value={look.artColor2 ?? themed(paint.fg)} palette={palette} onChange={(value) => onLook({ artColor2: value || undefined })} />
        {look.artColor2 ? <IconButton icon="refresh" label={T.themeColor} size="sm" tip="top" onClick={() => onLook({ artColor2: undefined })} /> : null}
      </Row>
      <p className="pfn-note">{T.colorNote}</p>
      <Row label={T.speed} stack info={T.speedInfo}>
        <Slider label={T.speed} min={0} max={200} unit="%" value={look.artSpeed ?? 100} onChange={(value) => onLook({ artSpeed: value })} />
      </Row>
      <Row label={T.scale} stack>
        <Slider label={T.scale} min={50} max={200} unit="%" value={look.artScale ?? 100} onChange={(value) => onLook({ artScale: value })} />
      </Row>
    </>
  );
}
