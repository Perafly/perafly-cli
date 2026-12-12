"use client";

/*
 * Sayfalar ekranı: solda sitenin sayfaları, sağda seçili sayfanın önizlemesi ve "Düzenle" çubuğu. Sayfa ekleme ve
 * sayfa ayarları pencereleri de buradadır. Sunucu sayfası veriyi verir (app/admin/(builder)/pages/page.tsx); işlemler
 * Server Action'dır (../../actions/pageActions.ts, menü app/admin/siteActions.ts).
 *
 * Sayfalar iki grupta durur. "Ana menü" sitenin menüsüdür (../../core/nav.ts), sırasıyla: sayfalar, bağlantılar ve
 * altında satır toplayan açılır menüler. "Menüde olmayanlar" menüde olmayan bütün sayfalardır, ekranın sayfa sırasıyla.
 * Satırlar sürüklenir ya da Alt+↑/↓ ile taşınır (./useNavDrag.ts): her taşıma bütün menüyü bir kez kaydeder
 * (`saveNav`). Liste hemen değişir; kayıt olmazsa eski hâline döner ve hata görünür. Menü site ayarlarındadır: onu
 * değiştirmek rolün site ayarlarını kaydedebilmesini ister (`styles`) ve sayfaların kaydedilip kaydedilemediğinden
 * (deneme modu) bağımsızdır.
 *
 * Seçili sayfa adres çubuğundadır (`?path=…` ya da `?id=…`): sayfa satırları bağlantıdır, bir sayfayı seçmek sunucudan
 * yeni bir çizim ister ve önizleme o sayfaya geçer. İşlemden sonra ekran sunucudan tazelenir (`router.refresh`, menüde
 * sunucunun kendi tazelemesi); seçili sayfa silindiyse sorgusuz adrese, yani ana sayfaya dönülür. Önizleme sayfa, kaydı
 * ya da kaydedilmiş menü değişince baştan yüklenir: üst bilgideki menü de güncel görünür.
 */
import { Link } from "../shell/Link";
import { usePathname, useRouter } from "next/navigation";
import { useId, useLayoutEffect, useOptimistic, useRef, useState, useTransition, type ReactNode, type Ref } from "react";
import { flushSync } from "react-dom";
import { managePage } from "../../actions/pageActions";
import { saveNav } from "../../actions/siteActions";
import type { SiteSource } from "@site/data";
import { NAV_LIMITS, navPaths, navTitle, type NavEntry, type NavFolder, type NavLink, type SiteNav } from "../../core/nav";
import type { SiteTheme } from "../../core/theme";
import type { PageLink, PageRights, PageSummary, StrayRecord } from "../../pages/types";
import { Icon, type IconName } from "../icons";
import { Empty, IconButton, InfoDot, Menu, Notice, Popover, Spinner, TextBox, cx } from "../shell/ui";
import { AddPageModal } from "./AddPageModal";
import { call } from "./call";
import { ConfirmModal } from "./Confirm";
import { FolderModal, LinkModal } from "./NavModals";
import { DragGhost, EmptyFolder, FolderRow, LinkRow, MissingRow, PageRow, type RowBase, type RowMarks } from "./NavRows";
import { appendItem, isFull, itemAt, navKeys, removeAt, replaceAt, spotOf, type NavMoved, type NavSource, type NavSpot } from "./navEdit";
import { PageSettingsModal } from "./PageSettingsModal";
import { SitePreview, queryOf } from "./SitePreview";
import { menuRowId, outRowId, useNavDrag } from "./useNavDrag";
import "./pages.css";
import { UI_LANG } from "../lang";
import { lower, texts } from "../../i18n";

