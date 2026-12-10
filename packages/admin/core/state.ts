/*
 * Düzenleyicinin durumu: açık sayfanın belgesi, sayfa ayarları, site teması, üst bilgi ayarları, alt bilginin belgesi,
 * seçim, açık panel ve geri alma geçmişi.
 *
 * Durum yalnız `reduce` ile değişir; `reduce` saf bir fonksiyondur (aynı durum ve eylem hep aynı sonucu verir).
 * Düzenleyicinin kabuğu ve tuval aynı depoya (`createStore`) bağlanır: biri eylem gönderir, ikisi de yeniden çizer.
 *
 * Geri alma belgenin eski hâllerini saklar. Ağaç işlemleri değişmeyen dalları paylaştığı için (./tree.ts) bir adımın
 * maliyeti değişen dal kadardır. Art arda aynı alana yazılanlar tek adımdır: bir cümle yazmak tek "geri al"dır; bir
 * bloğu sürüklemek de (başından sonuna tek hareket) öyle.
 *
 * Arayüzün hâli (`ui`: hangi panel açık, hangi cihaz görünümü, hangi metin yazılıyor) da buradadır, çünkü kabuk ve
 * tuval ikisi de onu bilmek zorundadır: tuvaldeki "Bölümü düzenle" düğmesi kabuktaki paneli açar. Geçmişe girmez.
 *
 * İKİ BELGE
 *
 * Sayfanın belgesi ve sitenin alt bilgisinin belgesi aynı oturumda düzenlenir. Hangisinin düzenlendiğini `part`
 * söyler; düzenlenen belge her zaman `doc`'tur, öteki `aside`'dadır. Böylece belgeyi okuyan ve değiştiren her şey (tuval,
 * paneller, ağaç işlemleri) hangi kipte olduğunu bilmeden çalışır. Kip değişince ikisi yer değiştirir (`part` eylemi).
 * Geçmişteki hâller (`Snapshot`) kipten bağımsızdır: `doc` her zaman sayfanın, `footer` her zaman alt bilginin
 * belgesidir; geri alma o anki kipe göre yerleştirir. Hangi belgenin hangisi olduğunu `pageDoc` ve `footerDoc` söyler.
 */
import type { BlockBox } from "./box";
import { DEFAULT_HEADER, normalizeHeader, sameHeader, type HeaderSettings } from "./header";
import { mergeLook, type BlockLook } from "./look";
import { normalizeMotion, type MotionTrigger } from "./motion";
import type { SavedSection } from "./saved";
import { DEFAULT_THEME, normalizeTheme, sameTheme, type SiteTheme } from "./theme";
import { ROOT, duplicate, find, insert, move, remove, setBoxes, setLook, setMotion, setProps, shift, type Place } from "./tree";
import { EMPTY_DOC, type Block, type ImageValue, type PageDoc, type Props } from "./types";

/** Sayfanın belge dışındaki ayarları: adres, başlık, arama motoru bilgileri */
export interface PageSettings {
  /** Tarayıcı sekmesi ve arama sonucu başlığı */
  title: string;
  /** Sitedeki adres: `/kampanyalar` */
  path: string;
  /** Arama sonucu açıklaması */
  description: string;
  /** Paylaşım görseli; `src` boşsa sitenin varsayılanı */
  image: ImageValue;
  /** Arama motorlarına kapalı */
  noindex: boolean;
  /** Sitenin üst bilgisi bu sayfada çizilmez */
  hideHeader: boolean;
  /** Sitenin alt bilgisi bu sayfada çizilmez */
  hideFooter: boolean;
}

/** Hangi belge düzenleniyor: sayfanın ya da sitenin alt bilgisinin */
export type Part = "page" | "footer";

