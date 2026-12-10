/*
 * Tuvalin üstündeki arayüzün bir karesi: hangi bölümün araçları görünür, hangi bloğun çerçevesi nerede, sürüklenen
 * şey neyi gösteriyor. Her karede sayfanın gerçek dikdörtgenlerinden yeniden ölçülür (./Interaction.tsx): blok
 * kaydırmayla, yeniden çizimle ya da geç yüklenen bir görselle yer değiştirse de çerçeve onu izler. Bir önceki kareyle
 * aynıysa yeniden çizilmez (`same`).
 *
 * Hangi bölüm etkin: imlecin üzerindeki bloğun bölümü; imleç bir bloğun üstünde değilse açık panelin bölümü (blok
 * ekle, katmanlar, bölüm, yerleşimler); o da yoksa seçili bloğun bölümü. Sürüklerken ve yerinde yazarken hiçbiri.
 * Seçili blok (bölümün kendisi değil) etkin bölümün içindeyse bölüm sade görünür: yalnız çerçevesi ve katmanlar
 * düğmesi; bölüm ekleme, blok ekleme, bölümün kartı ve satır tutamacı blok seçimi kalkınca ya da başka bir bölüme
 * gelince döner. Bölümün ya da içindeki bir bloğun paneli açıkken (bölüm, yerleşimler, blok, blok menüsü) bölümün
 * hiçbir düğmesi çizilmez, bloğun araç çubuğu da: panel onların yerinde durur, kapanınca dönerler.
 */
import { BLOCKS } from "@site/blocks";
import type { EditorState } from "../../core/state";
import { ROOT, find, sectionOf } from "../../core/tree";
import type { Box } from "../bridge";
import { boxOf } from "./dom";
import type { Dragging } from "./gesture";
import { gridLines, ownGrid, readGrid, slotElement, type GridLines } from "./grid";
import { blockElement, type Target } from "./locate";

/** Sitenin üst ve alt bilgisi: sayfaya ait değildir, kabuk site ayarlarına götürür */
/** Tuvalde düzenlenmeyen parça: üst bilgi, alt bilgi ya da (alt bilgi düzenlenirken) sayfa */
export type SitePart = "header" | "footer" | "page";

/**
 * Etkin bölümün araçları: `full` hepsi; `compact` içindeki bir blok seçili, yalnız çerçeve ve katmanlar düğmesi;
 * `none` bölümün (ya da içindeki bir bloğun) paneli açık, yalnız çerçeve
 */
export type SectionTools = "full" | "compact" | "none";

export interface Frame {
  /** Görünüm alanı (kaydırma çubuğu hariç) */
  width: number;
  height: number;
  /** Etkin bölüm ve hangi araçlarının görüneceği */
  section: { id: string; box: Box; tools: SectionTools } | null;
  /** Satır sayısı tutamacının ızgarası: etkin serbest bölümde (yalnız masaüstünde) ve satır sürüklenirken */
  rows: { id: string; grid: Box } | null;
  /**
   * Seçili blok (bölüm değil) ya da yerinde yazılan blok; `field`: "Yaz" düğmesinin yazdığı metin (`fieldOf`);
   * `quiet`: bloğun paneli açık, araç çubuğu çizilmez
   */
  focus: { id: string; box: Box; field: string | null; quiet: boolean } | null;
  /** Üzerine gelinen blok (bölüm değil, seçili değil) ve türünün adı */
  hover: { box: Box; label: string } | null;
  /** İmlecin üzerindeki üst ya da alt bilgi */
  site: { part: SitePart; box: Box } | null;
  /** Sürükleme sürüyor: hangisi */
  drag: Dragging["kind"] | null;
  /** Izgarada taşırken, boyutlandırırken ve satır sayısını değiştirirken çizilen ızgara */
  lines: GridLines | null;
  /** Bırakma yeri */
  drop: { kind: Target["kind"]; box: Box; wrap: boolean } | null;
  /** Tuvalde taşınan bloğun imlecin yanındaki adı */
  chip: string | null;
}

export const NO_FRAME: Frame = { width: 0, height: 0, section: null, rows: null, focus: null, hover: null, site: null, drag: null, lines: null, drop: null, chip: null };

/** İki düz veri (sayı, metin, dizi, nesne) aynı mı */
export const same = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => same(left[key], right[key]));
};

/** Etkin bölüm (yukarıdaki sıra) */
const activeSection = (state: EditorState): string | null => {
  const { doc, hovered, selected, ui } = state;
  const hoveredSection = hovered ? sectionOf(doc, hovered) : null;
  if (hoveredSection) return hoveredSection.id;
  const panel = ui.panel;
  const shown = panel?.kind === "add-block" || panel?.kind === "layers" ? panel.section : panel?.kind === "section" || panel?.kind === "layouts" ? panel.id : null;
  const panelSection = shown ? sectionOf(doc, shown) : null;
  if (panelSection) return panelSection.id;
  return selected ? (sectionOf(doc, selected)?.id ?? null) : null;
};

/**
 * "Yaz" düğmesinin metni: bloğun asıl metni (`data-f-main`) varsa o; yoksa bloğun çizilen (yer kaplayan) ilk
 * yazılabilir metni. Bir `data-f` en yakın `data-b` atasınındır: iç içe bir bloğun metni seçilmez
 */
