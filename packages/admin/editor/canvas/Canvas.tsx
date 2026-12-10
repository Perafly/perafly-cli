"use client";

/*
 * Tuval: düzenlenen sayfanın, sitenin gerçek bileşenleri ve stilleriyle çizildiği belge.
 *
 * Düzenleyicinin kabuğu bu belgeyi bir çerçevede açar (/admin/canvas). Belgeyi sunucudan almaz: kabuğun deposuna
 * bağlanır (../bridge.ts) ve oradaki belgeyi tarayıcıda çizer; kabukta yapılan her değişiklik burada hemen görünür.
 * Sunucudan gelen yalnız sitenin içeriğidir (`source`) ve hazır çizilmiş üst bilgidir; üst bilgi deponun o anki
 * ayarlarıyla çizilir.
 *
 * İki kip vardır (../../core/state.ts `part`). Sayfa kipinde sayfanın belgesi düzenlenir; üst ve alt bilgi yerinde
 * durur ama düzenlenmez. Alt bilgi kipinde alt bilginin belgesi düzenlenir; sayfa soluk ve düzenlenmez durur.
 *
 * Bloklar yayındaki sayfayı çizen aynı bileşenlerdir (../../react/render.tsx), `edit` açıkken: köklerine ve
 * yuvalarına işaret basarlar. Site stilleri de deponun o anki temasından basılır: Site Stilleri'nde yapılan değişiklik
 * kaydedilmeden tuvalde görünür. Seçim, araçlar ve sürükle-bırak ./Interaction.tsx'te, yerinde yazma ./TextEdit.tsx'tedir.
 */
import { Component, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { SiteContentOverride } from "@site/client";
import { siteData, type SiteData, type SiteSource } from "@site/data";
import { disableMotion } from "@site/client";
import { BLOCKS } from "@site/blocks";
import { DEFAULT_HEADER } from "../../core/header";
import type { EditorState } from "../../core/state";
import { DEFAULT_THEME, themeCss } from "../../core/theme";
import { ROOT, ROOT_SLOT } from "../../core/tree";
import { EMPTY_DOC, type Block } from "../../core/types";
import { FONT_STACKS } from "../../react/fonts";
import { BlockView } from "../../react/render";
import { findBridge, type Bridge } from "../bridge";
import { Button, Empty } from "../shell/ui";
import { Interaction } from "./Interaction";
import { TextEdit } from "./TextEdit";
import "./canvas.css";
import { UI_LANG } from "../lang";

// Tuvalde açılış ve kaydırma animasyonu yoktur. Modül yüklenirken, hiçbir bileşen çizilmeden önce kapatılır
if (typeof window !== "undefined") disableMotion();

const never = () => () => {};
const noBridge = () => null;

/**
 * Köprüyü kabuk kurar. Tuval ondan önce açıldıysa (kabuğun betiği daha çalışmadıysa) kısa aralıklarla yeniden bakar;
 * on saniyede gelmediyse bu belge düzenleyicinin dışında açılmıştır.
 */
const waitBridge = (notify: () => void): (() => void) => {
  if (findBridge()) return () => {};
  let left = 100;
  const timer = window.setInterval(() => {
    left -= 1;
    const found = findBridge();
    if (found || left <= 0) window.clearInterval(timer);
    if (found) notify();
  }, 100);
  return () => window.clearInterval(timer);
};

interface BoundaryProps {
  block: Block;
  children: ReactNode;
}

interface BoundaryState {
  block: Block;
  failed: boolean;
}

/**
 * Çizilirken hata veren blok düzenleyiciyi düşürmez: yerinde bir uyarı kutusu durur, blok seçilip düzeltilebilir ya da
 * silinebilir. Bloğun ayarları değişince yeniden denenir.
 */
class Boundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { block: this.props.block, failed: false };

  static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState): BoundaryState | null {
    return props.block === state.block ? null : { block: props.block, failed: false };
  }

  static getDerivedStateFromError(): Partial<BoundaryState> {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const { block } = this.props;
    return (
      <div data-b={block.id} className="pfb-empty">
        <strong>{BLOCKS.get(block.type)?.label ?? block.type}</strong>
        <span>Bu blok çizilemedi. Ayarlarını değiştirin ya da bloğu silin.</span>
      </div>
    );
  }
}