/** Geri alınabilen her şey. Kipten bağımsızdır: `doc` sayfanın, `footer` alt bilginin belgesidir */
export interface Snapshot {
  doc: PageDoc;
  page: PageSettings;
  /** Site stilleri: bütün siteye uygulanır, sayfayla birlikte kaydedilir */
  theme: SiteTheme;
  /** Üst bilginin ayarları: bütün siteye uygulanır, sayfayla birlikte kaydedilir */
  header: HeaderSettings;
  /** Alt bilginin belgesi: bütün siteye uygulanır, sayfayla birlikte kaydedilir */
  footer: PageDoc;
}

/* ─── Arayüz ─── */

/** Tuvalin genişliği: masaüstü (tam) ya da telefon (dar bir sütun) */
export type Device = "desktop" | "mobile";

export type SectionTab = "design" | "content" | "background" | "colors";
export type BlockTab = "content" | "design" | "motion";

/**
 * Açık panel ya da pencere. Aynı anda biri açıktır.
 *
 *   add-block    "Blok ekle" menüsü: `section` bölümüne eklenir
 *   layers       bölümün katman listesi
 *   section      "Bölümü düzenle" paneli
 *   block        bloğun paneli (içerik, tasarım, animasyon)
 *   layouts      bölümün hazır yerleşimleri
 *   add-section  "Bölüm ekle" penceresi: yeni bölüm kökte `index` sırasına konur
 *   page         sayfa ayarları penceresi
 *   styles       Site Stilleri paneli
 *   header       üst bilginin paneli
 *   save-section bölümü "Kaydedilenler"e kaydetme penceresi
 */
export type Panel =
  | { kind: "add-block"; section: string }
  | { kind: "layers"; section: string }
  | { kind: "section"; id: string; tab?: SectionTab }
  | { kind: "block"; id: string; tab?: BlockTab }
  | { kind: "layouts"; id: string }
  | { kind: "add-section"; index: number }
  | { kind: "page" }
  | { kind: "styles" }
  | { kind: "header" }
  | { kind: "save-section"; id: string };

/** Tuvalde yerinde yazılan metin: hangi bloğun hangi alanı (`data-f`; liste ögesinde `ad.sıra.altalan`) */
export interface TextTarget {
  id: string;
  field: string;
}

export interface EditorUi {
  panel: Panel | null;
  device: Device;
  editing: TextTarget | null;
}

export interface EditorState {
  /** Düzenlenen belge: sayfa kipinde sayfanın, alt bilgi kipinde alt bilginin */
  doc: PageDoc;
  /** Öteki belge: sayfa kipinde alt bilginin, alt bilgi kipinde sayfanın. Tuval onu düzenlenmeden çizer */
  aside: PageDoc;
  part: Part;
  page: PageSettings;
  theme: SiteTheme;
  header: HeaderSettings;
  /** Kaydedilen bölümler ("Bölüm ekle" penceresinin "Kaydedilenler"i). Sunucuda hemen yazılır; geçmişe girmez */
  library: readonly SavedSection[];
  /** Seçili bloğun kimliği */
  selected: string | null;
  /** Üzerinde durulan blok: tuvalde ve katman listesinde birlikte vurgulanır. Geçmişe girmez */
  hovered: string | null;
  ui: EditorUi;
  /** Geri alınabilecek hâller, eskiden yeniye */
  past: readonly Snapshot[];
  /** Yinelenebilecek hâller, yakından uzağa */
  future: readonly Snapshot[];
  /** Sunucudaki hâl. Belgeler, ayarlar ve tema bununla aynı nesnelerse kaydedilecek değişiklik yoktur */
  saved: Snapshot;
  /** Son değişikliğin anahtarı ve anı: aynı anahtarla hemen ardından gelen değişiklik aynı geri alma adımına yazılır */
  last: { key: string; at: number } | null;
}

