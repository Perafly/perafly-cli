"use client";

/*
 * "Görseli düzenle": görseli kırpma penceresi (./ImageDesign.tsx açar). Görselin üstünde sürüklenen, köşelerinden
 * (serbest oranda kenarlarından da) boyutlandırılan bir kırpma alanı; hazır oranlar (Serbest, 1:1, 4:3, 3:2, 16:9) ve
 * yakınlaştırma kaydırıcısı (alanı ortası yerinde kalarak küçültür). Alan ok tuşlarıyla da taşınır (Shift ile on
 * kat).
 *
 * Kırpma görselin yüzdesiyle saklanır (builder/blocks/elements/Image.tsx `crop`): dosyaya dokunulmaz, sitede görsel
 * kutusunun içinde büyütülüp kaydırılarak gösterilir. "Uygula" tek geri alma adımıdır; görselin tamamı seçiliyse
 * kırpma kalkar. Kırpılan parçanın piksel oranı hazır orandan ya da görselin kendi ölçüsünden gelir.
 */
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { Crop } from "../../core/image";
import { Button, Group, Modal, Segmented, Slider, cx } from "./ui";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    free: "Serbest",
    ratio: "Oran",
    cropRatio: "Kırpma oranı",
    zoom: "Yakınlaştır",
    zoomLabel: "Yakınlaştırma",
    note: "Alanı sürükleyerek taşıyın, köşelerinden boyutlandırın; ok tuşları da taşır. Dosya değişmez: sitede yalnız bu bölüm görünür.",
    whole: "Görselin tamamı",
    title: "Görseli düzenle",
    cancel: "Vazgeç",
    apply: "Uygula",
    broken: "Görsel açılamadı. Adresini İçerik sekmesinden denetleyin.",
    area: "Kırpma alanı",
  },
  en: {
    free: "Free",
    ratio: "Ratio",
    cropRatio: "Crop ratio",
    zoom: "Zoom",
    zoomLabel: "Zoom",
    note: "Drag the area to move it and resize it from its corners; the arrow keys move it too. The file doesn't change: only this part shows on the site.",
    whole: "Whole image",
    title: "Edit image",
    cancel: "Cancel",
    apply: "Apply",
    broken: "The image couldn't be opened. Check its URL in the Content tab.",
    area: "Crop area",
  },
});

/** Görselin yüzdesiyle alan */
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const FULL: Rect = { x: 0, y: 0, w: 100, h: 100 };

/** Alanın en küçük eni ve boyu (görselin yüzdesi) */
const MIN = 5;

/** Yakınlaştırmanın üst sınırı: alan kendi oranındaki en büyük hâlinin dörtte biri */
const MAX_ZOOM = 4;

const ASPECTS = [
  { value: "free", label: T.free, ratio: 0 },
  { value: "1-1", label: "1:1", ratio: 1 },
  { value: "4-3", label: "4:3", ratio: 4 / 3 },
  { value: "3-2", label: "3:2", ratio: 3 / 2 },
  { value: "16-9", label: "16:9", ratio: 16 / 9 },
] as const;

type AspectId = (typeof ASPECTS)[number]["value"];

type Handle = "move" | "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";

const CORNERS: readonly Handle[] = ["nw", "ne", "sw", "se"];
const EDGES: readonly Handle[] = ["n", "e", "s", "w"];
const HANDLES: readonly Handle[] = ["move", ...CORNERS, ...EDGES];

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** Kayıtlı kırpmanın oranı hazır oranlardan biriyse o (binde beş pay), değilse "Serbest" */
const matchAspect = (crop: Crop | null): AspectId => {
  if (!crop) return "free";
  return ASPECTS.find((item) => item.ratio > 0 && Math.abs(item.ratio - crop.aspect) / item.ratio < 0.005)?.value ?? "free";
};

/** Yüzde uzayında `k` oranlı (en / boy), görsele sığan en büyük alan, ortada */
const largest = (k: number): Rect => {
  const w = Math.min(100, 100 * k);
  const h = w / k;
  return { x: (100 - w) / 2, y: (100 - h) / 2, w, h };
};

/** Alanın kendi oranında görsele sığan en büyük eni */
const widest = (rect: Rect): number => Math.min(100, (100 * rect.w) / rect.h);

