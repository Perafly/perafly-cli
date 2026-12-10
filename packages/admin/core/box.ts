/*
 * Serbest ızgara: bir bölümün içindeki blokların yeri.
 *
 * "Serbest bölüm"ün yuvası bir ızgaradır (`SlotDef.grid`): masaüstünde 24, telefonda 8 sütun; satırlar yukarıdan
 * aşağı sayılır ve içerik uzadıkça kendiliğinden büyür. Bir bloğun yeri bir kutudur (`Rect`): başladığı sütun ve
 * satır (1'den) ile kapladığı sütun ve satır sayısı. Kutular üst üste binebilir; öndeki, yuvada sonra gelendir.
 *
 * Telefondaki yer (`BlockBox.m`) verilmediyse masaüstündekinden türetilir: bloklar okuma sırasıyla (yukarıdan aşağı,
 * soldan sağa) tam genişlikte alt alta dizilir. Kişi telefonda bir bloğu taşıdığında o ızgaranın bütün blokları
 * türetilmiş yerleriyle sabitlenir (`mobileRects`), sonrası elle düzenlenir.
 *
 * Saf fonksiyonlar: piksel bilmezler. Pikselden hücreye çevirmek tuvalin işidir (../editor/canvas).
 */

export const GRID = {
  /** Masaüstündeki sütun sayısı */
  cols: 24,
  /** Telefondaki sütun sayısı */
  mobileCols: 8,
  /** Bir kutunun bitebileceği son satır */
  rows: 400,
  /** Bir kutunun kaplayabileceği en çok satır */
  span: 120,
} as const;

/** Izgarada bir kutu: `x`, `y` başladığı sütun ve satır (1'den); `w`, `h` kapladığı sütun ve satır sayısı */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Bloğun ızgaradaki yeri: `d` masaüstü, `m` telefon (yoksa türetilir) */
export interface BlockBox {
  d: Rect;
  m?: Rect;
}

/** Hangi görünümün kutusu: `d` masaüstü, `m` telefon */
export type GridMode = "d" | "m";

export const colsOf = (mode: GridMode): number => (mode === "d" ? GRID.cols : GRID.mobileCols);

const int = (value: unknown, fallback: number): number => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Kutuyu ızgaranın içine sığdırır: önce boyut sınırlanır, sonra yer. Genişlik korunur, kutu kenardan içeri itilir */
export const clampRect = (rect: Rect, cols: number): Rect => {
  const w = Math.max(1, Math.min(cols, int(rect.w, 1)));
  const h = Math.max(1, Math.min(GRID.span, int(rect.h, 1)));
  return { x: Math.max(1, Math.min(cols - w + 1, int(rect.x, 1))), y: Math.max(1, Math.min(GRID.rows - h + 1, int(rect.y, 1))), w, h };
};

const rectValue = (raw: unknown, cols: number): Rect | null => {
  if (!isObject(raw)) return null;
  const { x, y, w, h } = raw;
  if (![x, y, w, h].every((value) => typeof value === "number" && Number.isFinite(value))) return null;
  return clampRect({ x: x as number, y: y as number, w: w as number, h: h as number }, cols);
};

/** Güvenilmeyen girdiden kutu; masaüstü yeri okunamıyorsa `null` */
export const normalizeBox = (raw: unknown): BlockBox | null => {
  if (!isObject(raw)) return null;
  const d = rectValue(raw.d, GRID.cols);
  if (!d) return null;
  const m = rectValue(raw.m, GRID.mobileCols);
  return m ? { d, m } : { d };
};

export const sameRect = (a: Rect, b: Rect): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

export const overlaps = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Kutuların kapladığı son satır; hiç kutu yoksa 0 */
export const lastRow = (rects: readonly Rect[]): number => rects.reduce((last, rect) => Math.max(last, rect.y + rect.h - 1), 0);

/**
 * `w` × `h` boyutunda bir kutunun, ötekilerin üstüne binmeden sığdığı ilk yer: satır satır, soldan sağa aranır.
 * Hiçbir boşluk yoksa en alttaki kutunun altına, sola yaslı konur.
 */
export const firstFit = (taken: readonly Rect[], w: number, h: number, cols: number): Rect => {
  const size = clampRect({ x: 1, y: 1, w, h }, cols);
  const end = lastRow(taken) + 1;
  for (let y = 1; y <= end; y++) {
    for (let x = 1; x <= cols - size.w + 1; x++) {
      const candidate = { ...size, x, y };
      if (!taken.some((rect) => overlaps(rect, candidate))) return candidate;
    }
  }
  return clampRect({ ...size, y: end }, cols);
};

/** Kutuyu `dx` sütun, `dy` satır kaydırır; ızgaranın dışına çıkmaz */
export const moveRect = (rect: Rect, dx: number, dy: number, cols: number): Rect => clampRect({ ...rect, x: rect.x + dx, y: rect.y + dy }, cols);

/** Boyutlandırma tutamacı: kenar (`n`, `e`, `s`, `w`) ya da köşe (`ne`, `nw`, `se`, `sw`) */
export type Handle = "n" | "e" | "s" | "w" | "ne" | "nw" | "se" | "sw";

