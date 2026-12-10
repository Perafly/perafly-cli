/*
 * Sitenin menüsü: üst bilgideki bağlantılar (ana menü) ve sayfaların menüdeki adları.
 *
 * Menü `settings` kaydının `nav` alanında durur (content/schema.json) ve Sayfalar ekranında düzenlenir (/admin/pages):
 * sayfa "Ana menü" ile "Menüde olmayanlar" arasında sürüklenir, sırası değişir; menüye sitenin dışına giden bağlantı ve
 * altında sayfa ile bağlantı toplayan açılır menü eklenir. Hiç kaydedilmemiş menüde site koddaki menüyü çizer
 * (lib/site.ts `NAV`, blog açıksa sonunda "Blog"); Sayfalar ekranı da onu `navFrom` ile gösterir. Kaydedilmiş menü
 * neyse sitede o çizilir: "Blog" orada sıradan bir bağlantı satırıdır, kendiliğinden eklenmez.
 *
 * Sayfa menüde adresiyle anılır. Menüdeki adı sayfanın "Menü adı"dır (`titles`); verilmemişse sayfanın kendi adı.
 * Adresi değişen ya da silinen sayfa menüde de değişir ya da kalkar (../actions/pageActions.ts). Sitede olmayan
 * sayfanın menü satırı çizilmez (`resolveNav`).
 *
 * Bu dosyada React ve Next.js yoktur: menü sunucuda doğrulanır, tarayıcıda düzenlenir, testte sınanır.
 */
import { normalizePath } from "./page";
import { safeHref } from "./url";

export const NAV_LIMITS = {
  /** Ana menüdeki satır sayısı (açılır menü bir satırdır) */
  items: 12,
  /** Bir açılır menünün içindeki satır sayısı */
  folder: 12,
  /** Bir adın en çok karakteri */
  label: 40,
} as const;

/** Sitenin bir sayfası: adı sayfanın menü adıdır */
export interface NavPage {
  kind: "page";
  path: string;
}

/** Bir adrese giden bağlantı: sitenin dışına (`https://…`), bir parçaya (`#form`), telefona (`tel:`) */
export interface NavLink {
  kind: "link";
  label: string;
  href: string;
  /** Yeni sekmede açılır */
  blank?: true;
}

/** Açılır menü: altında sayfalar ve bağlantılar (iç içe açılır menü yoktur) */
export interface NavFolder {
  kind: "folder";
  label: string;
  items: NavEntry[];
}

export type NavEntry = NavPage | NavLink;
export type NavItem = NavEntry | NavFolder;

export interface SiteNav {
  v: 1;
  /** Ana menü, sırasıyla */
  main: NavItem[];
  /** Sayfanın menü adı: adres → ad. Verilmeyen sayfa menüde kendi adıyla durur */
  titles: Record<string, string>;
}