const T = texts({
  tr: {
    outInfo: "Sitede olan ama menüde olmayan sayfalar: ziyaretçi onlara ancak bir bağlantıyla ulaşır. Menüye almak için “Ana menü”ye sürükleyin.",
    gone: "Bu satır artık menüde yok: menü başka bir yerden değişmiş olabilir. Sayfayı yenileyip yeniden deneyin.",
    full: (max: number) => `Ana menü dolu: en çok ${max} satır olabilir.`,
    leftMenu: (label: string) => `“${label}” menüden çıktı.`,
    inMenu: (label: string, place: number) => `“${label}” ana menüde ${place}. sırada.`,
    inFolder: (label: string, folder: string, place: number) => `“${label}”, “${folder}” açılır menüsünde ${place}. sırada.`,
    folderRemoved: (label: string) => `“${label}” açılır menüsü menüden kaldırılır.`,
    folderPages: (count: number) => `İçindeki ${count} sayfa “Menüde olmayanlar”a geçer.`,
    folderLinks: (count: number) => `İçindeki ${count} bağlantı silinir.`,
    navOff: "Rolünüz menüyü değiştiremiyor: site ayarlarını kaydetme yetkisi gerekir.",
    fullHint: (full: string) => `${full} Önce bir satırı çıkarın ya da bir açılır menüye taşıyın.`,
    navFailed: (error: string) => `Menü kaydedilemedi, değişiklik geri alındı. ${error}`,
    menuAddFailed: (error: string) => `Sayfa oluşturuldu ama menüye eklenemedi. ${error}`,
    dragHere: "Sayfaları buraya sürükleyin",
    folderEmpty: "Bu açılır menü boş",
    menuInfo: "Sitenin üst bilgisindeki menü, bu sırayla. Satırları sürükleyerek (ya da Alt ile ok tuşlarıyla) sıralayın, bir açılır menüye koyun ya da menüden çıkarın.",
    menuUnsaved: "Menü henüz hiç kaydedilmedi: sitede koddaki menü görünüyor, ilk değişiklikte bu hâliyle kaydedilir.",
    pages: "Sayfalar",
    website: "Web sitesi",
    search: "Sayfa ara",
    searchLabel: "Sayfalarda ara",
    searchPlaceholder: "Ad ya da adres",
    noMatch: (query: string) => `“${query}” ile eşleşen sayfa yok.`,
    mainMenu: "Ana menü",
    addToMenu: "Menüye ekle",
    page: "Sayfa",
    link: "Bağlantı",
    folder: "Açılır menü",
    menuEmpty: "Menü boş",
    out: "Menüde olmayanlar",
    addPage: "Sayfa ekle",
    allInMenu: "Bütün sayfalar menüde",
    strays: "Sayfası olmayan kayıtlar",
    straysInfo: "Bu kayıtların sitede sayfası yok: adresleri kullanılamıyor ya da başka bir sayfayla aynı. Silebilirsiniz.",
    trialBefore: "Deneme modu: sayfaları görebilir ve düzenleyicide deneyebilirsiniz, ama kaydedemezsiniz. Kaydetmek için projede ",
    trialAfter: " koleksiyonu açılmalı.",
    navStillSaved: " Menüdeki değişiklikler yine de kaydedilir.",
    moveHint: "Alt ile yukarı ya da aşağı ok tuşu satırı menüde bir adım taşır.",
    noPages: "Henüz sayfa yok",
    noPagesAdd: "Soldaki artı düğmesiyle ilk sayfayı ekleyin.",
    noPagesShown: "Bu sitede gösterilecek bir sayfa bulunamadı.",
    confirmDelete: "Sayfa silinsin mi?",
    delete: "Sil",
    deleteBody: (name: string, path: string) => `“${name}” sayfası (${path}) kalıcı olarak silinir. Bu geri alınamaz.`,
    confirmDiscard: "Kayıt silinsin mi?",
    untitled: "Adsız kayıt",
    discardBody: (title: string) => `“${title}” kaydı kalıcı olarak silinir. Bu geri alınamaz.`,
    confirmUnlink: "Menüden kaldırılsın mı?",
    remove: "Kaldır",
    unlinkBody: (label: string) => `“${label}” bağlantısı menüden kaldırılır.`,
    missingBody: (label: string) => `“${label}” sitede yok: menüdeki satırı kaldırılır.`,
    confirmUnfolder: "Açılır menü kaldırılsın mı?",
    collapse: "Daralt",
    expand: "Genişlet",
    noPath: "Adres yok",
    discard: "Kaydı sil",
  },
  en: {
    outInfo: "Pages that are on the site but not in the menu: visitors can only reach them through a link. Drag them to “Main menu” to add them.",
    gone: "This item is no longer in the menu: the menu may have been changed elsewhere. Refresh the page and try again.",
    full: (max: number) => `The main menu is full: it can have at most ${max} items.`,
    leftMenu: (label: string) => `“${label}” removed from the menu.`,
    inMenu: (label: string, place: number) => `“${label}” is now at position ${place} in the main menu.`,
    inFolder: (label: string, folder: string, place: number) => `“${label}” is now at position ${place} in the “${folder}” dropdown.`,
    folderRemoved: (label: string) => `The “${label}” dropdown will be removed from the menu.`,
    folderPages: (count: number) => (count === 1 ? "The page in it moves to “Not in menu”." : `The ${count} pages in it move to “Not in menu”.`),
    folderLinks: (count: number) => (count === 1 ? "The link in it will be deleted." : `The ${count} links in it will be deleted.`),
    navOff: "Your role can't change the menu: it requires permission to save site settings.",
    fullHint: (full: string) => `${full} Remove an item first, or move one into a dropdown.`,
    navFailed: (error: string) => `Couldn't save the menu, so the change was undone. ${error}`,
    menuAddFailed: (error: string) => `The page was created but couldn't be added to the menu. ${error}`,
    dragHere: "Drag pages here",
    folderEmpty: "This dropdown is empty",
    menuInfo: "The menu in the site header, in this order. Drag items (or use Alt with the arrow keys) to reorder them, put them in a dropdown or take them out of the menu.",
    menuUnsaved: "The menu hasn't been saved yet: the site shows the menu from the code, and it's saved as shown here with your first change.",
    pages: "Pages",
    website: "Website",
    search: "Search pages",
    searchLabel: "Search pages",
    searchPlaceholder: "Name or URL",
    noMatch: (query: string) => `No pages match “${query}”.`,
    mainMenu: "Main menu",
    addToMenu: "Add to menu",
    page: "Page",
    link: "Link",
    folder: "Dropdown",
    menuEmpty: "The menu is empty",
    out: "Not in menu",
    addPage: "Add page",
    allInMenu: "All pages are in the menu",
    strays: "Records without a page",
    straysInfo: "These records have no page on the site: their URL can't be used or is the same as another page's. You can delete them.",
    trialBefore: "Demo mode: you can view pages and try them in the editor, but you can't save. To save, the ",
    trialAfter: " collection must be enabled in the project.",
    navStillSaved: " Changes to the menu are still saved.",
    moveHint: "Alt with the up or down arrow key moves the item one step in the menu.",
    noPages: "No pages yet",
    noPagesAdd: "Add the first page with the plus button on the left.",
    noPagesShown: "There are no pages to show on this site.",
    confirmDelete: "Delete page?",
    delete: "Delete",
    deleteBody: (name: string, path: string) => `“${name}” (${path}) will be permanently deleted. This can't be undone.`,
    confirmDiscard: "Delete record?",
    untitled: "Untitled record",
    discardBody: (title: string) => `“${title}” will be permanently deleted. This can't be undone.`,
    confirmUnlink: "Remove from menu?",
    remove: "Remove",
    unlinkBody: (label: string) => `The “${label}” link will be removed from the menu.`,
    missingBody: (label: string) => `“${label}” isn't on the site, so its menu item will be removed.`,
    confirmUnfolder: "Remove dropdown?",
    collapse: "Collapse",
    expand: "Expand",
    noPath: "No URL",
    discard: "Delete record",
  },
});

