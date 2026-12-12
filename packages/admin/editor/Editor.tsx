"use client";

/*
 * Sayfa düzenleyicisinin kabuğu: üst çubuk, tuvalin çerçevesi, yüzen paneller ve pencereler, Site Stilleri sütunu.
 *
 * Depoyu ve köprüyü kurar (../core/state.ts, ./bridge.ts), tuvali (/admin/canvas) bir çerçevede açar. Sayfayı ve site
 * stillerini kaydeden burasıdır (../actions/pageActions.ts): tek "Kaydet" ikisini birlikte gönderir, hangisi
 * kaydedildiyse o "kaydedilmiş" sayılır. Kayıt sürerken yapılan değişiklikler kaydedilmemiş kalır.
 *
 * Tuval hiçbir zaman ölçeklenmez: masaüstünde sahneyi doldurur, telefonda ortada 428 piksellik bir sütundur, Site
 * Stilleri açıkken kenarlı bir kart olur ve stiller sağdaki sütunda durur (./shell/shell.css).
 */
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { savePage, saveTheme, type SavePageAnswer, type ThemeAnswer } from "../actions/pageActions";
import { saveChrome, type ChromeAnswer } from "../actions/siteActions";
import { siteData } from "@site/data";
import type { HeaderSettings } from "../core/header";
import { normalizePath } from "../core/page";
import type { SavedSection } from "../core/saved";
import { createStore, initialState, isDirty, isFooterDirty, isHeaderDirty, isPageDirty, isThemeDirty, reduce, snapshotOf, type PageSettings } from "../core/state";
import type { SiteTheme } from "../core/theme";
import type { PageDoc } from "../core/types";
import { defaultFooter } from "../pages/footer";
import { createBridge, type Command } from "./bridge";
import type { EditorEnv, OpenPage, Shell } from "./env";
import { PanelHost } from "./shell/PanelHost";
import { SiteStyles } from "./shell/SiteStyles";
import { TopBar } from "./shell/TopBar";
import { Notice, cx } from "./shell/ui";
import { handleKey } from "./shortcuts";
import { useStore } from "./useStore";
import "./shell/shell.css";
import { UI_LANG } from "./lang";
import { texts } from "../i18n";

const T = texts({
  tr: {
    trial: "Deneme modu: sayfalar bu projede henüz açık değil ya da rolünüz göremiyor. Düzenleyiciyi deneyebilirsiniz, değişiklikler kaydedilmez.",
    offline: "Sunucuya ulaşılamadı. Bağlantınızı denetleyip yeniden deneyin.",
    dropped: (count: number) => `${count} blok artık kodda yok; kaydedince belgeden atılır.`,
    alreadyPublished: "Sayfa zaten yayında; yeni bir değişiklik yok.",
    nothingToSave: "Kaydedilecek bir değişiklik yok.",
    noSave: "Rolünüz bu sayfayı kaydetmeye izin vermiyor.",
    noPublish: "Rolünüz sayfa yayınlamaya izin vermiyor.",
    noStyles: "Rolünüz site stillerini kaydetmeye izin vermiyor.",
    noChrome: "Rolünüz üst ve alt bilgiyi kaydetmeye izin vermiyor.",
    published: "Yayınlandı. Site birkaç saniye içinde güncellenir.",
    drafted: "Taslak kaydedildi. Sitede görünmesi için yayınlayın.",
    pageFailed: (error: string) => `Sayfa kaydedilemedi: ${error}`,
    stylesSaved: "Site stilleri kaydedildi.",
    stylesFailed: (error: string) => `Site stilleri kaydedilemedi: ${error}`,
    chromeSaved: (header: boolean, footer: boolean) => `${header && footer ? "Üst ve alt bilgi" : header ? "Üst bilgi" : "Alt bilgi"} kaydedildi; bütün sayfalarda görünür.`,
    chromeFailed: (header: boolean, footer: boolean, error: string) =>
      `${header && footer ? "Üst ve alt bilgi" : header ? "Üst bilgi" : "Alt bilgi"} kaydedilemedi: ${error}`,
    canvas: "Sayfa tuvali",
    styles: "Site stilleri",
  },
  en: {
    trial: "Demo mode: pages aren't enabled in this project yet, or your role can't see them. You can try the editor, but changes won't be saved.",
    offline: "Couldn't reach the server. Check your connection and try again.",
    dropped: (count: number) =>
      count === 1 ? "1 block no longer exists in the code; it will be removed from the page when you save." : `${count} blocks no longer exist in the code; they will be removed from the page when you save.`,
    alreadyPublished: "The page is already published; there are no new changes.",
    nothingToSave: "There are no changes to save.",
    noSave: "Your role doesn't allow saving this page.",
    noPublish: "Your role doesn't allow publishing pages.",
    noStyles: "Your role doesn't allow saving site styles.",
    noChrome: "Your role doesn't allow saving the header and footer.",
    published: "Published. The site will update in a few seconds.",
    drafted: "Draft saved. Publish it to show it on the site.",
    pageFailed: (error: string) => `Couldn't save the page: ${error}`,
    stylesSaved: "Site styles saved.",
    stylesFailed: (error: string) => `Couldn't save site styles: ${error}`,
    chromeSaved: (header: boolean, footer: boolean) =>
      header && footer ? "Header and footer saved; they appear on every page." : `${header ? "Header" : "Footer"} saved; it appears on every page.`,
    chromeFailed: (header: boolean, footer: boolean, error: string) => `Couldn't save the ${header && footer ? "header and footer" : header ? "header" : "footer"}: ${error}`,
    canvas: "Page canvas",
    styles: "Site styles",
  },
});