const fieldOf = (element: HTMLElement): string | null => {
  const marked = [...(element.matches("[data-f]") ? [element] : []), ...element.querySelectorAll<HTMLElement>("[data-f]")].filter(
    (candidate) => candidate.closest("[data-b]") === element && candidate.dataset.f,
  );
  const main = marked.find((candidate) => candidate.hasAttribute("data-f-main"));
  return (main ?? marked.find((candidate) => boxOf(candidate) !== null))?.dataset.f ?? null;
};

/**
 * Üst ya da alt bilginin görünen dikdörtgeni. Tuvalin sarmalayıcısı (`display: contents`) yer kaplamaz: yer kaplayan
 * çocuklarının birleşimidir (adres şeridi ile yapışkan üst bilgi birlikte), görünüm alanıyla kırpılır. Görünmüyorsa `null`
 */
export const siteBox = (part: SitePart): Box | null => {
  const wrap = document.querySelector(`[data-pfb-site="${part}"]`);
  if (!wrap) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const child of wrap.children) {
    const box = boxOf(child);
    if (!box || box.width === 0 || box.height === 0) continue;
    left = Math.min(left, box.left);
    top = Math.min(top, box.top);
    right = Math.max(right, box.left + box.width);
    bottom = Math.max(bottom, box.top + box.height);
  }
  top = Math.max(top, 0);
  bottom = Math.min(bottom, document.documentElement.clientHeight);
  return right > left && bottom > top ? { left, top, width: right - left, height: bottom - top } : null;
};

/** Sürüklerken ızgarası çizilen yuva: satır sayısında bölümün ızgarası, taşırken ve boyutlandırırken bloğunki */
const gridOf = (drag: Dragging): HTMLElement | null => {
  if (drag.kind === "rows") return ownGrid(drag.id);
  const source = drag.kind === "resize" ? drag.source : drag.kind === "move" && drag.inGrid ? drag.source : null;
  return source ? slotElement(source.parent, source.slot) : null;
};

const isRoot = (state: EditorState, id: string): boolean => find(state.doc, id)?.place.parent === ROOT;

export const measure = (state: EditorState, drag: Dragging | null, site: SitePart | null): Frame => {
  const html = document.documentElement;
  const { doc, ui, selected, hovered } = state;
  const editing = ui.editing;

  const active = drag || editing ? null : activeSection(state);
  const sectionBox = active ? boxOf(blockElement(active)) : null;
  const compact = selected !== null && !isRoot(state, selected) && sectionOf(doc, selected)?.id === active;
  // Paneli açık bölüm: panel düğmelerin yerinde durur
  const panel = ui.panel;
  const panelBlock = panel?.kind === "section" || panel?.kind === "layouts" || panel?.kind === "block" ? panel.id : panel?.kind === "add-block" ? panel.section : null;
  const busy = panelBlock ? (sectionOf(doc, panelBlock)?.id ?? null) : null;
  const tools: SectionTools = active !== null && active === busy ? "none" : compact ? "compact" : "full";
  const section = active && sectionBox ? { id: active, box: sectionBox, tools } : null;
  const rowsId = drag?.kind === "rows" ? drag.id : section && tools === "full" && ui.device === "desktop" && find(doc, section.id)?.block.type === "free" ? section.id : null;
  const rowsGrid = rowsId ? boxOf(ownGrid(rowsId)) : null;

  // Taşınan ya da boyutlanan blok çerçevesini korur; başka yere götürülen blokta çerçeve yoktur
  let focusId: string | null = null;
  if (editing) focusId = editing.id;
  else if (drag?.kind === "resize") focusId = drag.id;
  else if (drag?.kind === "move") focusId = drag.inGrid ? drag.dragged.moving : null;
  else if (!drag && selected && !isRoot(state, selected)) focusId = selected;
  const focusElement = focusId ? blockElement(focusId) : null;
  const focusBox = boxOf(focusElement);
  const quiet = panel?.kind === "block" && panel.id === focusId;
  const focus = focusId && focusElement && focusBox ? { id: focusId, box: focusBox, field: drag || editing ? null : fieldOf(focusElement), quiet } : null;

  const hoverBox = !drag && !editing && hovered && hovered !== selected && !isRoot(state, hovered) ? boxOf(blockElement(hovered)) : null;
  const hoverType = hoverBox && hovered ? find(doc, hovered)?.block.type : undefined;
  const hover = hoverBox ? { box: hoverBox, label: (hoverType ? BLOCKS.get(hoverType)?.label : undefined) ?? "" } : null;
  const siteRect = !drag && site ? siteBox(site) : null;

  let lines: GridLines | null = null;
  let drop: Frame["drop"] = null;
  let chip: string | null = null;
  if (drag) {
    const grid = gridOf(drag);
    if (grid) lines = gridLines(readGrid(grid));
    const target = drag.kind === "palette" || (drag.kind === "move" && !drag.inGrid) ? drag.target : null;
    if (target) drop = { kind: target.kind, box: target.box, wrap: target.wrap };
    if (drag.kind === "move" && !drag.inGrid) chip = drag.dragged.label;
  }

  return {
    width: html.clientWidth,
    height: html.clientHeight,
    section,
    rows: rowsId && rowsGrid ? { id: rowsId, grid: rowsGrid } : null,
    focus,
    hover,
    site: site && siteRect ? { part: site, box: siteRect } : null,
    drag: drag?.kind ?? null,
    lines,
    drop,
    chip,
  };
};