export { queryOf };

export interface PagesScreenProps {
  /** Önce yerleşik sayfalar (koddaki sırayla), sonra düzenleyiciyle kurulanlar (eskiden yeniye) */
  pages: readonly PageSummary[];
  /** Sitede sayfası olmayan kayıtlar: görünür ki silinebilsin */
  strays: readonly StrayRecord[];
  /**
   * Seçili sayfa: adres çubuğundaki sorgunun gösterdiği (`?path=…` ya da `?id=…`), yoksa ilk sayfa. Sitede hiç sayfa
   * yoksa (kodda sayfa tanımlanmamış ve henüz sayfa eklenmemiş) `null`: önizlemenin yerinde boş durum çizilir
   */
  current: PageSummary | null;
  /** `pages` koleksiyonu projede açık ve rol okuyabiliyor. Değilse sayfalar kaydedilemez (deneme modu) */
  available: boolean;
  /** Koleksiyonda taslak var */
  drafts: boolean;
  rights: PageRights;
  /** Rol site stillerini kaydedebiliyor */
  styles: boolean;
  /** Sitenin içeriği: "Sayfa ekle" penceresindeki küçük resimler için */
  source: SiteSource;
  /** Sitenin kayıtlı stilleri: küçük resimler bununla çizilir */
  theme: SiteTheme;
  /** Sitenin adı ve adresi: arama sonucu ve paylaşım önizlemeleri için */
  site: { name: string; url: string };
  /** Sitenin menüsü ("Ana menü"); hiç kaydedilmediyse koddaki menü */
  nav: SiteNav;
  /** Menü kaydedilmiş mi: değilse site koddaki menüyü çizer */
  navSaved: boolean;
  /** Tuvalin adresi; verilmezse /admin/canvas (deneme rotası kendi tuvalini verir) */
  canvas?: string;
  /** Düzenleyicinin adresi; verilmezse /admin/pages/edit (deneme rotası kendi düzenleyicisini verir) */
  editor?: string;
  /**
   * Ekran, seçili sayfanın ayarlar penceresi açık başlar: `true` "Genel" sekmesinde, `"seo"` SEO sekmesinde (SEO
   * ekranındaki "Ayarlar" bağlantısı: `?settings=seo`)
   */
  settings?: boolean | "seo";
}

const OUT_INFO = T.outInfo;
const GONE = T.gone;
const FULL = T.full(NAV_LIMITS.items);

type GroupId = "menu" | "out" | "strays";

/**
 * Açık pencere: sayfalar sorgu anahtarıyla, menü satırları anahtarıyla (./navEdit.ts `navKeys`) anılır; tazelenen
 * listeden yeniden bulunsunlar diye. `key: null`: yeni satır. `menu`: yeni sayfa menünün sonuna da eklenir.
 */
