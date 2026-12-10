"use client";

/*
 * Yüzen panellerin ve pencerelerin yeri. Hangi panelin açık olduğu depodadır (`ui.panel`): tuvaldeki bir düğme eylem
 * gönderir, panel burada çizilir. Aynı anda biri açıktır. Site Stilleri burada değil, kabuğun sağ sütunundadır
 * (../Editor.tsx); sayfa ayarları Sayfalar ekranındadır.
 *
 * Kapanma: "Blok ekle" menüsü dışına tıklanınca kendisi kapanır; bölümün, yerleşimlerin ve bloğun paneli de dışına
 * tıklanınca kapanır (kapatma düğmeleri yoktur). Tuval ayrı bir belgedir: oradaki tıklamayı tuval görür ve paneli o
 * kapatır (canvas/Interaction.tsx; bloğun paneli seçim değişince, core/state.ts); buradaki dinleyici kabuğun kendi
 * alanı içindir. Katmanlar açık kalır: düğmesiyle ya da kapatma düğmesiyle kapanır.
 *
 * Panelin ilk konumu panel açılırken bir kez hesaplanır: tuval çerçevesinin kabuktaki yerinden (`shell.frame()`) ve
 * bloğun tuvaldeki dikdörtgeninden (`canvas.rectOf`, tuvalin pikselleriyle; çerçevenin sol üst köşesi eklenince kabuğun
 * pikselleri). Sonra panel kendi yerindedir: sürüklenebilir, tuval kaydırılınca bloğu izlemez.
 */
import { useEffect, useState, type ReactNode } from "react";
import type { Panel } from "../../core/state";
import type { PanelSpot, Shell } from "../env";
import { useStore } from "../useStore";
import { AddBlockMenu } from "./AddBlockMenu";
import { AddSectionModal } from "./AddSectionModal";
import { BlockPanel } from "./BlockPanel";
import { HeaderPanel } from "./HeaderPanel";
import { LayersPanel } from "./LayersPanel";
import { LayoutsPanel } from "./LayoutsPanel";
import { SaveSectionModal } from "./SaveSectionModal";
import { SectionPanel } from "./SectionPanel";

/** Panelin çerçeveye ve bloğa uzaklığı */
const GAP = 16;

/** Blok panelinin boyuna bırakılan yer: panelin üstü pencerenin altından en az bu kadar yukarıdadır */
const ROOM = 540;

/** "Katmanlar" bölümün sol üstündeki düğmelerin altında açılır: düğmeler görünür kalır */
const BELOW_BUTTONS = 70;

/** "Blok ekle" menüsü düğmelerin üstüne açılır: bölümün üst kenarından ve tuvalin sol kenarından uzaklığı */
const OVER_BUTTONS = { top: 6, left: 20 };

/** Bölüm paneli bölümün sağ üstündeki düğme kartının üstüne açılır: bölümün üst kenarından uzaklığı */
const OVER_CARD = 48;

/** Çerçeve henüz yokken üst çubuğun altı */
const TOP_BAR = 56;

/** Panelin kimliği: başka bir blok başka bir anahtardır, yeni bir panel açılır (sekmesi değişen aynı panel değil) */
const keyOf = (panel: Panel): string => {
  switch (panel.kind) {
    case "add-block":
    case "layers":
      return `${panel.kind}:${panel.section}`;
    case "section":
    case "block":
    case "layouts":
    case "save-section":
      return `${panel.kind}:${panel.id}`;
    case "add-section":
      return `${panel.kind}:${panel.index}`;
    default:
      return panel.kind;
  }
};