export type Action =
  | { type: "insert"; block: Block; place: Place }
  /** `box`: bloğun yeni yerindeki kutusu (serbest ızgaraya taşınırken); `null` kutusunu kaldırır */
  | { type: "move"; id: string; place: Place; box?: BlockBox | null }
  | { type: "remove"; id: string }
  /** `ids` kopyanın bloklarına kimlik üretir (./ids.ts `newId`) */
  | { type: "duplicate"; id: string; ids: () => string }
  | { type: "shift"; id: string; by: -1 | 1 }
  /** Birden çok ağaç işlemini tek adımda uygular (bloğu yeni bir bölüme sararak taşımak). `select` verilirse o blok seçilir */
  | { type: "replace"; doc: PageDoc; select?: string }
  /**
   * `at`: eylemin anı (ms). Aynı bloğun aynı alanına `MERGE_MS` içinde yazılanlar tek adımdır. `gesture` bir
   * sürüklemenin kimliğidir (bölümün satır tutamacı): aynı sürüklemenin bütün adımları, ne kadar sürerse sürsün,
   * tek geri alma adımıdır.
   */
  | { type: "props"; id: string; patch: Props; at: number; gesture?: string }
  /**
   * Blokların ızgaradaki yerleri: kimlik → kutu. `gesture` bir sürüklemenin kimliğidir: aynı sürüklemenin bütün
   * adımları, ne kadar sürerse sürsün, tek geri alma adımıdır.
   */
  | { type: "boxes"; boxes: Readonly<Record<string, BlockBox>>; at: number; gesture?: string }
  /** Görünüm ayarları: `patch`'te `undefined` olan ayar kalkar */
  | { type: "look"; id: string; patch: Partial<BlockLook>; at: number }
  /** Bloğun bütün animasyonları; boş liste hepsini kaldırır */
  | { type: "motion"; id: string; motion: readonly MotionTrigger[]; at: number }
  | { type: "page"; patch: Partial<PageSettings>; at: number }
  /** Site stilleri: `theme` temanın yeni hâlinin tamamıdır. `key` aynı ayarın art arda değişimini tek adımda toplar */
  | { type: "theme"; theme: SiteTheme; key: string; at: number }
  /** Üst bilginin ayarları: `header` yeni hâlin tamamıdır. `key` aynı ayarın art arda değişimini tek adımda toplar */
  | { type: "header"; header: HeaderSettings; key: string; at: number }
  /** Düzenlenen belgeyi değiştirir (sayfa ↔ alt bilgi): seçim, panel ve yazma kapanır */
  | { type: "part"; part: Part }
  /** Kaydedilen bölümlerin yeni listesi (sunucunun cevabı) */
  | { type: "library"; items: readonly SavedSection[] }
  | { type: "select"; id: string | null }
  | { type: "hover"; id: string | null }
  /** Paneli açar; `null` kapatır */
  | { type: "panel"; panel: Panel | null }
  | { type: "device"; device: Device }
  /** Yerinde yazmaya başlar; `null` bitirir */
  | { type: "edit"; target: TextTarget | null }
  | { type: "undo" }
  | { type: "redo" }
  /** Kayıt başarılı: gönderilen hâl artık sunucudaki hâldir. Kayıt sürerken yapılan değişiklikler kaydedilmemiş kalır */
  | { type: "saved"; snapshot: Snapshot };

/** Geçmişte tutulan en çok adım */
export const HISTORY = 100;

/** Aynı alana art arda yazılanların tek adım sayıldığı süre */
export const MERGE_MS = 1000;

export interface InitialParts {
  theme?: SiteTheme;
  header?: HeaderSettings;
  /** Alt bilginin belgesi; verilmezse boş */
  footer?: PageDoc;
  library?: readonly SavedSection[];
}

/** Düzenleyicinin ilk hâli: sayfa kipinde, hiçbir şey seçili değil */
export const initialState = (doc: PageDoc, page: PageSettings, theme: SiteTheme = DEFAULT_THEME, parts: Omit<InitialParts, "theme"> = {}): EditorState => {
  const header = parts.header ?? DEFAULT_HEADER;
  const footer = parts.footer ?? EMPTY_DOC;
  return {
    doc,
    aside: footer,
    part: "page",
    page,
    theme,
    header,
    library: parts.library ?? [],
    selected: null,
    hovered: null,
    ui: { panel: null, device: "desktop", editing: null },
    past: [],
    future: [],
    saved: { doc, page, theme, header, footer },
    last: null,
  };
};

