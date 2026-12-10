/*
 * Düzenleyicinin iki belgesi arasındaki köprü.
 *
 * Düzenleyici iki belgeden oluşur: kabuk (üst çubuk, yüzen paneller, pencereler; /admin/pages/edit) ve onun içindeki
 * çerçevede açılan tuval (/admin/canvas). İkisi aynı kökendedir; kabuk bu nesneyi kendi `window`'una koyar, tuval
 * `window.parent` üzerinden alır. Böylece ikisi aynı depoya bağlanır: belge kopyalanmaz, mesajlaşma yoktur.
 *
 * Kim neyi çizer:
 *   - tuval: sayfanın kendisi ve sayfanın üstünde duran her şey (bölüm ve blok çerçeveleri, tutamaçlar, blok araç
 *     çubuğu, "Bölüm ekle" düğmeleri, metin araç çubuğu);
 *   - kabuk: üst çubuk, yüzen paneller (blok, bölüm, katmanlar, blok ekle, yerleşimler), pencereler (bölüm ekle) ve
 *     Site Stilleri. Hangi panelin açık olduğu depodadır (`ui.panel`): tuvaldeki düğme eylem gönderir, kabuk çizer.
 *
 * İki belgenin ayrı JavaScript dünyaları vardır: köprüden yalnız düz veri ve fonksiyon geçer.
 */
import type { Rect } from "../core/box";
import type { MotionTrigger } from "../core/motion";
import type { Action, EditorState, Store } from "../core/state";
import type { Place } from "../core/tree";
import type { Block } from "../core/types";
import type { PageLink } from "../pages/types";

export type EditorStore = Store<EditorState, Action>;

/** Sürüklenen şey: "Blok ekle" menüsünden gelen yeni bir blok ya da sayfadaki bir blok */
export interface Dragged {
  block: Block;
  /** Taşınan bloğun kimliği; yeni blokta `null` */
  moving: string | null;
  /** İmlecin yanında gösterilen ad */
  label: string;
}

/**
 * Bırakma yeri. `wrap`: blok oraya doğrudan konamıyor (öge, sayfanın köküne), yeni bir bölümün içinde konacak.
 * `at`: yer serbest bir ızgaraysa bloğun konacağı hücre (ızgaranın o anki cihaz görünümünde; ../drop.ts işler).
 */
export interface Drop {
  place: Place;
  wrap: boolean;
  at?: Rect;
}

export interface Point {
  x: number;
  y: number;
}

/** Tuvalin görünüm alanında bir dikdörtgen, tuvalin kendi pikselleriyle */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Tuvalin kabuğa sunduğu işlemler */
export interface CanvasApi {
  /** Menüden sürükleme başladı */
  dragStart(dragged: Dragged): void;
  /** İmlecin tuvalin görünüm alanındaki yeri (tuvalin kendi pikselleriyle); tuvalin dışındaysa `null` */
  dragMove(point: Point | null): void;
  /** Sürüklemeyi bitirir ve bırakma yerini döner; bırakılacak yer yoksa `null` */
  dragEnd(): Drop | null;
  /** Bloğu görünür yere kaydırır */
  reveal(id: string): void;
  /** Bloğun şu anki dikdörtgeni; blok çizilmemişse (gizli, belgede yok) `null`. Kabuk yüzen panelleri buna göre koyar */
  rectOf(id: string): Box | null;
  /** Bloğun bir animasyonunu bir kez oynatır: paneldeki "Önizle" */
  preview(id: string, trigger: MotionTrigger): void;
}

/**
 * Tuvalde istenen, kabuğun karşıladığı işler: `save` kaydet kısayolu; `header` ve `footer` sitenin üst ve alt
 * bilgisinin düzenlenmesi (sayfaya ait değildir: kabuk site ayarlarına götürür).
 */
/** Kabuğa giden komutlar: kaydet, üst bilginin paneli, alt bilgiyi düzenle, sayfaya dön (alt bilgi düzenlenirken) */
export type Command = "save" | "header" | "footer" | "page";

export interface Bridge {
  store: EditorStore;
  /** Adres önerileri (sitenin sayfaları): tuvaldeki bağlantı kutusu da bunları önerir */
  links: readonly PageLink[];
  canvas: CanvasApi | null;
  /** Tuval açıldığında kendini tanıtır, kapanırken `null` verir */
  connect(canvas: CanvasApi | null): void;
  command(name: Command): void;
}

/** Köprünün kabuktaki yüzü: tuvalin bağlanıp ayrıldığını ve gönderdiği komutları dinler */
export interface ShellBridge extends Bridge {
  /** Tuval bağlandığında ve ayrıldığında haber verir */
  watch(listener: () => void): () => void;
  /** Tuvalden gelen komutları dinler */
  listen(handler: (name: Command) => void): () => void;
}

export const createBridge = (store: EditorStore, links: readonly PageLink[] = []): ShellBridge => {
  const watchers = new Set<() => void>();
  const handlers = new Set<(name: Command) => void>();
  const bridge: ShellBridge = {
    store,
    links,
    canvas: null,
    connect(canvas) {
      bridge.canvas = canvas;
      for (const watcher of [...watchers]) watcher();
    },
    command(name) {
      for (const handler of [...handlers]) handler(name);
    },
    watch(listener) {
      watchers.add(listener);
      return () => void watchers.delete(listener);
    },
    listen(handler) {
      handlers.add(handler);
      return () => void handlers.delete(handler);
    },
  };
  return bridge;
};

declare global {
  interface Window {
    __pfBuilder?: Bridge;
  }
}

/** Tuvalin belgesinden kabuğun köprüsü; tuval düzenleyicinin dışında açıldıysa `null` */
export const findBridge = (): Bridge | null => {
  try {
    return window.parent !== window ? (window.parent.__pfBuilder ?? null) : null;
  } catch {
    // Başka kökenden bir sayfanın çerçevesinde: ebeveyne erişilemez
    return null;
  }
};