type Dialog =
  | { kind: "add"; menu: boolean }
  | { kind: "settings"; key: string }
  | { kind: "delete"; key: string }
  | { kind: "discard"; id: string }
  | { kind: "link"; key: string | null }
  | { kind: "folder"; key: string | null }
  | { kind: "unlink"; key: string }
  | { kind: "unfolder"; key: string };

const fold = (text: string): string => lower(text);

const toggled = <T,>(set: ReadonlySet<T>, value: T): ReadonlySet<T> => {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
};

const without = <T,>(set: ReadonlySet<T>, value: T): ReadonlySet<T> => (set.has(value) ? toggled(set, value) : set);

/** Ekran okuyucunun duyurusu: klavyeyle taşınan satırın yeni yeri */
const placeText = (moved: NavMoved, label: string): string => {
  if (!moved.at) return T.leftMenu(label);
  if (moved.at.folder === null) return T.inMenu(label, moved.at.index + 1);
  const folder = moved.nav.main[moved.at.folder];
  return T.inFolder(label, folder?.kind === "folder" ? folder.label : "", moved.at.index + 1);
};

/** Açılır menüyü kaldırma onayının metni: içindeki sayfalar menünün dışına geçer, bağlantılar silinir */
const folderText = (folder: NavFolder, exists: (path: string) => boolean): string => {
  const pages = folder.items.filter((item) => item.kind === "page" && exists(item.path)).length;
  const links = folder.items.filter((item) => item.kind === "link").length;
  return [T.folderRemoved(folder.label), pages ? T.folderPages(pages) : "", links ? T.folderLinks(links) : ""].filter(Boolean).join(" ");
};