/** Sayfanın belgesi, hangi kipte olunursa olunsun */
export const pageDoc = (state: Pick<EditorState, "doc" | "aside" | "part">): PageDoc => (state.part === "page" ? state.doc : state.aside);

/** Alt bilginin belgesi, hangi kipte olunursa olunsun */
export const footerDoc = (state: Pick<EditorState, "doc" | "aside" | "part">): PageDoc => (state.part === "footer" ? state.doc : state.aside);

/** Durumun kipten bağımsız hâli: geçmişe ve "kaydedildi"ye giden */
export const snapshotOf = (state: EditorState): Snapshot => ({ doc: pageDoc(state), page: state.page, theme: state.theme, header: state.header, footer: footerDoc(state) });

/** Sayfada (belge ya da ayarlar) kaydedilecek değişiklik var mı */
export const isPageDirty = (state: EditorState): boolean => pageDoc(state) !== state.saved.doc || state.page !== state.saved.page;

/** Site stillerinde kaydedilecek değişiklik var mı */
export const isThemeDirty = (state: EditorState): boolean => state.theme !== state.saved.theme;

/** Üst bilginin ayarlarında kaydedilecek değişiklik var mı */
export const isHeaderDirty = (state: EditorState): boolean => state.header !== state.saved.header;

/** Alt bilginin belgesinde kaydedilecek değişiklik var mı */
export const isFooterDirty = (state: EditorState): boolean => footerDoc(state) !== state.saved.footer;

/** Kaydedilecek değişiklik var mı */
export const isDirty = (state: EditorState): boolean => isPageDirty(state) || isThemeDirty(state) || isHeaderDirty(state) || isFooterDirty(state);

export const canUndo = (state: EditorState): boolean => state.past.length > 0;
export const canRedo = (state: EditorState): boolean => state.future.length > 0;

/** Seçim, belgede artık olmayan bir bloğu göstermez */
const alive = (doc: PageDoc, id: string | null): string | null => (id !== null && find(doc, id) ? id : null);

/** Panelin gösterdiği blok; bloğa bağlı olmayan panelde `null` */
const panelBlock = (panel: Panel): string | null => {
  switch (panel.kind) {
    case "add-block":
    case "layers":
      return panel.section;
    case "section":
    case "block":
    case "layouts":
    case "save-section":
      return panel.id;
    default:
      return null;
  }
};

/** Belge değişince arayüz: bloğu artık olmayan panel kapanır, bloğu artık olmayan yazma biter */
const settle = (doc: PageDoc, ui: EditorUi): EditorUi => {
  const target = ui.panel ? panelBlock(ui.panel) : null;
  const panel = target !== null && !find(doc, target) ? null : ui.panel;
  const editing = ui.editing && !find(doc, ui.editing.id) ? null : ui.editing;
  return panel === ui.panel && editing === ui.editing ? ui : { ...ui, panel, editing };
};

interface Merge {
  key: string;
  at: number;
  /** Süre gözetilmez: aynı anahtarın bütün değişiklikleri tek adımdır (bir sürükleme) */
  hold?: boolean;
}

/** Değişen parçalar. `doc` düzenlenen belgedir (kipe göre sayfanın ya da alt bilginin) */
interface Change {
  doc?: PageDoc;
  page?: PageSettings;
  theme?: SiteTheme;
  header?: HeaderSettings;
}

/**
 * Yeni bir hâle geçer. Hiçbir şey değişmediyse durum aynı nesne olarak döner. `merge` verilirse ve bir önceki
 * değişiklik aynı anahtarla az önce yapıldıysa geçmişe yeni adım eklenmez: adım, ilk değişiklikten önceki hâlde kalır.
 */