/** Boş sayfa: ortada bir kart, ilk bölümü eklemeye götüren düğmeyle. Düzenleyicinin arayüzüdür: tıklaması ona ulaşır */
function Blank({ bridge, footer }: { bridge: Bridge; footer: boolean }) {
  return (
    <div lang={UI_LANG} className="pfs pfb-blank" data-pfb-ui="">
      <div className="pfb-blank-card">
        <Empty
          icon="section"
          title={footer ? "Alt bilgi boş" : "Sayfa boş"}
          text={footer ? "Alt bilgi sitenin hiçbir sayfasında görünmüyor. Bir bölüm ekleyin." : "İlk bölümü ekleyin ya da Blok ekle menüsünden bir bloğu buraya sürükleyin."}
          action={
            <Button variant="blue" upper icon="plus" onClick={() => bridge.store.dispatch({ type: "panel", panel: { kind: "add-section", index: 0 } })}>
              Bölüm ekle
            </Button>
          }
        />
      </div>
    </div>
  );
}

/** Düzenlenen belgenin blokları: işaretli, her biri kendi hata sınırında */
const editable = (blocks: readonly Block[], data: SiteData): ReactNode =>
  blocks.map((block) => (
    <Boundary key={block.id} block={block}>
      <BlockView block={block} data={data} edit root />
    </Boundary>
  ));

/** Düzenlenmeyen belgenin blokları: sitedeki gibi, işaretsiz (seçilmez, sürüklenmez) */
const still = (blocks: readonly Block[], data: SiteData): ReactNode =>
  blocks.map((block) => (
    <Boundary key={block.id} block={block}>
      <BlockView block={block} data={data} edit={false} root />
    </Boundary>
  ));

/** Deponun bir parçası; köprü yokken (sunucuda, ilk çizimde) yedeği. Parça değişmedikçe tuval yeniden çizilmez */
function useCanvasValue<T>(bridge: Bridge | null, select: (state: EditorState) => T, fallback: T): T {
  return useSyncExternalStore(
    bridge ? bridge.store.subscribe : never,
    () => (bridge ? select(bridge.store.getState()) : fallback),
    () => fallback,
  );
}

export function Canvas({ source, header }: { source: SiteSource; header: ReactNode }) {
  // Sunucuda ve ilk çizimde köprü yoktur: sayfa boş çizilir, tarayıcıda köprü bulununca belge gelir
  const bridge = useSyncExternalStore(waitBridge, findBridge, noBridge);
  const doc = useCanvasValue(bridge, (state) => state.doc, EMPTY_DOC);
  const aside = useCanvasValue(bridge, (state) => state.aside, EMPTY_DOC);
  const part = useCanvasValue(bridge, (state) => state.part, "page");
  const theme = useCanvasValue(bridge, (state) => state.theme, DEFAULT_THEME);
  const look = useCanvasValue(bridge, (state) => state.header, DEFAULT_HEADER);
  const hideHeader = useCanvasValue(bridge, (state) => state.page.hideHeader, false);
  const hideFooter = useCanvasValue(bridge, (state) => state.page.hideFooter, false);
  const data = useMemo(() => siteData(source), [source]);
  const css = useMemo(() => themeCss(theme, FONT_STACKS), [theme]);
  const footerMode = part === "footer";
  const blank = bridge && doc.blocks.length === 0 ? <Blank bridge={bridge} footer={footerMode} /> : null;

  return (
    <>
      {css ? <style data-pf-site-theme="">{css}</style> : null}
      {/* Üst bilgi yerinde durur ama düzenlenmez: üzerine gelince örtüsü açılır, düğmesi üst bilginin panelini açar */}
      {hideHeader ? null : (
        <div inert style={{ display: "contents" }} data-pfb-site="header">
          <SiteContentOverride header={look}>{header}</SiteContentOverride>
        </div>
      )}
      {footerMode ? (
        <>
          {/* Alt bilgi düzenlenirken sayfa soluk durur; örtüsünün düğmesi sayfaya döner */}
          <div inert style={{ display: "contents" }} data-pfb-site="page">
            <main id="icerik" className="flex-1 pfb-dim">
              {still(aside.blocks, data)}
            </main>
          </div>
          <footer className="pf-site-footer" data-slot={`${ROOT}:${ROOT_SLOT}`}>
            {editable(doc.blocks, data)}
            {blank}
          </footer>
        </>
      ) : (
        <>
          <main id="icerik" className="flex-1" data-slot={`${ROOT}:${ROOT_SLOT}`}>
            {editable(doc.blocks, data)}
            {blank}
          </main>
          {hideFooter ? null : (
            <div inert style={{ display: "contents" }} data-pfb-site="footer">
              <footer className="pf-site-footer">{still(aside.blocks, data)}</footer>
            </div>
          )}
        </>
      )}
      {/* Köprü yoksa sayfa düzenleyicinin dışında açılmıştır; not bir an sonra belirir (köprü bulunurken görünmesin) */}
      {bridge ? (
        <>
          <Interaction bridge={bridge} />
          <TextEdit bridge={bridge} data={data} />
        </>
      ) : (
        <p className="pfb-alone">Bu sayfa yönetim panelindeki sayfa düzenleyicisinin içinde açılır.</p>
      )}
    </>
  );
}