export function PagesScreen({ pages, strays, current, available, drafts, rights, styles, source, theme, site, nav, navSaved, canvas = "/admin/canvas", editor = "/admin/pages/edit", settings = false }: PagesScreenProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchId = useId();
  const hintId = useId();
  const foldersId = useId();
  const searchButton = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const menuGroup = useRef<HTMLElement>(null);
  const outGroup = useRef<HTMLElement>(null);
  /** Klavyeyle taşınan satırın kimliği: menü yeniden çizilince odak ona döner */
  const pendingFocus = useRef<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [closed, setClosed] = useState<ReadonlySet<GroupId>>(() => new Set());
  /** İçi kapalı açılır menülerin anahtarları: başta hepsi açıktır */
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set());
  const [adding, setAdding] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(() => (settings && current ? { kind: "settings", key: queryOf(current) } : null));
  // Adresin istediği sekme yalnız açılıştaki pencere içindir: sonradan açılan pencere "Genel"de başlar
  const [firstTab, setFirstTab] = useState<"seo" | undefined>(settings === "seo" ? "seo" : undefined);
  const [flash, setFlash] = useState<string | null>(null);
  const [navError, setNavError] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [shownNav, showNav] = useOptimistic(nav);
  const [navBusy, startNav] = useTransition();

  const currentKey = current ? queryOf(current) : null;
  const needle = fold(query.trim());
  const filtering = needle !== "";
  const match = (...texts: string[]): boolean => !filtering || texts.some((text) => fold(text).includes(needle));
  const byPath = new Map(pages.map((page) => [page.path, page] as const));
  const exists = (path: string): boolean => byPath.has(path);
  const order = pages.map((page) => page.path);
  const keys = navKeys(shownNav);
  const linked = navPaths(shownNav);
  const canAdd = available && rights.create;
  const canNav = styles;
  const movable = canNav && !filtering;
  const navOff = canNav ? null : T.navOff;
  const addOff = navOff ?? (isFull(shownNav) ? T.fullHint(FULL) : null);
  const links: PageLink[] = pages.map((page) => ({ href: page.path, label: page.name }));

  /** Menüdeki satırın adı: sayfa menü adıyla (yoksa kendi adıyla), bağlantı kendi adıyla */
  const entryLabel = (entry: NavEntry): string => (entry.kind === "page" ? navTitle(shownNav, entry.path, byPath.get(entry.path)?.name ?? entry.path) : entry.label);
  const entryMatches = (entry: NavEntry): boolean => (entry.kind === "page" ? match(entryLabel(entry), entry.path, byPath.get(entry.path)?.name ?? "") : match(entry.label, entry.href));
  const menuShown = shownNav.main.filter((item) => (item.kind === "folder" ? match(item.label) || item.items.some(entryMatches) : entryMatches(item))).length;
  const outShown = pages.filter((page) => !linked.has(page.path) && match(page.name, page.path));
  const lost = strays.filter((stray) => match(stray.title, stray.path));
  const nothing = filtering && menuShown + outShown.length + lost.length === 0;

  const byKey = (key: string): PageSummary | null => pages.find((page) => queryOf(page) === key) ?? null;
  const settingsPage = dialog?.kind === "settings" ? byKey(dialog.key) : null;
  const deletePage = dialog?.kind === "delete" ? byKey(dialog.key) : null;
  const discard = dialog?.kind === "discard" ? (strays.find((stray) => stray.id === dialog.id) ?? null) : null;
  /** Penceresi açık menü satırı (düzenlenen ya da kaldırılan) */
  const spot = dialog && (dialog.kind === "link" || dialog.kind === "folder" || dialog.kind === "unlink" || dialog.kind === "unfolder") && dialog.key !== null ? spotOf(shownNav, dialog.key) : null;
  const spotItem = spot ? itemAt(shownNav, spot) : null;
  const close = () => setDialog(null);

  const closeSearch = () => {
    setSearching(false);
    setQuery("");
    searchButton.current?.focus();
  };

  const toggleGroup = (id: GroupId) => setClosed((before) => toggled(before, id));
  // Ararken bütün gruplar açıktır: eşleşen satır kapalı bir grupta kalmasın
  const isOpen = (id: GroupId): boolean => filtering || !closed.has(id);

  /** Sürükleme ve klavye: liste hemen değişir, kayıt arkadan gider; olmazsa liste eski hâline döner */
  const commitNav = (next: SiteNav) => {
    setNavError(null);
    startNav(async () => {
      showNav(next);
      const answer = await call(() => saveNav(next));
      if (!answer.ok) setNavError(T.navFailed(answer.error));
    });
  };

  /** Pencerelerden: pencere kaydı bekler, hata pencerede görünür; başarıda pencere kapanır */
  const writeNav = async (next: SiteNav | null, missing: string): Promise<string | null> => {
    if (!next) return missing;
    const answer = await call(() => saveNav(next));
    if (!answer.ok) return answer.error;
    setNavError(null);
    setDialog(null);
    return null;
  };

  /** "Ana menü"nün "+"ından açılan yeni sayfa menünün sonuna eklenir; eklenemezse sayfa yine durur, hata görünür */
  const appendPage = async (path: string): Promise<void> => {
    if (navPaths(shownNav).has(path)) return;
    const next = appendItem(shownNav, { kind: "page", path });
    const answer = next ? await call(() => saveNav(next)) : { ok: false as const, error: FULL };
    if (!answer.ok) setNavError(T.menuAddFailed(answer.error));
  };

  /** Taşınan satır görünür kalır (girdiği açılır menü ve grup açılır); klavyede odak onunla gider ve yeri duyurulur */
  const move = (moved: NavMoved, from: NavSource, keyboard: boolean) => {
    const item = from.from === "menu" ? itemAt(shownNav, from.at) : null;
    const path = from.from === "out" ? from.path : item?.kind === "page" ? item.path : null;
    const label = item ? (item.kind === "folder" ? item.label : entryLabel(item)) : (byPath.get(path ?? "")?.name ?? path ?? "");
    const into = moved.at?.folder ?? null;
    if (into !== null) setFolded((before) => without(before, navKeys(moved.nav).main[into]));
    setClosed((before) => without(before, moved.at ? "menu" : "out"));
    if (keyboard) {
      pendingFocus.current = moved.at ? menuRowId(moved.at) : path ? outRowId(path) : null;
      setSaid(placeText(moved, label));
    }
    commitNav(moved.nav);
  };

  const drag = useNavDrag({ nav: shownNav, enabled: movable, order, scroller, menu: menuGroup, out: outGroup, onMove: move });
  const mark = drag.view?.mark ?? null;

  // Taşınan satırın ögesi yeni yerinde yeniden kurulmuş olabilir: klavyeyle taşındıysa odak ona döner
  useLayoutEffect(() => {
    const id = pendingFocus.current;
    if (id === null) return;
    pendingFocus.current = null;
    scroller.current?.querySelector<HTMLElement>(`[data-pfp-focus="${CSS.escape(id)}"]`)?.focus();
  }, [shownNav]);

  const removePage = async (page: PageSummary): Promise<string | null> => {
    const answer = await call(() => managePage("delete", page.path));
    if (!answer.ok) return answer.error;
    setDialog(null);
    setFlash(answer.notice);
    if (queryOf(page) === currentKey) router.push(pathname);
    else router.refresh();
    return null;
  };

  const discardStray = async (stray: StrayRecord): Promise<string | null> => {
    const answer = await call(() => managePage("discard", stray.id));
    if (!answer.ok) return answer.error;
    setDialog(null);
    setFlash(answer.notice);
    router.refresh();
    return null;
  };

  const chooseAdd = (choice: string) => {
    // Önce menü kapanır ve odak "+"ya döner: pencere kapanınca odak oraya dönsün
    flushSync(() => setAdding(false));
    if (choice === "page") setDialog({ kind: "add", menu: true });
    else if (choice === "link") setDialog({ kind: "link", key: null });
    else if (choice === "folder") setDialog({ kind: "folder", key: null });
  };

  /** Satırın ortak bilgisi: kimliği, ölçüm işaretleri, sürükleme */
  const rowBase = (from: NavSource, label: string, icon: IconName, marks: RowMarks, depth: 0 | 1): RowBase => {
    const id = from.from === "out" ? outRowId(from.path) : menuRowId(from.at);
    return { marks, depth, focusId: id, dragged: drag.view?.id === id, handlers: movable ? drag.bind(from, label, icon) : undefined, hintId };
  };

  const menuMarks = (at: NavSpot, open?: boolean): RowMarks =>
    at.folder === null
      ? { "data-pfp-row": "", "data-kind": "item", "data-index": String(at.index), "data-open": open === undefined ? undefined : String(open) }
      : { "data-pfp-row": "", "data-kind": "child", "data-folder": String(at.folder), "data-index": String(at.index) };

  const pageRow = (page: PageSummary, label: string, base: RowBase) => (
    <PageRow
      page={page}
      label={label}
      href={`${pathname}?${queryOf(page)}`}
      selected={queryOf(page) === currentKey}
      onSettings={() => setDialog({ kind: "settings", key: queryOf(page) })}
      onDelete={!page.builtin && available && rights.delete ? () => setDialog({ kind: "delete", key: queryOf(page) }) : null}
      {...base}
    />
  );

  const entryRow = (entry: NavEntry, at: NavSpot) => {
    const key = at.folder === null ? keys.main[at.index] : keys.items[at.folder][at.index];
    const from: NavSource = { from: "menu", at, key };
    const label = entryLabel(entry);
    const depth = at.folder === null ? 0 : 1;
    if (entry.kind === "link") {
      return (
        <LinkRow
          link={entry}
          onEdit={canNav ? () => setDialog({ kind: "link", key }) : null}
          onRemove={canNav ? () => setDialog({ kind: "unlink", key }) : null}
          {...rowBase(from, label, "link", menuMarks(at), depth)}
        />
      );
    }
    const page = byPath.get(entry.path);
    if (!page) return <MissingRow label={label} onRemove={canNav ? () => setDialog({ kind: "unlink", key }) : null} {...rowBase(from, label, "page", menuMarks(at), depth)} />;
    return pageRow(page, label, rowBase(from, label, "page", menuMarks(at), depth));
  };

  const menuList = (
    <ul className="pfp-rows">
      {shownNav.main.map((item, index) => {
        const key = keys.main[index];
        const at: NavSpot = { folder: null, index };
        if (item.kind !== "folder") return entryMatches(item) ? <li key={key}>{entryRow(item, at)}</li> : null;
        // Aramada açılır menü adı eşleşirse bütün satırlarıyla, eşleşmezse yalnız eşleşen satırlarıyla görünür
        const whole = match(item.label);
        const children = item.items.flatMap((child, index) => (whole || entryMatches(child) ? [{ child, index }] : []));
        if (!whole && children.length === 0) return null;
        const open = filtering || !folded.has(key);
        const listId = `${foldersId}-${index}`;
        const drop = mark?.kind === "folder" && mark.index === index;
        return (
          <li key={key}>
            <FolderRow
              folder={item}
              open={open}
              listId={listId}
              drop={drop}
              onToggle={() => setFolded((before) => toggled(before, key))}
              onRename={canNav ? () => setDialog({ kind: "folder", key }) : null}
              onRemove={canNav ? () => setDialog({ kind: "unfolder", key }) : null}
              {...rowBase({ from: "menu", at, key }, item.label, "folder", menuMarks(at, open), 0)}
            />
            <ul id={listId} className="pfp-rows" hidden={!open}>
              {children.map(({ child, index: place }) => (
                <li key={keys.items[index][place]}>{entryRow(child, { folder: index, index: place })}</li>
              ))}
              {item.items.length === 0 ? (
                <li>
                  <EmptyFolder folder={index} drop={drop}>
                    {canNav ? T.dragHere : T.folderEmpty}
                  </EmptyFolder>
                </li>
              ) : null}
            </ul>
          </li>
        );
      })}
    </ul>
  );

  const menuInfo = [
    T.menuInfo,
    navSaved ? "" : T.menuUnsaved,
    navOff ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div lang={UI_LANG} className={cx("pfs pfp", drag.view && "is-dragging")}>
      <nav className="pfp-side" aria-label={T.pages}>
        <div ref={scroller} className="pfp-side-scroll">
          <Link href="/admin/website" className="pfp-back">
            <Icon name="chevronLeft" size={16} />
            <span>{T.website}</span>
          </Link>
          <div className="pfp-head">
            <h1 className="pfp-h1">{T.pages}</h1>
            <IconButton
              ref={searchButton}
              icon="search"
              label={T.search}
              active={searching}
              aria-controls={searching ? searchId : undefined}
              onClick={() => (searching ? closeSearch() : setSearching(true))}
            />
          </div>
          {searching ? (
            <div
              id={searchId}
              className="pfp-search"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  closeSearch();
                }
              }}
            >
              <TextBox type="search" size="sm" icon="search" value={query} onChange={setQuery} label={T.searchLabel} placeholder={T.searchPlaceholder} autoFocus />
            </div>
          ) : null}

          {nothing ? <p className="pfp-none">{T.noMatch(query.trim())}</p> : null}

          {!filtering || menuShown > 0 ? (
            <PageGroup
              ref={menuGroup}
              title={T.mainMenu}
              info={menuInfo}
              open={isOpen("menu")}
              locked={filtering}
              busy={navBusy}
              drop={mark?.kind === "group" && mark.group === "menu"}
              onToggle={() => toggleGroup("menu")}
              add={
                <>
                  <IconButton ref={addButton} icon="plus" label={T.addToMenu} size="sm" off={addOff ?? undefined} aria-haspopup="menu" aria-expanded={adding} onClick={() => setAdding((open) => !open)} />
                  <Popover open={adding} onClose={() => setAdding(false)} anchor={addButton} label={T.addToMenu} side="bottom" align="end">
                    <Menu
                      label={T.addToMenu}
                      items={[
                        { id: "page", label: T.page, icon: "page", disabled: !canAdd },
                        { id: "link", label: T.link, icon: "link" },
                        { id: "folder", label: T.folder, icon: "folder" },
                      ]}
                      onSelect={chooseAdd}
                    />
                  </Popover>
                </>
              }
            >
              {shownNav.main.length > 0 ? menuList : <p className="pfp-empty">{canNav ? T.dragHere : T.menuEmpty}</p>}
            </PageGroup>
          ) : null}

          {!filtering || outShown.length > 0 ? (
            <PageGroup
              ref={outGroup}
              title={T.out}
              info={OUT_INFO}
              open={isOpen("out")}
              locked={filtering}
              drop={mark?.kind === "group" && mark.group === "out"}
              onToggle={() => toggleGroup("out")}
              add={canAdd ? <IconButton icon="plus" label={T.addPage} size="sm" onClick={() => setDialog({ kind: "add", menu: false })} /> : null}
            >
              {outShown.length > 0 ? (
                <ul className="pfp-rows">
                  {outShown.map((page) => (
                    <li key={queryOf(page)}>{pageRow(page, page.name, rowBase({ from: "out", path: page.path }, page.name, "page", { "data-pfp-out": "" }, 0))}</li>
                  ))}
                </ul>
              ) : (
                <p className="pfp-empty">{T.allInMenu}</p>
              )}
            </PageGroup>
          ) : null}

          {lost.length > 0 ? (
            <PageGroup
              title={T.strays}
              info={T.straysInfo}
              open={isOpen("strays")}
              locked={filtering}
              onToggle={() => toggleGroup("strays")}
            >
              <ul className="pfp-rows">
                {lost.map((stray) => (
                  <StrayRow key={stray.id} stray={stray} onDiscard={rights.delete ? () => setDialog({ kind: "discard", id: stray.id }) : null} />
                ))}
              </ul>
            </PageGroup>
          ) : null}

          {mark?.kind === "line" ? <div className={cx("pfp-drop-line", mark.depth === 1 && "is-child")} style={{ top: mark.top }} aria-hidden="true" /> : null}
        </div>

        {flash || navError || !available ? (
          <div className="pfp-side-foot">
            {navError ? (
              <Notice kind="error" onClose={() => setNavError(null)}>
                {navError}
              </Notice>
            ) : null}
            {flash ? (
              <Notice kind="ok" onClose={() => setFlash(null)}>
                {flash}
              </Notice>
            ) : null}
            {available ? null : (
              <Notice kind="info">
                {T.trialBefore}
                <code>pages</code>
                {T.trialAfter}
                {canNav ? T.navStillSaved : null}
              </Notice>
            )}
          </div>
        ) : null}

        <p id={hintId} className="pfs-vh">
          {T.moveHint}
        </p>
        <p className="pfs-vh" role="status">
          {said}
        </p>
      </nav>

      <main className="pfp-stage">
        {current ? (
          <SitePreview current={current} styles={styles} editor={editor} canvas={canvas} stamp={JSON.stringify(nav)} />
        ) : (
          <div className="pfp-none">
            <Empty icon="page" title={T.noPages} text={canAdd ? T.noPagesAdd : T.noPagesShown} />
          </div>
        )}
      </main>

      {drag.view ? <DragGhost view={drag.view} ghost={drag.ghost} /> : null}

      {dialog?.kind === "add" ? <AddPageModal source={source} theme={theme} onClose={close} addToMenu={dialog.menu ? appendPage : undefined} /> : null}
      {settingsPage ? (
        <PageSettingsModal
          key={queryOf(settingsPage)}
          page={settingsPage}
          selected={queryOf(settingsPage) === currentKey}
          site={site}
          available={available}
          drafts={drafts}
          rights={rights}
          nav={shownNav}
          navWritable={canNav}
          onClose={() => {
            setFirstTab(undefined);
            close();
          }}
          onNotice={setFlash}
          tab={firstTab}
        />
      ) : null}
      {deletePage ? (
        <ConfirmModal title={T.confirmDelete} action={T.delete} onClose={close} onConfirm={() => removePage(deletePage)}>
          {T.deleteBody(deletePage.name, deletePage.path)}
        </ConfirmModal>
      ) : null}
      {discard ? (
        <ConfirmModal title={T.confirmDiscard} action={T.delete} onClose={close} onConfirm={() => discardStray(discard)}>
          {T.discardBody(discard.title || T.untitled)}
        </ConfirmModal>
      ) : null}
      {dialog?.kind === "link" && (dialog.key === null || spotItem?.kind === "link") ? (
        <LinkModal
          link={spotItem?.kind === "link" ? spotItem : null}
          links={links}
          onClose={close}
          onSave={(link: NavLink) => writeNav(spot ? replaceAt(shownNav, spot, link) : appendItem(shownNav, link), spot ? GONE : FULL)}
        />
      ) : null}
      {dialog?.kind === "folder" && (dialog.key === null || spotItem?.kind === "folder") ? (
        <FolderModal
          label={spotItem?.kind === "folder" ? spotItem.label : null}
          onClose={close}
          onSave={(label) =>
            writeNav(spot && spotItem?.kind === "folder" ? replaceAt(shownNav, spot, { kind: "folder", label, items: spotItem.items }) : appendItem(shownNav, { kind: "folder", label, items: [] }), spot ? GONE : FULL)
          }
        />
      ) : null}
      {dialog?.kind === "unlink" && spot && spotItem && spotItem.kind !== "folder" ? (
        <ConfirmModal title={T.confirmUnlink} action={T.remove} onClose={close} onConfirm={() => writeNav(removeAt(shownNav, spot), GONE)}>
          {spotItem.kind === "link" ? T.unlinkBody(spotItem.label) : T.missingBody(entryLabel(spotItem))}
        </ConfirmModal>
      ) : null}
      {dialog?.kind === "unfolder" && spot && spotItem?.kind === "folder" ? (
        <ConfirmModal title={T.confirmUnfolder} action={T.remove} onClose={close} onConfirm={() => writeNav(removeAt(shownNav, spot), GONE)}>
          {folderText(spotItem, exists)}
        </ConfirmModal>
      ) : null}
    </div>
  );
}