const commit = (state: EditorState, next: Change, merge?: Merge): EditorState => {
  const doc = next.doc ?? state.doc;
  const page = next.page ?? state.page;
  const theme = next.theme ?? state.theme;
  const header = next.header ?? state.header;
  if (doc === state.doc && page === state.page && theme === state.theme && header === state.header) return state;
  const merged = merge !== undefined && state.last !== null && state.last.key === merge.key && merge.at >= state.last.at && (merge.hold === true || merge.at - state.last.at < MERGE_MS);
  return {
    ...state,
    doc,
    page,
    theme,
    header,
    selected: alive(doc, state.selected),
    hovered: alive(doc, state.hovered),
    ui: settle(doc, state.ui),
    past: merged ? state.past : [...state.past.slice(-(HISTORY - 1)), snapshotOf(state)],
    future: [],
    last: merge ? { key: merge.key, at: merge.at } : null,
  };
};

/** Geçmişten bir hâle döner, o anki kipte: düzenlenen belge kipin belgesidir */
const restore = (state: EditorState, snapshot: Snapshot, past: readonly Snapshot[], future: readonly Snapshot[]): EditorState => {
  const doc = state.part === "page" ? snapshot.doc : snapshot.footer;
  return {
    ...state,
    doc,
    aside: state.part === "page" ? snapshot.footer : snapshot.doc,
    page: snapshot.page,
    theme: snapshot.theme,
    header: snapshot.header,
    selected: alive(doc, state.selected),
    hovered: null,
    ui: settle(doc, { ...state.ui, editing: null }),
    past,
    future,
    last: null,
  };
};