/** Panelin ilk konumu, kabuğun görünüm alanında; konumu olmayan (pencere, Site Stilleri) için `null` */
const spotOf = (shell: Shell, panel: Panel): PanelSpot | null => {
  const frame = shell.frame();
  const right = frame ? document.documentElement.clientWidth - (frame.left + frame.width) + GAP : GAP;
  const top = (frame?.top ?? TOP_BAR) + GAP;
  // Bütün paneller üst çubuğun altında kalır: boyu uzasa da, sürüklense de
  const fallback: PanelSpot = { right, top, minTop: top };
  /** Bloğun dikdörtgeni kabuğun pikselleriyle; tuval bağlı değilse ya da blok çizilmemişse `null` */
  const rectOf = (id: string) => {
    const rect = frame ? shell.bridge.canvas?.rectOf(id) : null;
    return frame && rect ? { left: frame.left + rect.left, top: frame.top + rect.top, width: rect.width } : null;
  };
  const clampTop = (y: number): number => Math.max(top, Math.min(window.innerHeight - ROOM, y));
  switch (panel.kind) {
    case "block": {
      const rect = rectOf(panel.id);
      if (!frame || !rect) return fallback;
      const y = clampTop(rect.top);
      // Blok sahnenin sol yarısındaysa panel sağda, değilse solda: blok açıkta kalır
      return rect.left + rect.width / 2 < frame.left + frame.width / 2 ? { right, top: y, minTop: top } : { left: frame.left + GAP, top: y, minTop: top };
    }
    case "add-block": {
      const rect = rectOf(panel.section);
      if (!frame || !rect) return fallback;
      return { left: frame.left + OVER_BUTTONS.left, top: clampTop(rect.top + OVER_BUTTONS.top), minTop: top };
    }
    case "layers": {
      const rect = rectOf(panel.section);
      if (!frame || !rect) return fallback;
      return { left: frame.left + GAP, top: clampTop(rect.top + BELOW_BUTTONS), minTop: top };
    }
    case "section":
    case "layouts": {
      // Bölüm ekranın üstünden taşmışsa panel üst çubuğun altında kalır
      const rect = rectOf(panel.id);
      return rect ? { right, top: clampTop(rect.top + OVER_CARD), minTop: top } : fallback;
    }
    case "header":
      // Üst bilgi tuvalin tepesindedir: panel onun altında, solda açılır
      return frame ? { left: frame.left + GAP, top: top + OVER_CARD, minTop: top } : fallback;
    default:
      return null;
  }
};

export function PanelHost({ shell }: { shell: Shell }) {
  const { store } = shell.bridge;
  const panel = useStore(store, (state) => state.ui.panel);
  /** Açık panelin ilk konumu, anahtarıyla: panel her açılışında yeniden hesaplanır */
  const [spot, setSpot] = useState<{ key: string; at: PanelSpot } | null>(null);

  // Konum ölçüm ister (çerçeve, bloğun dikdörtgeni): çizim sırasında değil, panel açıldığı an depodan izlenir
  useEffect(() => {
    let last: string | null = null;
    const sync = () => {
      const open = store.getState().ui.panel;
      const key = open ? keyOf(open) : null;
      if (key === last) return;
      last = key;
      const at = open ? spotOf(shell, open) : null;
      setSpot(key !== null && at ? { key, at } : null);
    };
    // Bu bileşen kurulurken açık olan panel de (yeniden kurulumda) yerini bulsun
    const first = window.requestAnimationFrame(sync);
    const stop = store.subscribe(sync);
    return () => {
      window.cancelAnimationFrame(first);
      stop();
    };
  }, [shell, store]);

  // Panelin, açtığı kutuların (arayüz takımının katmanları) ve üst çubuğun dışına tıklamak paneli kapatır
  const kind = panel?.kind;
  useEffect(() => {
    if (kind !== "section" && kind !== "layouts" && kind !== "block" && kind !== "header") return;
    const onDown = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest(".pfs-layer, .pfh-top")) return;
      store.dispatch({ type: "panel", panel: null });
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
  }, [kind, store]);

  if (!panel) return null;
  const key = keyOf(panel);
  const close = () => store.dispatch({ type: "panel", panel: null });
  if (panel.kind === "add-section") return <AddSectionModal key={key} shell={shell} index={panel.index} onClose={close} />;
  if (panel.kind === "save-section") return <SaveSectionModal key={key} shell={shell} id={panel.id} onClose={close} />;
  // Konum, paneli açan değişiklikle aynı çizimde gelmeyebilir (tuvaldeki tıklama kabuğun olay döngüsünün dışındadır)
  const at = spot?.key === key ? spot.at : null;
  if (!at) return null;
  let content: ReactNode = null;
  switch (panel.kind) {
    case "add-block":
      content = <AddBlockMenu key={key} shell={shell} section={panel.section} at={at} onClose={close} />;
      break;
    case "layers":
      content = <LayersPanel key={key} shell={shell} section={panel.section} at={at} onClose={close} />;
      break;
    case "section":
      content = <SectionPanel key={key} shell={shell} id={panel.id} tab={panel.tab} at={at} onClose={close} />;
      break;
    case "block":
      content = <BlockPanel key={key} shell={shell} id={panel.id} tab={panel.tab} at={at} onClose={close} />;
      break;
    case "layouts":
      content = <LayoutsPanel key={key} shell={shell} id={panel.id} at={at} onClose={close} />;
      break;
    case "header":
      content = <HeaderPanel key={key} shell={shell} at={at} onClose={close} />;
      break;
  }
  return content;
}