/** Ortası yerinde kalarak `w` enine getirilmiş alan (oranı korunur), görselin içinde */
const resizeAround = (rect: Rect, w: number): Rect => {
  const h = (w * rect.h) / rect.w;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  return { x: clamp(cx - w / 2, 0, 100 - w), y: clamp(cy - h / 2, 0, 100 - h), w, h };
};

/**
 * Sürüklenen alan. `k` sabit oran (yüzde uzayında en / boy; serbestte `null`): yalnız köşeler tutulur, karşı köşe
 * yerinde kalır ve en çok değişen boyut öbürünü sürükler.
 */
const dragRect = (start: Rect, handle: Handle, dx: number, dy: number, k: number | null): Rect => {
  if (handle === "move") return { ...start, x: clamp(start.x + dx, 0, 100 - start.w), y: clamp(start.y + dy, 0, 100 - start.h) };
  const east = handle.includes("e");
  const west = handle.includes("w");
  const south = handle.includes("s");
  const north = handle.includes("n");
  const right = start.x + start.w;
  const bottom = start.y + start.h;
  if (k === null) {
    const x1 = west ? clamp(start.x + dx, 0, right - MIN) : start.x;
    const x2 = east ? clamp(right + dx, start.x + MIN, 100) : right;
    const y1 = north ? clamp(start.y + dy, 0, bottom - MIN) : start.y;
    const y2 = south ? clamp(bottom + dy, start.y + MIN, 100) : bottom;
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }
  const ax = east ? start.x : right;
  const ay = south ? start.y : bottom;
  const scaleX = (start.w + (east ? dx : -dx)) / start.w;
  const scaleY = (start.h + (south ? dy : -dy)) / start.h;
  const scale = Math.abs(scaleX - 1) > Math.abs(scaleY - 1) ? scaleX : scaleY;
  const room = Math.min(east ? 100 - ax : ax, (south ? 100 - ay : ay) * k);
  const w = Math.min(Math.max(start.w * scale, MIN, MIN * k), room);
  const h = w / k;
  return { x: east ? ax : ax - w, y: south ? ay : ay - h, w, h };
};