/** Sitenin çizdiği hâli: her satırın adı ve adresi. Açılır menünün adresi boştur, satırları `items`'tadır */
export interface NavView {
  label: string;
  href: string;
  blank?: boolean;
  items?: NavView[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Ad: tek satır, baştaki ve sondaki boşluk atılmış, sınırına kısaltılmış */
export const navLabel = (value: unknown): string =>
  typeof value === "string"
    ? value
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, NAV_LIMITS.label)
        .trim()
    : "";

/**
 * Koddaki menüden (lib/site.ts `NAV`) menü: hiç kaydedilmemiş menünün hâli. `extra` sayfa olmayan satırlardır (blog
 * açıksa "Blog" bağlantısı): koddaki menü onları da sonda çizer. `nameOf` sayfanın kendi adıdır: koddaki etiket onunla
 * aynıysa menü adı olarak saklanmaz (sayfanın adı koddan değişirse menü de onu izler), farklıysa saklanır (menü
 * kaydedilince sitede aynı ad görünsün).
 */
export const navFrom = (
  links: readonly { href: string; label: string }[],
  extra: readonly NavLink[] = [],
  nameOf: (path: string) => string | undefined = () => undefined,
): SiteNav => ({
  v: 1,
  main: [...links.map((link): NavPage => ({ kind: "page", path: link.href })), ...extra],
  titles: Object.fromEntries(links.filter((link) => link.label !== nameOf(link.href)).map((link) => [link.href, link.label])),
});

/** Menünün tek bir satırı (sayfa ya da bağlantı); geçersizse `null` */
const readEntry = (raw: unknown, seen: Set<string>): NavEntry | null => {
  if (!isObject(raw)) return null;
  if (raw.kind === "page") {
    const path = normalizePath(raw.path);
    if (path === null || seen.has(path)) return null;
    seen.add(path);
    return { kind: "page", path };
  }
  if (raw.kind === "link") {
    const label = navLabel(raw.label);
    const href = safeHref(raw.href);
    if (!label || !href) return null;
    return raw.blank === true ? { kind: "link", label, href, blank: true } : { kind: "link", label, href };
  }
  return null;
};

/**
 * Güvenilmeyen girdiden (kayıt, tarayıcı) menü. Geçersiz satır atılır; bir sayfa menüde bir kez durur (ilki kalır);
 * sınırı aşan satırlar atılır. Girdi menü değilse `null`: çağıran koddaki menüyü kullanır.
 */
export const normalizeNav = (raw: unknown): SiteNav | null => {
  if (!isObject(raw) || !Array.isArray(raw.main)) return null;
  const seen = new Set<string>();
  const main: NavItem[] = [];
  for (const entry of raw.main) {
    if (main.length >= NAV_LIMITS.items) break;
    if (isObject(entry) && entry.kind === "folder") {
      const label = navLabel(entry.label);
      if (!label) continue;
      const items: NavEntry[] = [];
      for (const child of Array.isArray(entry.items) ? entry.items : []) {
        if (items.length >= NAV_LIMITS.folder) break;
        const item = readEntry(child, seen);
        if (item) items.push(item);
      }
      main.push({ kind: "folder", label, items });
      continue;
    }
    const item = readEntry(entry, seen);
    if (item) main.push(item);
  }
  const titles: Record<string, string> = {};
  if (isObject(raw.titles)) {
    for (const [key, value] of Object.entries(raw.titles)) {
      const path = normalizePath(key);
      const label = navLabel(value);
      if (path !== null && label) titles[path] = label;
    }
  }
  return { v: 1, main, titles };
};

export const sameNav = (a: SiteNav, b: SiteNav): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Menüdeki bütün sayfa adresleri, açılır menülerin içindekilerle */
export const navPaths = (nav: SiteNav): Set<string> => {
  const paths = new Set<string>();
  for (const item of nav.main) {
    if (item.kind === "page") paths.add(item.path);
    else if (item.kind === "folder") for (const child of item.items) if (child.kind === "page") paths.add(child.path);
  }
  return paths;
};

/** Sayfanın menüdeki adı: menü adı ya da sayfanın adı */
export const navTitle = (nav: SiteNav, path: string, name: string): string => nav.titles[path] || name;

/** Sayfanın menü adını değiştirir; boş ad menü adını kaldırır (sayfa kendi adıyla durur) */
export const withTitle = (nav: SiteNav, path: string, title: string): SiteNav => {
  const titles = { ...nav.titles };
  const label = navLabel(title);
  if (label) titles[path] = label;
  else delete titles[path];
  return { ...nav, titles };
};

const mapEntries = (nav: SiteNav, change: (entry: NavEntry) => NavEntry | null): NavItem[] =>
  nav.main.flatMap((item): NavItem[] => {
    if (item.kind === "folder") return [{ ...item, items: item.items.flatMap((child) => change(child) ?? []) }];
    const next = change(item);
    return next ? [next] : [];
  });

/** Adresi değişen sayfa: menüdeki satırı ve menü adı yeni adrese geçer */
export const renamePath = (nav: SiteNav, from: string, to: string): SiteNav => {
  if (from === to) return nav;
  const titles = { ...nav.titles };
  if (titles[from] !== undefined) {
    titles[to] = titles[from];
    delete titles[from];
  }
  return { ...nav, main: mapEntries(nav, (entry) => (entry.kind === "page" && entry.path === from ? { kind: "page", path: to } : entry)), titles };
};

/** Silinen sayfa: menüdeki satırı ve menü adı kalkar */
export const dropPath = (nav: SiteNav, path: string): SiteNav => {
  const titles = { ...nav.titles };
  delete titles[path];
  return { ...nav, main: mapEntries(nav, (entry) => (entry.kind === "page" && entry.path === path ? null : entry)), titles };
};

/**
 * Sitenin çizeceği menü. `name` bir adresteki sayfanın adını verir; sitede o adreste sayfa yoksa `null` döner ve satır
 * çizilmez. İçi boş kalan açılır menü de çizilmez.
 */
export const resolveNav = (nav: SiteNav, name: (path: string) => string | null): NavView[] => {
  const view = (entry: NavEntry): NavView | null => {
    if (entry.kind === "link") return entry.blank ? { label: entry.label, href: entry.href, blank: true } : { label: entry.label, href: entry.href };
    const own = name(entry.path);
    return own === null ? null : { label: navTitle(nav, entry.path, own), href: entry.path };
  };
  return nav.main.flatMap((item): NavView[] => {
    if (item.kind !== "folder") {
      const one = view(item);
      return one ? [one] : [];
    }
    const items = item.items.flatMap((child) => view(child) ?? []);
    return items.length ? [{ label: item.label, href: "", items }] : [];
  });
};

/** Menünün düz hâli: açılır menülerin satırları sırayla, açılır menünün kendisi olmadan (alt bilgideki bağlantılar) */
export const flatNav = (views: readonly NavView[]): NavView[] => views.flatMap((view) => (view.items ? view.items : [view]));
