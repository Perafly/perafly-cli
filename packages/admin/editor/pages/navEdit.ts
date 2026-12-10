/*
 * Sayfalar ekranında menünün (../../core/nav.ts) düzenlenmesi: satırın yeri ve anahtarı, taşıma, ekleme, değiştirme,
 * klavyeyle bir adım taşıma ve sürüklerken imlecin gösterdiği yer. React ve DOM yoktur: ekran ölçtüğü satırları verir
 * (./useNavDrag.ts).
 *
 * Yerler menünün o anki hâline göredir (taşınan satır henüz yerindeyken): `{ folder: null, index: 2 }` ana menüde
 * üçüncü satırın önü, `{ folder: 1, index: 0 }` ikinci satırdaki açılır menünün başı. Taşıma önce satırı çıkarır, sonra
 * yerleştirir; aynı listede aşağı taşırken sıra bir kayar. Kurulan menü `normalizeNav`'ın değiştirmeyeceği biçimdedir:
 * bir sayfa menüde bir kez durur, sınırlar aşılmaz, açılır menünün içine açılır menü girmez, nesnelerin alan sırası
 * normalizeNav'ınkiyle aynıdır (menüler `sameNav` ile metin olarak karşılaştırılır).
 */
import { NAV_LIMITS, navPaths, type NavEntry, type NavItem, type SiteNav } from "../../core/nav";

/** Menüde bir yer: ana menüde (`folder: null`) ya da ana menünün `folder` sırasındaki açılır menünün içinde */
export interface NavSpot {
  folder: number | null;
  index: number;
}

/** Taşınan: menüdeki bir satır (anahtarıyla: menü bu arada değiştiyse yeniden bulunur) ya da menüde olmayan bir sayfa */
export type NavSource = { from: "menu"; at: NavSpot; key: string } | { from: "out"; path: string };

/** Bırakılacak yer: menüde bir aralık (`into`: açılır menünün kendisinin üstünde, sonuna eklenir) ya da menünün dışı */
export type NavTarget = { to: "menu"; slot: NavSpot; into?: boolean } | { to: "out" };

/** Taşımanın sonucu: yeni menü ve satırın yeni yeri (menüden çıktıysa `null`) */
export interface NavMoved {
  nav: SiteNav;
  at: NavSpot | null;
}

const spliced = <T>(list: readonly T[], index: number, remove: number, ...add: T[]): T[] => {
  const next = [...list];
  next.splice(index, remove, ...add);
  return next;
};

/** Bir yerin listesi: ana menü ya da bir açılır menünün satırları */
const listOf = (nav: SiteNav, folder: number | null): readonly NavItem[] | null => {
  if (folder === null) return nav.main;
  const item = nav.main[folder];
  return item?.kind === "folder" ? item.items : null;
};

export const itemAt = (nav: SiteNav, at: NavSpot): NavItem | null => listOf(nav, at.folder)?.[at.index] ?? null;

/**
 * Satırların anahtarları (React anahtarı, pencerelerin satırı yeniden bulması): sayfa adresiyle, bağlantı ve açılır
 * menü içeriğiyle. İçeriği aynı satırlar sıralarıyla ayrılır; yer değiştirseler de içerikleri aynıdır.
 */
export const navKeys = (nav: SiteNav): { main: string[]; items: string[][] } => {
  const seen = new Map<string, number>();
  const keyOf = (item: NavItem): string => {
    const base = item.kind === "page" ? `page ${item.path}` : item.kind === "link" ? `link ${item.label} ${item.href}${item.blank ? " blank" : ""}` : `folder ${item.label}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count ? `${base} #${count}` : base;
  };
  const main: string[] = [];
  const items: string[][] = [];
  for (const item of nav.main) {
    main.push(keyOf(item));
    items.push(item.kind === "folder" ? item.items.map(keyOf) : []);
  }
  return { main, items };
};

/** Anahtarın gösterdiği satırın yeri; yoksa `null` */
export const spotOf = (nav: SiteNav, key: string): NavSpot | null => {
  const keys = navKeys(nav);
  const top = keys.main.indexOf(key);
  if (top !== -1) return { folder: null, index: top };
  for (let folder = 0; folder < keys.items.length; folder++) {
    const index = keys.items[folder].indexOf(key);
    if (index !== -1) return { folder, index };
  }
  return null;
};

export const keyAt = (nav: SiteNav, at: NavSpot): string | null => {
  const keys = navKeys(nav);
  return (at.folder === null ? keys.main[at.index] : keys.items[at.folder]?.[at.index]) ?? null;
};

/** Ana menü dolu: yeni satır ancak bir açılır menüye girer */
export const isFull = (nav: SiteNav): boolean => nav.main.length >= NAV_LIMITS.items;

export const removeAt = (nav: SiteNav, at: NavSpot): SiteNav => {
  if (at.folder === null) return { ...nav, main: spliced(nav.main, at.index, 1) };
  return { ...nav, main: nav.main.map((item, index) => (index === at.folder && item.kind === "folder" ? { ...item, items: spliced(item.items, at.index, 1) } : item)) };
};