const place = (rect: Rect): CSSProperties => ({ left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%` });

/** Görselin üstünde kırpılan parçanın dışını karartan örtü (pencere ve paneldeki önizleme) */
export function CropShade({ rect }: { rect: Rect }): ReactNode {
  return (
    <div className="pfn-img-shade" aria-hidden="true">
      <div className="pfn-img-hole" style={place(rect)} />
    </div>
  );
}

interface DragState {
  handle: Handle;
  x: number;
  y: number;
  start: Rect;
  width: number;
  height: number;
}

export interface ImageCropProps {
  /** Görselin sitede de çizilecek adresi (../../core/url.ts `safeSrc`) */
  src: string;
  /** Bu görselin kayıtlı kırpması */
  crop: Crop | null;
  /** "Uygula": yeni kırpma; görselin tamamı seçiliyse `null` */
  onApply: (crop: Crop | null) => void;
  onClose: () => void;
}

export function ImageCrop({ src, crop, onApply, onClose }: ImageCropProps): ReactNode {
  const hintId = useId();
  /** Görselin kendi ölçüsü (piksel); yüklenene dek `null` */
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [rect, setRect] = useState<Rect>(() => (crop ? { x: crop.x, y: crop.y, w: crop.w, h: crop.h } : FULL));
  const [aspect, setAspect] = useState<AspectId>(() => matchAspect(crop));
  const drag = useRef<DragState | null>(null);

  const preset = ASPECTS.find((item) => item.value === aspect) ?? ASPECTS[0];
  // Sabit oranın yüzde uzayındaki karşılığı: piksel oranı görselin en / boy oranına bölünür
  const lock = size && preset.ratio > 0 ? (preset.ratio * size.h) / size.w : null;
  const wide = widest(rect);
  const maxZoom = Math.max(1, Math.min(MAX_ZOOM, wide / MIN, (wide * rect.h) / rect.w / MIN));
  const zoom = clamp(wide / rect.w, 1, maxZoom);

  const pickAspect = (next: AspectId) => {
    setAspect(next);
    const ratio = ASPECTS.find((item) => item.value === next)?.ratio ?? 0;
    if (size && ratio > 0) setRect(largest((ratio * size.h) / size.w));
  };

  /** Sürükleme alanın ya da bir tutamacın üstünde başlar; hangisi olduğu ögenin `data-handle`'ındadır */
  const onDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const handle = HANDLES.find((item) => item === event.currentTarget.dataset.handle) ?? "move";
    const frame = event.currentTarget.closest<HTMLElement>(".pfn-img-crop-frame");
    if (!frame) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    // `preventDefault` odağı da durdurur: ok tuşları sürüklenen alanı taşısın diye odak alana elle verilir
    event.currentTarget.closest<HTMLElement>(".pfn-img-crop-rect")?.focus({ preventScroll: true });
    const box = frame.getBoundingClientRect();
    drag.current = { handle, x: event.clientX, y: event.clientY, start: rect, width: box.width, height: box.height };
  };

  const onMove = (event: PointerEvent<HTMLElement>) => {
    const state = drag.current;
    if (!state || state.width === 0 || state.height === 0) return;
    const dx = ((event.clientX - state.x) / state.width) * 100;
    const dy = ((event.clientY - state.y) / state.height) * 100;
    setRect(dragRect(state.start, state.handle, dx, dy, lock));
  };

  const onEnd = () => {
    drag.current = null;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 1;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const delta = moves[event.key];
    if (!delta) return;
    event.preventDefault();
    setRect((current) => dragRect(current, "move", delta[0], delta[1], null));
  };

  const apply = () => {
    if (!size) return;
    if (rect.x <= 0.01 && rect.y <= 0.01 && rect.w >= 99.99 && rect.h >= 99.99) {
      onApply(null);
      return;
    }
    const ratio = preset.ratio > 0 ? preset.ratio : (rect.w * size.w) / (rect.h * size.h);
    onApply({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, aspect: ratio });
  };

  const aside = (
    <div className="pfn-img-crop-side">
      <Group title={T.ratio}>
        <div className="pfn-img-crop-aspects">
          <Segmented block size="sm" label={T.cropRatio} options={ASPECTS} value={aspect} onChange={pickAspect} />
        </div>
      </Group>
      <Group title={T.zoom}>
        <div className="pfn-img-crop-zoom">
          <Slider label={T.zoomLabel} min={1} max={Math.round(maxZoom * 100) / 100} step={0.05} unit="×" value={Math.round(zoom * 100) / 100} disabled={!size || maxZoom <= 1} onChange={(next) => setRect(resizeAround(rect, wide / next))} />
        </div>
      </Group>
      <p id={hintId} className="pfn-img-crop-note">
        {T.note}
      </p>
      <div className="pfn-img-crop-reset">
        <Button
          variant="light"
          size="sm"
          icon="refresh"
          disabled={!size}
          onClick={() => {
            setAspect("free");
            setRect(FULL);
          }}
        >
          {T.whole}
        </Button>
      </div>
    </div>
  );

  return (
    <Modal
      title={T.title}
      onClose={onClose}
      size="medium"
      aside={aside}
      footer={
        <>
          <Button variant="light" onClick={onClose}>
            {T.cancel}
          </Button>
          <Button variant="dark" disabled={!size} onClick={apply}>
            {T.apply}
          </Button>
        </>
      }
    >
      <div className="pfn-img-crop-stage">
        {failed ? (
          <p className="pfn-img-crop-broken">{T.broken}</p>
        ) : (
          <div className="pfn-img-crop-frame">
            {/* Düz `<img>`: herhangi bir https adresi olabilir, Next.js'in görsel işleyicisi yalnız tanımlı kaynakları açar */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt=""
              draggable={false}
              onLoad={(event) => setSize({ w: event.currentTarget.naturalWidth || 1, h: event.currentTarget.naturalHeight || 1 })}
              onError={() => setFailed(true)}
            />
            {size ? (
              <>
                <CropShade rect={rect} />
                <div
                  className="pfn-img-crop-rect"
                  style={place(rect)}
                  role="group"
                  aria-label={T.area}
                  aria-describedby={hintId}
                  tabIndex={0}
                  data-handle="move"
                  onPointerDown={onDown}
                  onPointerMove={onMove}
                  onPointerUp={onEnd}
                  onPointerCancel={onEnd}
                  onKeyDown={onKeyDown}
                >
                  {(lock === null ? [...CORNERS, ...EDGES] : CORNERS).map((handle) => (
                    <span key={handle} className={cx("pfn-img-crop-handle", `is-${handle}`)} data-handle={handle} onPointerDown={onDown} />
                  ))}
                </div>
              </>
            ) : null}
          </div>
        )}
      </div>
    </Modal>
  );
}
