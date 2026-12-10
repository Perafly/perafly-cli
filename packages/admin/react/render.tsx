/*
 * Belgeyi çizer: her blok için katalogdaki bileşeni, ayarları ve yuvalarıyla çağırır.
 *
 * Yayındaki sayfada sunucu bileşeni olarak çalışır. Düzenleyicinin tuvalinde (`edit`) tarayıcıda çalışır; her bloğun
 * köküne `data-b="<kimlik>"`, her yuvaya `data-slot="<kimlik>:<yuva>"`, yerinde yazılabilen her metne
 * `data-f="<alan>"` yazar. Tuval blokları, bırakma yerlerini ve seçimi bu işaretlerden bulur (../editor/canvas).
 *
 * ÇERÇEVE
 *
 * Bir bloğun türünden bağımsız ayarları da burada uygulanır (../core/box.ts, look.ts, motion.ts):
 *
 *   - bölümün renk teması (`data-pf-theme`) ve bloğun animasyonları (`data-pfm`) birer özniteliktir: bloğun kök
 *     ögesine yayılır, sayfaya öge eklemez;
 *   - serbest ızgaradaki blok bir hücreyle (`pfg-cell`), görünümü olan öge bir kutuyla (`pfx`), arka planı (görsel,
 *     video ya da sanat: ./Backdrop.tsx) olan bölüm arka planın katmanıyla (`pfx-bg`) sarılır. Sarılan blokta işaretler
 *     sarmalayıcıya konur: tuvalde seçilen, taşınan ve boyutlanan kutu odur.
 *
 * Hiçbiri olmayan blok sarılmaz ve yayında hiçbir işaret taşımaz: düzenleyicinin bu özelliklerini kullanmayan sayfanın
 * HTML'i, bloklarının kendi HTML'idir. Görünümleri ./frame.css'tedir.
 */
import "./frame.css";
import Image from "next/image";
import { memo, type CSSProperties, type ReactNode } from "react";
import { isOptimizable, type SiteData } from "@site/data";
import { BLOCKS } from "@site/blocks";
import { lastRow, type Rect } from "../core/box";
import { lookStyle } from "../core/look";
import { motionAttr } from "../core/motion";
import { mobileLayout, renderProps } from "../core/normalize";
import type { Block } from "../core/types";
import { Backdrop, filterStyle } from "./Backdrop";
import { SlotHint } from "./Empty";
import type { Attrs, SlotView } from "./types";

const NONE: Attrs = {};

const unmarked = (): Attrs => NONE;

/**
 * Yerinde yazma işareti. Bloğun asıl metni (`BlockMeta.main`) ve liste ögelerinin metinleri ayrıca `data-f-main`
 * taşır: tuvalde boşken de yer tutarlar (içine yazılabilsin diye). Öteki boş metinler sitede olduğu gibi görünmez
 * (../editor/canvas/canvas.css); onlar panelden doldurulur. İşlev asıl alan başına bir kez kurulur: `memo`
 * bozulmaz.
 */
const MARKERS = new Map<string, (field: string) => Attrs>();
const markerOf = (main: string | undefined): ((field: string) => Attrs) => {
  const key = main ?? "";
  let marker = MARKERS.get(key);
  if (!marker) {
    marker = (field): Attrs => (field === main || field.includes(".") ? { "data-f": field, "data-f-main": "" } : { "data-f": field });
    MARKERS.set(key, marker);
  }
  return marker;
};

/** Telefondaki kutunun `memo`'dan değişmeden geçen yazımı: "x/y/w/h" */
const pack = (rect: Rect): string => `${rect.x}/${rect.y}/${rect.w}/${rect.h}`;

interface ViewProps {
  block: Block;
  data: SiteData;
  edit: boolean;
  /** Blok kökte duruyor (bölüm) */
  root?: boolean;
  /** Blok serbest ızgaranın bir hücresinde: telefondaki kutusu, "x/y/w/h" */
  cell?: string;
}

/**
 * Tek blok. `memo`: belge değişince yalnız değişen bloğun dalı yeniden çizilir (ağaç işlemleri değişmeyen bloğu aynı
 * nesne olarak bırakır, ../core/tree.ts). Katalogda olmayan türün bloğu ve gizlenmiş blok çizilmez.
 */
