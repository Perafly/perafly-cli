"use client";

/*
 * Sayfalar ekranında menü satırlarının sürükle-bırakı ve klavyeyle taşınması (Alt+↑/↓). Kitaplık yok: işaretçi
 * olayları ve işaretçi yakalama. İşleyicileri satırın ana ögesi taşır (sayfa bağlantısı, açılır menünün ya da
 * bağlantının düğmesi). Birkaç pikselden az kıpırdayan basış tıklamadır (sayfa seçilir); daha çoğu sürüklemedir ve
 * bırakınca gelen tıklama yutulur. Dokunmatikte sürükleme yok: parmak listeyi kaydırır, taşımak için klavye var.
 *
 * Bırakılacak yer her harekette satırların ölçüsünden bulunur (./navEdit.ts `targetAt`) ve yalnız değiştiğinde
 * çizilir. İmleci satırın adı izler: imlecin sağ altında küçük bir etiket, çizgiyi ve açılır menüyü örtmesin diye;
 * konumu doğrudan yazılır, ekran her harekette yeniden çizilmez. Liste kenarına
 * yaklaşınca liste kendiliğinden kayar. Escape sürüklemeyi bırakır. Bırakılan yer o anki menüye göre yeniden bulunur:
 * önceki bir kayıt bu arada dönmüş olabilir.
 *
 * Satırlar ölçüm için işaret taşır: "Ana menü"de `data-pfp-row` (`data-kind`, `data-folder`, `data-index`,
 * `data-open`), "Menüde olmayanlar"da `data-pfp-out`.
 */
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject } from "react";
import { navPaths, type SiteNav } from "../../core/nav";
import type { IconName } from "../icons";
import { itemAt, lineAt, moveNav, relocate, stepTarget, targetAt, type NavMoved, type NavRowBox, type NavSource, type NavSpot, type NavTarget } from "./navEdit";

/** Sürüklemenin başladığı uzaklık (piksel) */
const START = 4;
/** Listenin kendiliğinden kaydığı kenar payı (piksel) */
const EDGE = 48;
/** İmleci izleyen etiketin imlece uzaklığı (piksel): sağında ve altında */
const TAG = { x: 14, y: 12 };

/** Bırakılacak yerin görünüşü: kayan listede bir çizgi (piksel, girinti), içine bırakılan açılır menü ya da bütün grup */
export type DropMark = { kind: "line"; top: number; depth: 0 | 1 } | { kind: "folder"; index: number } | { kind: "group"; group: "menu" | "out" };

export interface DragView {
  /** Sürüklenen satırın kimliği (`menuRowId`, `outRowId`): yerinde soluk görünür */
  id: string;
  label: string;
  icon: IconName;
  mark: DropMark | null;
}

/** Satırın ana ögesinin kimliği (`data-pfp-focus`): klavyeyle taşınınca odak oraya döner, sürüklenen satır onunla bilinir */
export const menuRowId = (at: NavSpot): string => (at.folder === null ? `menu:${at.index}` : `menu:${at.folder}:${at.index}`);
export const outRowId = (path: string): string => `out:${path}`;
const rowId = (source: NavSource): string => (source.from === "out" ? outRowId(source.path) : menuRowId(source.at));

interface Session {
  pointer: number;
  source: NavSource;
  id: string;
  label: string;
  icon: IconName;
  startX: number;
  startY: number;
  x: number;
  y: number;
  started: boolean;
  /** Escape: işaretçi bırakılana dek oturum sürer (ardından gelen tıklama yutulsun diye) ama hiçbir yere bırakılmaz */
  cancelled: boolean;
  frame: number;
}

interface Located {
  target: NavTarget | null;
  mark: DropMark | null;
}

const NOWHERE: Located = { target: null, mark: null };

const sameMark = (a: DropMark | null, b: DropMark | null): boolean => JSON.stringify(a) === JSON.stringify(b);

/** "Ana menü"nün görünen satırları, ekrandaki sırasıyla */
const measure = (root: HTMLElement): NavRowBox[] => {
  const boxes: NavRowBox[] = [];
  for (const element of root.querySelectorAll<HTMLElement>("[data-pfp-row]")) {
    const rect = element.getBoundingClientRect();
    if (rect.height === 0) continue;
    const { kind, folder, index, open } = element.dataset;
    boxes.push({ kind: kind === "child" || kind === "empty" ? kind : "item", folder: folder ? Number(folder) : null, index: Number(index ?? 0), open: open === "true", top: rect.top, bottom: rect.bottom });
  }
  return boxes;
};

