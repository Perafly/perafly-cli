"use client";

/*
 * Yerinde yazma: tuvalde bir metne çift tıklayan (ya da araç çubuğunda "Yaz"a basan) kişi onu sayfanın üstünde yazar.
 * Hangi metnin yazıldığı depodadır (`ui.editing`: blok kimliği ve alan yolu); bu bileşen o ögeyi yazılır yapar, metin
 * araç çubuğunu çizer ve yazılanı belgeye işler.
 *
 * İş katmanlıdır: ./TextController.ts depoyla bağı kurar (oturumu ne zaman açıp kapatacağını, yazılanı ne zaman
 * işleyeceğini bilir), ./TextSession.ts tek bir ögenin yazılışını yürütür, ./textDom.ts ve ./textValue.ts parçalar,
 * DOM ve değer arasında çevirir. Araç çubuğu ./TextToolbar.tsx'tir; tuvalin gövdesine taşınır (sayfanın
 * dönüşümlerinden ve taşmasından etkilenmez).
 */
import { useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { SiteData } from "@site/data";
import type { Bridge } from "../bridge";
import { useStore } from "../useStore";
import { TextController, type ToolbarState } from "./TextController";
import { TextToolbar } from "./TextToolbar";
import "./text.css";

export interface TextEditProps {
  bridge: Bridge;
  /** Site içeriği: metindeki değişkenlerin (`{firma}`) o anki değerleri buradan okunur */
  data: SiteData;
}

export function TextEdit({ bridge, data }: TextEditProps): ReactNode {
  const [view, setView] = useState<ToolbarState | null>(null);
  const [controller] = useState(() => new TextController(bridge, data, setView));
  const editing = useStore(bridge.store, (state) => state.ui.editing);
  const doc = useStore(bridge.store, (state) => state.doc);

  // Bağ, oturumu açan etkiden önce kurulur (aynı evrede, yazılış sırasıyla çalışırlar)
  useLayoutEffect(() => controller.attach(bridge, data), [controller, bridge, data]);
  // Bloklar çizildikten sonra: yazma istendiyse oturum açılır ya da yeniden çizilen ögede sürer
  useLayoutEffect(() => controller.reconcile(editing, doc), [controller, editing, doc]);

  return view ? createPortal(<TextToolbar view={view} controller={controller} store={bridge.store} links={bridge.links} />, view.element.ownerDocument.body) : null;
}
