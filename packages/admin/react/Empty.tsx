/*
 * Düzenleyicinin tuvalinde boş yerleri gösteren kutular. Yayındaki sayfada hiçbiri çizilmez; görünümleri
 * ../editor/canvas/canvas.css'tedir.
 */
import { texts } from "../i18n";
import type { Attrs } from "./types";

const T = texts({
  tr: { hint: "Blok ekleyin ya da bir bloğu buraya sürükleyin" },
  en: { hint: "Add a block or drag one here" },
});

/** Boş yuva: içine blok bırakılabileceğini gösterir. Çiziciden gelir (./render.tsx); blok kendisi çizmez */
export function SlotHint({ label }: { label: string }) {
  return (
    <div className="pfb-hint" data-pfb-hint="">
      <span className="pfb-hint-label">{label}</span>
      <span className="pfb-hint-text">{T.hint}</span>
    </div>
  );
}

/**
 * Gösterecek içeriği olmayan blok (sayaçları silinmiş sayaç bandı, sorusu olmayan soru bölümü). Düzenleyicide blok
 * yine de seçilebilsin, taşınabilsin diye yerinde durur ve neden boş olduğunu söyler:
 *
 *   if (!STATS.length) return edit ? <EmptyBlock attrs={attrs} title="Sayaç bandı" text="Site ayarlarında sayaç yok." /> : null;
 */
export function EmptyBlock({ attrs, title, text }: { attrs: Attrs; title: string; text: string }) {
  return (
    <div {...attrs} className="pfb-empty">
      <strong>{title}</strong>
      <span>{text}</span>
    </div>
  );
}