/** Satırı bir yere koyar; açılır menü yalnız ana menüye girer */
const insertAt = (nav: SiteNav, slot: NavSpot, item: NavItem): SiteNav | null => {
  if (slot.folder === null) return { ...nav, main: spliced(nav.main, slot.index, 0, item) };
  const folder = nav.main[slot.folder];
  if (item.kind === "folder" || folder?.kind !== "folder") return null;
  return { ...nav, main: spliced(nav.main, slot.folder, 1, { ...folder, items: spliced<NavEntry>(folder.items, slot.index, 0, item) }) };
};

/** Bir satırı aynı yerde başkasıyla değiştirir (bağlantının ya da açılır menünün yeni hâli); türü korunur */
export const replaceAt = (nav: SiteNav, at: NavSpot, item: NavItem): SiteNav | null => {
  const current = itemAt(nav, at);
  if (!current || current.kind !== item.kind) return null;
  if (at.folder === null) return { ...nav, main: spliced(nav.main, at.index, 1, item) };
  if (item.kind === "folder") return null;
  const folder = nav.main[at.folder];
  if (folder?.kind !== "folder") return null;
  return { ...nav, main: spliced(nav.main, at.folder, 1, { ...folder, items: spliced<NavEntry>(folder.items, at.index, 1, item) }) };
};

/** Ana menünün sonuna bir satır; dolu menüde ya da sayfa zaten menüdeyse `null` */
export const appendItem = (nav: SiteNav, item: NavItem): SiteNav | null => {
  if (isFull(nav)) return null;
  if (item.kind === "page" && navPaths(nav).has(item.path)) return null;
  return { ...nav, main: [...nav.main, item] };
};

const sourceItem = (nav: SiteNav, source: NavSource): NavItem | null => (source.from === "menu" ? itemAt(nav, source.at) : { kind: "page", path: source.path });

/** Taşıma yapılabilir ve bir şey değiştirir mi */
const allowed = (nav: SiteNav, source: NavSource, target: NavTarget): boolean => {
  const item = sourceItem(nav, source);
  if (!item) return false;
  if (target.to === "out") return source.from === "menu" && item.kind === "page";
  const { slot } = target;
  const list = listOf(nav, slot.folder);
  if (!list || slot.index < 0 || slot.index > list.length) return false;
  if (slot.folder !== null && item.kind === "folder") return false;
  if (source.from === "out" && navPaths(nav).has(source.path)) return false;
  // Aynı listede yerinde bırakmak (önüne ya da arkasına) değişiklik değildir
  if (source.from === "menu" && source.at.folder === slot.folder) return slot.index !== source.at.index && slot.index !== source.at.index + 1;
  return list.length < (slot.folder === null ? NAV_LIMITS.items : NAV_LIMITS.folder);
};

/** Satırı taşır. Geçersiz ya da hiçbir şey değiştirmeyen taşımada `null` */
export const moveNav = (nav: SiteNav, source: NavSource, target: NavTarget): NavMoved | null => {
  if (!allowed(nav, source, target)) return null;
  const item = sourceItem(nav, source);
  if (!item) return null;
  if (source.from === "menu" && target.to === "out") return { nav: removeAt(nav, source.at), at: null };
  if (target.to === "out") return null;
  let slot = target.slot;
  if (source.from === "menu") {
    const from = source.at;
    // Çıkarılan satır kendi listesinde arkasındakileri bir öne kaydırır; ana menüden çıkan, arkasındaki açılır menüleri
    if (from.folder === slot.folder && slot.index > from.index) slot = { folder: slot.folder, index: slot.index - 1 };
    else if (from.folder === null && slot.folder !== null && slot.folder > from.index) slot = { folder: slot.folder - 1, index: slot.index };
  }
  const next = insertAt(source.from === "menu" ? removeAt(nav, source.at) : nav, slot, item);
  return next ? { nav: next, at: slot } : null;
};

/** Anahtarıyla taşınan satırın bugünkü yeri: menü sürüklerken (ya da bir kayıt dönerken) değişmiş olabilir */
export const relocate = (nav: SiteNav, source: NavSource): NavSource | null => {
  if (source.from === "out") return navPaths(nav).has(source.path) ? null : source;
  const at = spotOf(nav, source.key);
  return at ? { ...source, at } : null;
};

/**
 * Klavyeyle bir adım (Alt+↑/↓): satırın gidebileceği bütün yerler görünüş sırasıyla dizilir (ana menüde her satırın
 * önü, açılır menülerin içi, en sonda menünün dışı) ve şimdiki yerden o yönde ilk geçerli yere gidilir. `leave`: satır
 * menünün dışına çıkabilir (sitede olan bir sayfa).
 */