export const BlockView = memo(function BlockView({ block, data, edit, root = false, cell }: ViewProps) {
  const def = BLOCKS.get(block.type);
  const look = block.look;
  if (!def || look?.hidden) return null;

  const slots: Record<string, SlotView> = {};
  for (const slot of def.slots ?? []) {
    const children = block.slots?.[slot.name] ?? [];
    const view: SlotView = { attrs: NONE, children: null, empty: children.length === 0 };
    if (edit) view.attrs = slot.grid ? { "data-slot": `${block.id}:${slot.name}`, "data-grid": "" } : { "data-slot": `${block.id}:${slot.name}` };
    if (slot.grid) {
      const mobile = mobileLayout(BLOCKS, children);
      const shown = children.map((child, index) => ({ child, m: mobile[index] })).filter(({ child }) => !child.look?.hidden);
      view.extent = { d: lastRow(shown.flatMap(({ child }) => (child.box ? [child.box.d] : []))), m: lastRow(shown.map(({ m }) => m)) };
      view.children = shown.map(({ child, m }) => <BlockView key={child.id} block={child} data={data} edit={edit} cell={pack(m)} />);
    } else if (children.length) view.children = children.map((child) => <BlockView key={child.id} block={child} data={data} edit={edit} />);
    if (edit && !children.length) view.children = <SlotHint label={slot.label} />;
    slots[slot.name] = view;
  }

  const marks: Record<string, string> = {};
  if (edit) marks["data-b"] = block.id;
  if (root && look?.theme) marks["data-pf-theme"] = look.theme;
  if (block.motion?.length) marks["data-pfm"] = motionAttr(block.motion);
  const attrs: Attrs = Object.keys(marks).length ? marks : NONE;

  const style = !root && look ? lookStyle(look) : NONE;
  const styled = Object.keys(style).length > 0;
  // Arka planı olan bölüm: görsel ya da (`media`) video veya sanat. Videoyla birlikte görsel videonun kapağıdır, sanatla
  // birlikte çizilmez
  const backdrop = root && look && (look.image || look.media) ? look : undefined;
  // Animasyonu olan iç blok da sarılır: hareket bizim sarmalayıcıda oynar. Bloğun kendi kökü çoğu zaman sitenin
  // kendi giriş animasyonunu (Reveal) taşır; ikisi aynı ögede birbirinin başlangıç değerini bozardı
  const moving = !root && Boolean(block.motion?.length);
  const framed = cell !== undefined || styled || backdrop !== undefined || moving;

  const Component = def.component;
  const element = <Component props={renderProps(def, block.props)} data={data} attrs={framed ? NONE : attrs} slots={slots} edit={edit} cell={cell !== undefined} mark={edit ? markerOf(def.main) : unmarked} />;
  if (!framed) return element;

  if (backdrop) {
    const { image } = backdrop;
    const position = `${backdrop.focalX ?? 50}% ${backdrop.focalY ?? 50}%`;
    // Süzgeçsiz görselin stili yalnız odak noktasıdır: süzgeç kullanmayan sayfanın HTML'i değişmez
    const filter = filterStyle(backdrop);
    return (
      <div {...attrs} className={backdrop.inset ? "pfx-bg pfx-inset" : "pfx-bg"}>
        <div className="pfx-media" aria-hidden="true">
          {image && backdrop.media === undefined ? (
            <Image src={image.src} alt="" fill sizes="100vw" className="pfx-img" style={filter ? { objectPosition: position, ...filter } : { objectPosition: position }} unoptimized={!isOptimizable(image.src)} />
          ) : (
            <Backdrop look={backdrop} />
          )}
          {backdrop.overlay ? <div className="pfx-shade" style={{ opacity: backdrop.overlay / 100 }} /> : null}
        </div>
        {element}
      </div>
    );
  }

  if (cell === undefined) {
    return (
      <div {...attrs} className="pfx" style={style as CSSProperties}>
        {element}
      </div>
    );
  }

  // Hücre: masaüstü kutusu bloğun kendisinde, telefon kutusu ızgaranın bütününden (elle verilmiş ya da türetilmiş)
  const place: Record<string, string | number> = {};
  const d = block.box?.d;
  if (d) Object.assign(place, { "--x": d.x, "--y": d.y, "--w": d.w, "--h": d.h });
  const [mx, my, mw, mh] = cell.split("/");
  Object.assign(place, { "--mx": mx, "--my": my, "--mw": mw, "--mh": mh });
  return (
    <div {...attrs} className={styled ? "pfg-cell pfx" : "pfg-cell"} style={{ ...place, ...style } as CSSProperties} data-fill={def.sizing?.fill ? "" : undefined} data-pin={look?.pin ? "" : undefined}>
      {element}
    </div>
  );
});

/** Bir blok listesi: sayfanın kökü */
export function Blocks({ blocks, data, edit = false }: { blocks: readonly Block[]; data: SiteData; edit?: boolean }): ReactNode {
  return blocks.map((block) => <BlockView key={block.id} block={block} data={data} edit={edit} root />);
}

/** Belgede animasyonu olan blok var mı: yoksa sayfaya animasyon betiği hiç yüklenmez (./Motion.tsx) */
export const hasMotion = (blocks: readonly Block[]): boolean =>
  blocks.some((block) => !block.look?.hidden && (Boolean(block.motion?.length) || Object.values(block.slots ?? {}).some((children) => hasMotion(children))));