export interface NavDragOptions {
  nav: SiteNav;
  /** Menü değiştirilebilir ve liste süzülmüyor (aramada satırların yeri belirsizdir) */
  enabled: boolean;
  /** Sitenin sayfalarının adresleri, ekrandaki sırasıyla: menüden çıkan sayfanın "Menüde olmayanlar"daki yeri */
  order: readonly string[];
  /** Sol panelin kayan kutusu: çizgi onun içinde durur, kenarında liste kayar */
  scroller: RefObject<HTMLElement | null>;
  /** "Ana menü" ve "Menüde olmayanlar" grupları */
  menu: RefObject<HTMLElement | null>;
  out: RefObject<HTMLElement | null>;
  /** Taşıma: yeni menü ve satırın yeni yeri; `keyboard`: odak satırla birlikte gitmeli */
  onMove: (moved: NavMoved, source: NavSource, keyboard: boolean) => void;
}

export function useNavDrag({ nav, enabled, order, scroller, menu, out, onMove }: NavDragOptions) {
  const [view, setView] = useState<DragView | null>(null);
  const session = useRef<Session | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  /** Sürüklemenin ardından gelen tıklama yutulur: bırakılan satır bir bağlantıysa sayfa değişmesin */
  const swallow = useRef(false);
  const active = view !== null;

  /** Menünün dışına yalnız sitede olan bir sayfa çıkabilir */
  const canLeave = (source: NavSource): boolean => {
    if (source.from !== "menu") return false;
    const item = itemAt(nav, source.at);
    return item?.kind === "page" && order.includes(item.path);
  };

  const locate = (now: Session): Located => {
    const box = scroller.current;
    const menuGroup = menu.current;
    const source = relocate(nav, now.source);
    if (!box || !menuGroup || !source) return NOWHERE;
    const area = box.getBoundingClientRect();
    if (now.x < area.left || now.x > area.right) return NOWHERE;
    const inside = (y: number) => y - area.top + box.scrollTop;
    const outGroup = out.current;
    if (outGroup && now.y >= outGroup.getBoundingClientRect().top - 14) {
      if (!canLeave(source) || source.from !== "menu") return NOWHERE;
      const target: NavTarget = { to: "out" };
      const moved = moveNav(nav, source, target);
      const item = itemAt(nav, source.at);
      if (!moved || item?.kind !== "page") return NOWHERE;
      const rows = Array.from(outGroup.querySelectorAll<HTMLElement>("[data-pfp-out]"))
        .map((element) => element.getBoundingClientRect())
        .filter((rect) => rect.height > 0);
      if (rows.length === 0) return { target, mark: { kind: "group", group: "out" } };
      // Çizgi sayfanın listedeki yerinde: liste sitenin sayfa sırasıdır, sürüklenen oraya girer
      const linked = navPaths(moved.nav);
      const place = order.filter((path) => !linked.has(path)).indexOf(item.path);
      const y = place < rows.length ? rows[place].top : rows[rows.length - 1].bottom;
      return { target, mark: { kind: "line", top: inside(y), depth: 0 } };
    }
    const rows = measure(menuGroup);
    if (rows.length === 0) {
      // Menü boş (kesik çizgili kutu) ya da grup kapalı: sona eklenir
      const target: NavTarget = { to: "menu", slot: { folder: null, index: nav.main.length } };
      return moveNav(nav, source, target) ? { target, mark: { kind: "group", group: "menu" } } : NOWHERE;
    }
    const target = targetAt(nav, rows, now.y, source);
    if (!target) return NOWHERE;
    if (target.to === "menu" && target.into && target.slot.folder !== null) return { target, mark: { kind: "folder", index: target.slot.folder } };
    const line = lineAt(nav, rows, target);
    return line ? { target, mark: { kind: "line", top: inside(line.y), depth: line.depth } } : NOWHERE;
  };

  const track = () => {
    const now = session.current;
    if (!now || !now.started || now.cancelled) return;
    const { mark } = locate(now);
    setView((before) => (before && !sameMark(before.mark, mark) ? { ...before, mark } : before));
  };

  const placeGhost = () => {
    const now = session.current;
    const element = ghost.current;
    if (!now || !element) return;
    element.style.transform = `translate(${Math.round(now.x + TAG.x)}px, ${Math.round(now.y + TAG.y)}px)`;
  };

  /** İmleç listenin üst ya da alt kenarındayken liste her karede biraz kayar; yaklaştıkça hızlanır */
  const scrollEdge = () => {
    const now = session.current;
    if (!now || now.frame) return;
    const tick = () => {
      const current = session.current;
      const box = scroller.current;
      if (!current || !box || current.cancelled) return;
      const area = box.getBoundingClientRect();
      const speed = current.y < area.top + EDGE ? -Math.ceil((area.top + EDGE - current.y) / 6) : current.y > area.bottom - EDGE ? Math.ceil((current.y - area.bottom + EDGE) / 6) : 0;
      if (speed === 0) {
        current.frame = 0;
        return;
      }
      const before = box.scrollTop;
      box.scrollTop += speed;
      if (box.scrollTop !== before) track();
      current.frame = requestAnimationFrame(tick);
    };
    now.frame = requestAnimationFrame(tick);
  };

  /** Oturumu bitirir; `drop` ise o anki yere bırakır */
  const finish = (drop: boolean) => {
    const now = session.current;
    if (!now) return;
    session.current = null;
    if (now.frame) cancelAnimationFrame(now.frame);
    if (!now.started) return;
    setView(null);
    swallow.current = true;
    window.setTimeout(() => {
      swallow.current = false;
    }, 0);
    if (!drop || now.cancelled) return;
    const { target } = locate(now);
    const source = relocate(nav, now.source);
    const moved = source && target ? moveNav(nav, source, target) : null;
    if (moved && source) onMove(moved, source, false);
  };

  const onEscape = useEffectEvent((event: globalThis.KeyboardEvent) => {
    const now = session.current;
    if (event.key !== "Escape" || !now?.started || now.cancelled) return;
    event.preventDefault();
    event.stopPropagation();
    now.cancelled = true;
    if (now.frame) cancelAnimationFrame(now.frame);
    now.frame = 0;
    setView(null);
  });

  // Sürüklerken Escape bırakır: odak sürüklenen satırda olmayabilir (düğmeye tıklamak her tarayıcıda odaklamaz)
  useEffect(() => {
    if (!active) return;
    const listen = (event: globalThis.KeyboardEvent) => onEscape(event);
    window.addEventListener("keydown", listen, true);
    return () => window.removeEventListener("keydown", listen, true);
  }, [active]);

  // Etiket ilk çizildiğinde imlecin yanına konur; sonrasını hareket işleyicisi yazar
  useLayoutEffect(() => {
    if (active) placeGhost();
  });

  /** Bir satırın ana ögesinin işleyicileri. Menü değiştirilemiyorsa yalnız tıklama ve odak kalır */
  const bind = (source: NavSource, label: string, icon: IconName) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      swallow.current = false;
      if (!enabled || event.button !== 0 || event.pointerType === "touch" || session.current) return;
      session.current = {
        pointer: event.pointerId,
        source,
        id: rowId(source),
        label,
        icon,
        startX: event.clientX,
        startY: event.clientY,
        x: event.clientX,
        y: event.clientY,
        started: false,
        cancelled: false,
        frame: 0,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const now = session.current;
      if (!now || event.pointerId !== now.pointer || now.cancelled) return;
      now.x = event.clientX;
      now.y = event.clientY;
      if (!now.started) {
        if (Math.hypot(now.x - now.startX, now.y - now.startY) < START) return;
        now.started = true;
        window.getSelection()?.removeAllRanges();
        setView({ id: now.id, label: now.label, icon: now.icon, mark: null });
      }
      placeGhost();
      track();
      scrollEdge();
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerId === session.current?.pointer) finish(true);
    },
    onPointerCancel: () => finish(false),
    onLostPointerCapture: () => finish(false),
    onClickCapture: (event: MouseEvent<HTMLElement>) => {
      if (!swallow.current) return;
      swallow.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
    // Bağlantının tarayıcıdaki kendi sürüklemesi (adresi taşımak) işaretçi olaylarını keser
    onDragStart: (event: MouseEvent<HTMLElement>) => event.preventDefault(),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (!event.altKey || event.shiftKey || event.metaKey || event.ctrlKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
      if (!enabled || session.current) return;
      event.preventDefault();
      const from = relocate(nav, source);
      const target = from ? stepTarget(nav, from, event.key === "ArrowUp" ? -1 : 1, canLeave(from)) : null;
      const moved = from && target ? moveNav(nav, from, target) : null;
      if (moved && from) onMove(moved, from, true);
    },
  });

  return { view, ghost, bind };
}

/** Bir satırın ana ögesine yayılan işleyiciler */
export type RowHandlers = ReturnType<ReturnType<typeof useNavDrag>["bind"]>;