/** Daraltılabilen sayfa grubu: başlık, isteğe bağlı (i), kayıt sürerken dönen halka, "+" ve daraltma. `drop`: sürüklenen satır gruba bırakılacak */
function PageGroup({
  ref,
  title,
  info,
  add,
  open,
  locked,
  busy,
  drop,
  onToggle,
  children,
}: {
  ref?: Ref<HTMLElement>;
  title: string;
  info?: string;
  add?: ReactNode;
  open: boolean;
  locked: boolean;
  busy?: boolean;
  drop?: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section ref={ref} className={cx("pfp-group", drop && "is-drop")} aria-labelledby={`${id}-title`} aria-busy={busy || undefined}>
      <div className="pfp-group-head">
        <h2 id={`${id}-title`} className="pfp-h2">
          {title}
        </h2>
        {info ? <InfoDot text={info} /> : null}
        {busy ? <Spinner size={14} /> : null}
        <span className="pfp-group-tools">
          {add}
          <IconButton
            icon={open ? "chevronUp" : "chevronDown"}
            label={open ? T.collapse : T.expand}
            size="sm"
            disabled={locked}
            aria-expanded={open}
            aria-controls={`${id}-list`}
            aria-describedby={`${id}-title`}
            onClick={onToggle}
          />
        </span>
      </div>
      <div id={`${id}-list`} hidden={!open}>
        {children}
      </div>
    </section>
  );
}

/** Sitede sayfası olmayan kayıt: başlığı, adresi, nedeni ve silme düğmesi */
function StrayRow({ stray, onDiscard }: { stray: StrayRecord; onDiscard: (() => void) | null }) {
  const labelId = useId();
  return (
    <li className="pfp-row pfp-stray">
      <Icon name="warn" size={18} />
      <span className="pfp-stray-text">
        <span id={labelId} className="pfp-row-label">
          {stray.title || T.untitled}
        </span>
        <span className="pfp-stray-path">{stray.path || T.noPath}</span>
      </span>
      <InfoDot text={stray.reason} />
      {onDiscard ? <IconButton icon="trash" label={T.discard} size="sm" className="pfp-row-tool pfp-row-end" aria-describedby={labelId} onClick={onDiscard} /> : null}
    </li>
  );
}