export const reduce = (state: EditorState, action: Action): EditorState => {
  switch (action.type) {
    case "insert": {
      const next = commit(state, { doc: insert(state.doc, action.block, action.place) });
      if (next === state) return state;
      // Eklenen blok seçilir; "Blok ekle" menüsü işini bitirmiştir
      return { ...next, selected: action.block.id, ui: next.ui.panel?.kind === "add-block" || next.ui.panel?.kind === "add-section" ? { ...next.ui, panel: null } : next.ui };
    }
    case "move":
      return commit(state, { doc: move(state.doc, action.id, action.place, action.box) });
    case "remove":
      return commit(state, { doc: remove(state.doc, action.id) });
    case "duplicate": {
      const result = duplicate(state.doc, action.id, action.ids);
      const next = commit(state, { doc: result.doc });
      return next === state ? state : { ...next, selected: result.id };
    }
    case "shift":
      return commit(state, { doc: shift(state.doc, action.id, action.by) });
    case "replace": {
      const next = commit(state, { doc: action.doc });
      return next === state || action.select === undefined ? next : { ...next, selected: alive(next.doc, action.select) };
    }
    case "props": {
      const key = action.gesture ? `props:${action.gesture}` : `props:${action.id}:${Object.keys(action.patch).sort().join(",")}`;
      return commit(state, { doc: setProps(state.doc, action.id, action.patch) }, { key, at: action.at, hold: action.gesture !== undefined });
    }
    case "boxes": {
      const key = action.gesture ? `boxes:${action.gesture}` : `boxes:${Object.keys(action.boxes).sort().join(",")}`;
      return commit(state, { doc: setBoxes(state.doc, action.boxes) }, { key, at: action.at, hold: action.gesture !== undefined });
    }
    case "look": {
      const found = find(state.doc, action.id);
      if (!found) return state;
      const look = mergeLook(found.block.look, action.patch, found.place.parent === ROOT);
      return commit(state, { doc: setLook(state.doc, action.id, look) }, { key: `look:${action.id}:${Object.keys(action.patch).sort().join(",")}`, at: action.at });
    }
    case "motion":
      return commit(state, { doc: setMotion(state.doc, action.id, normalizeMotion(action.motion)) }, { key: `motion:${action.id}`, at: action.at });
    case "page": {
      const names = (Object.keys(action.patch) as (keyof PageSettings)[]).filter((name) => !Object.is(state.page[name], action.patch[name]));
      if (!names.length) return state;
      return commit(state, { page: { ...state.page, ...action.patch } }, { key: `page:${names.sort().join(",")}`, at: action.at });
    }
    case "theme": {
      const theme = normalizeTheme(action.theme);
      if (sameTheme(theme, state.theme)) return state;
      // Kaydedilmiş hâline dönen tema, kaydedilmiş nesnenin kendisi olur: "kaydedilecek değişiklik yok"
      return commit(state, { theme: sameTheme(theme, state.saved.theme) ? state.saved.theme : theme }, { key: `theme:${action.key}`, at: action.at });
    }
    case "header": {
      const header = normalizeHeader(action.header);
      if (sameHeader(header, state.header)) return state;
      return commit(state, { header: sameHeader(header, state.saved.header) ? state.saved.header : header }, { key: `header:${action.key}`, at: action.at });
    }
    case "part": {
      if (action.part === state.part) return state;
      return {
        ...state,
        part: action.part,
        doc: state.aside,
        aside: state.doc,
        selected: null,
        hovered: null,
        ui: { ...state.ui, panel: null, editing: null },
        last: null,
      };
    }
    case "library":
      return { ...state, library: action.items };
    case "select": {
      const id = alive(state.doc, action.id);
      if (id === state.selected) return state;
      // Başka bir blok seçilince öncekinin paneli ve yazması kapanır. Seçim değişince yazma birleştirmesi de biter
      const panel = state.ui.panel?.kind === "block" && state.ui.panel.id !== id ? null : state.ui.panel;
      const editing = state.ui.editing && state.ui.editing.id !== id ? null : state.ui.editing;
      const ui = panel === state.ui.panel && editing === state.ui.editing ? state.ui : { ...state.ui, panel, editing };
      return { ...state, selected: id, ui, last: null };
    }
    case "hover": {
      const id = alive(state.doc, action.id);
      return id === state.hovered ? state : { ...state, hovered: id };
    }
    case "panel": {
      const target = action.panel ? panelBlock(action.panel) : null;
      const panel = target !== null && !find(state.doc, target) ? null : action.panel;
      if (panel === state.ui.panel) return state;
      return { ...state, ui: { ...state.ui, panel } };
    }
    case "device":
      return action.device === state.ui.device ? state : { ...state, ui: { ...state.ui, device: action.device } };
    case "edit": {
      const target = action.target && find(state.doc, action.target.id) ? action.target : null;
      if (target === state.ui.editing || (target && state.ui.editing && target.id === state.ui.editing.id && target.field === state.ui.editing.field)) return state;
      return { ...state, selected: target ? target.id : state.selected, ui: { ...state.ui, editing: target }, last: null };
    }
    case "undo": {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      return restore(state, previous, state.past.slice(0, -1), [snapshotOf(state), ...state.future]);
    }
    case "redo": {
      const [following, ...rest] = state.future;
      if (!following) return state;
      return restore(state, following, [...state.past, snapshotOf(state)], rest);
    }
    case "saved":
      return { ...state, saved: action.snapshot, last: null };
  }
};

/* ─── Depo ─── */

export interface Store<S, A> {
  getState(): S;
  dispatch(action: A): void;
  /** Durum her değiştiğinde `listener` çağrılır; dönen fonksiyon aboneliği bitirir */
  subscribe(listener: () => void): () => void;
}

/**
 * En küçük depo. Dinleyicilerden biri hata fırlatırsa abonelikten çıkarılır ve ötekiler çağrılmaya devam eder:
 * tuvalin çerçevesi yeniden yüklendiğinde eski belgeden kalan dinleyici artık çalışamaz.
 */
export const createStore = <S, A>(reducer: (state: S, action: A) => S, initial: S): Store<S, A> => {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    dispatch: (action) => {
      const next = reducer(state, action);
      if (next === state) return;
      state = next;
      for (const listener of [...listeners]) {
        try {
          listener();
        } catch {
          listeners.delete(listener);
        }
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
};