export const HANDLES: readonly Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/**
 * Kutuyu bir tutamacından `dx` sütun, `dy` satır çeker. Karşı kenar yerinde kalır; kutu bir hücreden küçülmez ve
 * ızgaranın dışına taşmaz.
 */
export const resizeRect = (rect: Rect, handle: Handle, dx: number, dy: number, cols: number): Rect => {
  let left = rect.x;
  let right = rect.x + rect.w;
  let top = rect.y;
  let bottom = rect.y + rect.h;
  if (handle.includes("w")) left = Math.max(1, Math.min(right - 1, left + int(dx, 0)));
  if (handle.includes("e")) right = Math.max(left + 1, Math.min(cols + 1, right + int(dx, 0)));
  if (handle.includes("n")) top = Math.max(1, Math.min(bottom - 1, top + int(dy, 0)));
  if (handle.includes("s")) bottom = Math.max(top + 1, Math.min(GRID.rows + 1, Math.min(top + GRID.span, bottom + int(dy, 0))));
  return { x: left, y: top, w: right - left, h: bottom - top };
};

/** Kutunun `mode` görünümündeki yeri; telefonda elle verilmiş yer yoksa `null` (türetilmiş yer için `mobileRects`) */
export const rectOf = (box: BlockBox, mode: GridMode): Rect | null => (mode === "d" ? box.d : (box.m ?? null));

/** Kutunun `mode` görünümündeki yerini değiştirir */
export const withRect = (box: BlockBox, mode: GridMode, rect: Rect): BlockBox => (mode === "d" ? { ...box, d: rect } : { ...box, m: rect });

/** Çoğaltılan bloğun yeri: aslının hemen altı (her iki görünümde) */
export const below = (box: BlockBox): BlockBox => {
  const d = clampRect({ ...box.d, y: box.d.y + box.d.h }, GRID.cols);
  return box.m ? { d, m: clampRect({ ...box.m, y: box.m.y + box.m.h }, GRID.mobileCols) } : { d };
};

/** Bir ızgaradaki blok: kutusu ve kutusunu doldurup doldurmadığı (görsel, şekil) ya da boyu içeriğinden mi geldiği (metin) */
export interface GridItem {
  box?: BlockBox;
  /** Blok kutusunu doldurur: telefonda en-boy oranı korunur. Değilse boyu içeriği kadardır: tek satırla başlar */
  fill: boolean;
  /** Blok gizli: türetilen dizilişte yer tutmaz (ardından gelen blok onun yerine oturur) */
  hidden?: boolean;
}

/**
 * Izgaradaki blokların telefondaki yerleri, `items` ile aynı sırada.
 *
 * Elle verilmiş yer (`box.m`) olduğu gibi kalır. Verilmemişse blok türetilir: masaüstündeki okuma sırasıyla (satır,
 * sonra sütun) tam genişlikte alt alta. Kutusunu dolduran blok en-boy oranını korur (masaüstünde 12 × 6 olan görsel
 * telefonda 8 × 4 olur); içeriği kadar yer tutan blok tek satırla başlar ve içeriğiyle uzar. Masaüstü kutusu da
 * olmayan blok (yeni eklenmiş, daha yerleşmemiş) en alta düşer.
 */
export const mobileRects = (items: readonly GridItem[]): Rect[] => {
  const cols = GRID.mobileCols;
  const out: Rect[] = new Array<Rect>(items.length);
  const order = items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => !item.box?.m)
    .sort((a, b) => {
      const first = a.item.box?.d;
      const second = b.item.box?.d;
      if (!first || !second) return first ? -1 : second ? 1 : a.index - b.index;
      return first.y - second.y || first.x - second.x || a.index - b.index;
    });
  let y = 1;
  for (const { item, index } of order) {
    const d = item.box?.d;
    const h = d && item.fill ? Math.max(1, Math.min(GRID.span, Math.round((d.h * cols) / d.w))) : 1;
    out[index] = clampRect({ x: 1, y, w: cols, h }, cols);
    if (!item.hidden) y = out[index].y + out[index].h;
  }
  items.forEach((item, index) => {
    if (item.box?.m) out[index] = clampRect(item.box.m, cols);
  });
  return out;
};

/**
 * Bir pikselin hangi ize (sütun ya da satır) düştüğü, 1'den. `tracks` izlerin piksel boyları (tarayıcının hesapladığı
 * `grid-template-columns` / `grid-template-rows`), `gap` aralarındaki boşluk, `offset` ızgaranın başından uzaklık.
 * Boşluğa düşen nokta bir sonraki ize sayılır; ızgaranın dışındaki nokta ilk ya da son ize. `beyond` verilirse son
 * izin ötesindeki nokta, o boydaki hayali izlerle saymaya devam eder (ızgaranın altına sürüklemek satır ekler).
 */
export const trackAt = (tracks: readonly number[], gap: number, offset: number, beyond?: number): number => {
  if (!tracks.length) return 1;
  let edge = 0;
  for (let index = 0; index < tracks.length; index++) {
    edge += tracks[index];
    if (offset < edge + gap / 2) return index + 1;
    edge += gap;
  }
  if (beyond === undefined || beyond <= 0) return tracks.length;
  return tracks.length + 1 + Math.max(0, Math.floor((offset - edge) / (beyond + gap)));
};