export const stepTarget = (nav: SiteNav, source: NavSource, direction: 1 | -1, leave: boolean): NavTarget | null => {
  const item = sourceItem(nav, source);
  if (!item) return null;
  const all: NavTarget[] = [];
  for (let index = 0; index <= nav.main.length; index++) {
    all.push({ to: "menu", slot: { folder: null, index } });
    const entry = nav.main[index];
    if (entry?.kind === "folder" && item.kind !== "folder") {
      for (let child = 0; child <= entry.items.length; child++) all.push({ to: "menu", slot: { folder: index, index: child } });
    }
  }
  if (leave || source.from === "out") all.push({ to: "out" });
  const here =
    source.from === "out" ? all.length - 1 : all.findIndex((target) => target.to === "menu" && target.slot.folder === source.at.folder && target.slot.index === source.at.index);
  if (here === -1) return null;
  for (let index = here + direction; index >= 0 && index < all.length; index += direction) {
    if (allowed(nav, source, all[index])) return all[index];
  }
  return null;
};

/**
 * "Ana menü"de ölçülmüş bir satır, ekrandaki sırasıyla. `item`: ana menüde bir satır (`index` ana menüdeki sırası;
 * açılır menüyse `open` içi görünüyor mu), `child`: açılır menüde bir satır (`folder` açılır menünün, `index` kendi
 * sırası), `empty`: içi boş açılır menünün bırakma kutusu. `top`/`bottom` ekran pikselidir.
 */
export interface NavRowBox {
  kind: "item" | "child" | "empty";
  folder: number | null;
  index: number;
  open: boolean;
  top: number;
  bottom: number;
}

const toSlot = (folder: number | null, index: number): NavTarget => ({ to: "menu", slot: { folder, index } });

/**
 * Sürüklerken imlecin (`y`) gösterdiği yer. Satırın üst yarısı önü, alt yarısı arkasıdır. Açılır menünün satırında
 * ortadaki bölge içine bırakmaktır (sonuna eklenir); açık açılır menünün alt kenarı ilk satırının önüdür. Açılır menü
 * sürüklenirken açılır menülerin içi ana menüdeki en yakın kenarına çevrilir. Geçersiz ya da değişiklik yapmayan yerde
 * `null`.
 */
export const targetAt = (nav: SiteNav, rows: readonly NavRowBox[], y: number, source: NavSource): NavTarget | null => {
  const item = sourceItem(nav, source);
  if (!item) return null;
  const nests = item.kind !== "folder";
  const pick = (): NavTarget => {
    if (rows.length === 0 || y < rows[0].top) return toSlot(null, 0);
    const last = rows[rows.length - 1];
    if (y >= last.bottom) return toSlot(null, nav.main.length);
    const row = rows.find((box) => y < box.bottom) ?? last;
    const part = (y - row.top) / Math.max(1, row.bottom - row.top);
    const folder = row.folder ?? 0;
    if (row.kind === "item") {
      const entry = nav.main[row.index];
      if (entry?.kind !== "folder" || !nests) return toSlot(null, part < 0.5 ? row.index : row.index + 1);
      if (part < 0.3) return toSlot(null, row.index);
      if (part <= 0.7 || (row.open && entry.items.length === 0)) return { to: "menu", slot: { folder: row.index, index: entry.items.length }, into: true };
      return row.open ? toSlot(row.index, 0) : toSlot(null, row.index + 1);
    }
    if (!nests) {
      // Açılır menünün bloğunun (başlığı ve satırları) üst yarısı önü, alt yarısı arkası
      const block = rows.filter((box) => (box.kind === "item" ? box.index === folder : box.folder === folder));
      const middle = (block[0].top + block[block.length - 1].bottom) / 2;
      return toSlot(null, y < middle ? folder : folder + 1);
    }
    if (row.kind === "empty") return { to: "menu", slot: { folder, index: 0 }, into: true };
    return toSlot(folder, part < 0.5 ? row.index : row.index + 1);
  };
  const target = pick();
  return allowed(nav, source, target) ? target : null;
};

/**
 * Bırakma çizgisinin yeri: yerin bitiştiği satır sınırı (ekran pikseli) ve girintisi (0 ana menü, 1 açılır menünün
 * içi). İçine bırakılan açılır menüde ve satırları görünmeyen yerde `null`: orada satır vurgulanır.
 */
export const lineAt = (nav: SiteNav, rows: readonly NavRowBox[], target: NavTarget): { y: number; depth: 0 | 1 } | null => {
  if (target.to !== "menu" || target.into || rows.length === 0) return null;
  const { folder, index } = target.slot;
  if (folder === null) {
    const before = rows.find((box) => box.kind === "item" && box.index === index);
    return { y: before ? before.top : rows[rows.length - 1].bottom, depth: 0 };
  }
  const children = rows.filter((box) => box.kind === "child" && box.folder === folder);
  const before = children.find((box) => box.index === index);
  if (before) return { y: before.top, depth: 1 };
  const last = children[children.length - 1];
  return last && index === listOf(nav, folder)?.length ? { y: last.bottom, depth: 1 } : null;
};