export interface EditorProps {
  /** Sayfanın belgesi, taslak hâliyle */
  doc: PageDoc;
  /** Sayfa ayarları, taslak hâliyle */
  page: PageSettings;
  /** Sitenin kayıtlı stilleri */
  theme: SiteTheme;
  /** Üst bilginin kayıtlı ayarları */
  header: HeaderSettings;
  /** Alt bilginin kayıtlı belgesi; hiç kaydedilmediyse `null` (koddaki alt bilgi) */
  footer: PageDoc | null;
  /** Kaydedilen bölümler ("Bölüm ekle" › Kaydedilenler) */
  library: readonly SavedSection[];
  /** Açık sayfanın kaydı: adresi, durumu */
  open: OpenPage;
  env: EditorEnv;
  /** Açılışta açık panel: Sayfalar ekranındaki fırça düğmesi düzenleyiciyi Site Stilleri açık başlatır */
  panel?: "styles" | "header";
  /** Tuvalin adresi; verilmezse /admin/canvas (deneme rotaları kendi tuvalini verir) */
  canvas?: string;
  /** Sayfalar ekranının adresi ("Çık" oraya döner); verilmezse /admin/pages (deneme rotası kendi ekranını verir) */
  pages?: string;
}

interface Toast {
  /** Aynı konudaki yeni ileti eskisinin yerine geçer: "save", "start-trial"… */
  topic: string;
  kind: "ok" | "error" | "info";
  text: string;
  /** Kendiliğinden kaybolma süresi (ms); verilmezse kişi kapatana dek kalır */
  ttl?: number;
}

/** Açılışta gösterilen iletiler: deneme modu, kayıttan atılan bloklar */
const startNotices = (env: EditorEnv, open: OpenPage): Toast[] => [
  ...(env.available ? [] : [{ topic: "start-trial", kind: "info" as const, text: T.trial }]),
  ...(open.dropped > 0 ? [{ topic: "start-dropped", kind: "info" as const, text: T.dropped(open.dropped) }] : []),
];

/** Sayfanın düzenleyicideki sorgusu: yerleşik sayfa adresiyle, düzenleyiciyle kurulan sayfa kaydıyla anılır */
const addressOf = (open: OpenPage): { name: "path" | "id"; value: string } =>
  open.builtin !== null || open.recordId === null ? { name: "path", value: open.path } : { name: "id", value: open.recordId };

/** Kendiliğinden kaybolan ileti; hata ve bilgi kişi kapatana dek kalır */
function ToastView({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (toast.ttl === undefined) return;
    const timer = window.setTimeout(() => close(), toast.ttl);
    return () => window.clearTimeout(timer);
  }, [toast]);
  return (
    <div className="pfh-toast">
      <Notice kind={toast.kind} onClose={onClose}>
        {toast.text}
      </Notice>
    </div>
  );
}

export function Editor({ doc, page, theme, header, footer, library, open: opened, env, panel, canvas = "/admin/canvas", pages = "/admin/pages" }: EditorProps) {
  const router = useRouter();
  const frame = useRef<HTMLIFrameElement>(null);
  const [shell] = useState<Shell>(() => {
    const store = createStore(reduce, initialState(doc, page, theme, { header, footer: footer ?? defaultFooter(), library }));
    // Sayfalar ekranındaki fırça: düzenleyici Site Stilleri açık başlar (stilleri kaydedemeyen rolde açılmaz)
    if (panel === "styles" && env.styles) store.dispatch({ type: "panel", panel: { kind: "styles" } });
    // Panelin ana sayfasındaki "Üst bilgiyi kişiselleştirin": düzenleyici üst bilginin paneli açık başlar
    if (panel === "header") store.dispatch({ type: "panel", panel: { kind: "header" } });
    return {
      bridge: createBridge(store, env.links),
      env,
      data: siteData(env.source),
      frame: () => {
        const rect = frame.current?.getBoundingClientRect();
        return rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null;
      },
    };
  });
  const { bridge } = shell;
  const { store } = bridge;
  const [open, setOpen] = useState(opened);
  const [busy, setBusy] = useState<"save" | "publish" | null>(null);
  const [notices, setNotices] = useState<Toast[]>(() => startNotices(env, opened));
  /** Kayıt sürüyor: ikinci bir kayıt (art arda ⌘S) başlamaz */
  const flight = useRef(false);
  const device = useStore(store, (state) => state.ui.device);
  const styles = useStore(store, (state) => state.ui.panel?.kind === "styles");

  const notify = (toast: Toast) => setNotices((list) => [...list.filter((entry) => entry.topic !== toast.topic), toast]);
  const dismiss = (topic: string) => setNotices((list) => list.filter((entry) => entry.topic !== topic));

  /** Rol sayfayı yazabiliyor mu: kaydı olmayan yerleşik sayfanın ilk kaydı yeni kayıttır */
  const mayWrite = env.available && (open.recordId ? env.rights.update : env.rights.create);
  /** Taslaklı koleksiyonda yayınlamak ayrı bir izindir; taslaksızda her kayıt zaten yayındadır */
  const mayPublish = mayWrite && (!env.drafts || env.rights.publish);

  /** Adres çubuğu açık sayfayı göstersin: düzenleyiciyle kurulan sayfa kimliğini ilk kayıtta alır */
  const readdress = (next: OpenPage) => {
    const query = new URLSearchParams(window.location.search);
    const want = addressOf(next);
    const other = want.name === "path" ? "id" : "path";
    const now = want.name === "path" ? normalizePath(query.get("path") ?? "/") : query.get("id");
    if (now === want.value && !query.has(other)) return;
    query.set(want.name, want.value);
    query.delete(other);
    router.replace(`${window.location.pathname}?${query.toString()}`, { scroll: false });
  };

  /**
   * Kaydeder: sayfayı (değiştiyse ya da yayınlanacaksa) ve site stillerini (değiştiyse) birlikte. Biri başarısız olursa
   * öteki yine kaydedilir; başarısız olan kaydedilmemiş kalır. Her şey kaydedildiyse (ya da kaydedilecek bir şey
   * yoksa) `true`.
   */
  const save = async (publish: boolean): Promise<boolean> => {
    if (flight.current) return false;
    // Adres yazıldığı gibi değil, kurala uyan hâliyle kaydedilir ("/kampanyalar/" → "/kampanyalar")
    if (open.builtin === null) {
      const typed = store.getState().page.path;
      const clean = normalizePath(typed);
      if (clean !== null && clean !== typed) store.dispatch({ type: "page", patch: { path: clean }, at: Date.now() });
    }
    const state = store.getState();
    const pagePart = isPageDirty(state) || (publish && open.status !== "published");
    const themePart = isThemeDirty(state);
    const headerPart = isHeaderDirty(state);
    const footerPart = isFooterDirty(state);
    if (!pagePart && !themePart && !headerPart && !footerPart) {
      notify({ topic: "save", kind: "info", text: publish ? T.alreadyPublished : T.nothingToSave, ttl: 2500 });
      return true;
    }

    const problems: string[] = [];
    let sendPage = pagePart;
    if (pagePart) {
      const why = !env.available ? T.trial : !mayWrite ? T.noSave : publish && !mayPublish ? T.noPublish : null;
      if (why) {
        problems.push(why);
        sendPage = false;
      }
    }
    const sendTheme = themePart && env.styles;
    if (themePart && !env.styles) problems.push(T.noStyles);
    // Üst ve alt bilgi sitenin ayarlarındadır: site stilleriyle aynı izin
    const sendChrome = (headerPart || footerPart) && env.styles;
    if ((headerPart || footerPart) && !env.styles) problems.push(T.noChrome);
    if (!sendPage && !sendTheme && !sendChrome) {
      notify({ topic: "save", kind: "error", text: problems.join(" ") });
      return false;
    }

    // Gönderilen hâl: kayıt sürerken yapılan değişiklikler bundan sonra gelir ve kaydedilmemiş kalır
    const sent = snapshotOf(state);
    flight.current = true;
    setBusy(publish ? "publish" : "save");
    dismiss("save");
    try {
      const [pageAnswer, themeAnswer, chromeAnswer] = await Promise.all([
        sendPage ? savePage({ builtin: open.builtin === null ? null : open.path, id: open.recordId, page: sent.page, doc: sent.doc, publish }).catch((): SavePageAnswer => ({ ok: false, error: T.offline })) : null,
        sendTheme ? saveTheme(sent.theme).catch((): ThemeAnswer => ({ ok: false, error: T.offline })) : null,
        sendChrome
          ? saveChrome({ ...(headerPart ? { header: sent.header } : {}), ...(footerPart ? { footer: sent.footer } : {}) }).catch((): ChromeAnswer => ({ ok: false, error: T.offline }))
          : null,
      ]);
      const pageSaved = pageAnswer?.ok === true;
      const themeSaved = themeAnswer?.ok === true;
      const chromeSaved = chromeAnswer?.ok === true;
      if (pageSaved || themeSaved || chromeSaved) {
        // Kaydedilemeyen parça eski kayıtlı hâlinde kalır
        const before = store.getState().saved;
        store.dispatch({
          type: "saved",
          snapshot: {
            doc: pageSaved ? sent.doc : before.doc,
            page: pageSaved ? sent.page : before.page,
            theme: themeSaved ? sent.theme : before.theme,
            header: chromeSaved && headerPart ? sent.header : before.header,
            footer: chromeSaved && footerPart ? sent.footer : before.footer,
          },
        });
      }

      const lines: string[] = [];
      if (pageAnswer?.ok) {
        const next: OpenPage = { ...open, recordId: pageAnswer.id, status: pageAnswer.status, path: pageAnswer.path, dropped: 0 };
        setOpen(next);
        readdress(next);
        lines.push(pageAnswer.status === "published" ? T.published : T.drafted);
      } else if (pageAnswer) {
        lines.push(T.pageFailed(pageAnswer.error));
      }
      if (themeAnswer?.ok) lines.push(T.stylesSaved);
      else if (themeAnswer) lines.push(T.stylesFailed(themeAnswer.error));
      if (chromeAnswer?.ok) lines.push(T.chromeSaved(headerPart, footerPart));
      else if (chromeAnswer) lines.push(T.chromeFailed(headerPart, footerPart, chromeAnswer.error));
      lines.push(...problems);
      const failed = problems.length > 0 || pageAnswer?.ok === false || themeAnswer?.ok === false || chromeAnswer?.ok === false;
      notify({ topic: "save", kind: failed ? "error" : "ok", text: lines.join(" "), ttl: failed ? undefined : 4500 });
      return !failed;
    } finally {
      flight.current = false;
      setBusy(null);
    }
  };

  const exit = () => {
    const { name, value } = addressOf(open);
    router.push(`${pages}?${name}=${encodeURIComponent(value)}`);
  };

  /** Önizleme sunucudaki hâli gösterir: kaydı olan sayfada taslağı (panelin önizleme ucu), olmayanda sitedeki hâli */
  const preview = () => {
    const href = open.recordId ? `/admin/preview?collection=pages&record=${encodeURIComponent(open.recordId)}` : open.path;
    window.open(href, "_blank", "noopener");
  };

  const onSaveKey = useEffectEvent(() => {
    void save(false);
  });

  const onCommand = useEffectEvent((name: Command) => {
    switch (name) {
      case "save":
        void save(false);
        return;
      case "header":
        // Üst bilginin paneli: değişiklikler sayfayla birlikte kaydedilir ve bütün sayfalarda görünür
        store.dispatch({ type: "panel", panel: { kind: "header" } });
        return;
      case "footer":
        store.dispatch({ type: "part", part: "footer" });
        return;
      case "page":
        store.dispatch({ type: "part", part: "page" });
        return;
    }
  });

  // Köprü kabuğun `window`'undadır: tuval açılınca onu `window.parent`'ta bulur (bulana dek kısa aralıklarla bakar)
  useEffect(() => {
    window.__pfBuilder = bridge;
    return () => {
      if (window.__pfBuilder === bridge) delete window.__pfBuilder;
    };
  }, [bridge]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (handleKey(event, store, () => onSaveKey())) event.preventDefault();
    };
    // Kaydedilmemiş değişiklik varken sekme kapanırsa ya da yenilenirse tarayıcı sorar
    const onLeave = (event: BeforeUnloadEvent) => {
      if (isDirty(store.getState())) event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    const unlisten = bridge.listen((name) => onCommand(name));
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
      unlisten();
    };
  }, [store, bridge]);

  const closePanel = () => store.dispatch({ type: "panel", panel: null });

  return (
    <div lang={UI_LANG} className={cx("pfs pfh", device === "mobile" && "is-mobile", styles && "is-styles")}>
      <TopBar shell={shell} open={open} busy={busy} onSave={save} onExit={exit} onPreview={preview} />
      <div className="pfh-stage">
        <div className="pfh-frame">
          <iframe ref={frame} title={T.canvas} src={canvas} />
        </div>
        {styles ? (
          <aside className="pfh-dock" aria-label={T.styles}>
            <SiteStyles shell={shell} onClose={closePanel} />
          </aside>
        ) : null}
      </div>
      <PanelHost shell={shell} />
      {notices.length ? (
        <div className="pfh-notices">
          {notices.map((toast) => (
            <ToastView key={toast.topic} toast={toast} onClose={() => dismiss(toast.topic)} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
