"use client";

/*
 * Sürüklerken tuvalde görünenler: ızgaranın sütun şeritleri ve satır çizgileri (bloğu ızgarada taşırken,
 * boyutlandırırken ve bölümün satır sayısını değiştirirken), bırakma yeri (iki blok arası çizgi, boş yuva ya da
 * ızgarada hücreler) ve tuvalde taşınan bloğun imleci izleyen adı.
 */
import type { Ref } from "react";
import type { Box } from "../bridge";
import { Chip } from "../shell/ui";
import type { Frame } from "./frame";
import type { GridLines } from "./grid";
import { texts } from "../../i18n";

const T = texts({
  tr: { wrap: "Yeni bölüm içinde" },
  en: { wrap: "In a new section" },
});

/** Izgara: her sütun bir şerit, her satır sınırı bir çizgi; ızgaranın sol üst köşesine göre çizilir */
export function GridOverlay({ lines }: { lines: GridLines }) {
  return (
    <div className="pfb-grid" style={lines.box} aria-hidden="true">
      {lines.cols.map(([left, width]) => (
        <span key={`c${left}`} className="pfb-grid-col" style={{ left, width }} />
      ))}
      {lines.rows.map((top, index) => (
        <span key={`r${index}`} className="pfb-grid-row" style={{ top }} />
      ))}
    </div>
  );
}

/** Bırakma yeri. Yeni bölüm açılacaksa çizginin ortasında bir not */
export function DropMark({ drop }: { drop: NonNullable<Frame["drop"]> }) {
  return (
    <div className={`pfb-drop is-${drop.kind}`} style={drop.box} aria-hidden="true">
      {drop.wrap ? <span className="pfb-drop-note">{T.wrap}</span> : null}
    </div>
  );
}

/** Etiketin boyu (arayüz takımının çipi) */
const TAG = 16;

/** Üzerine gelinen blok: ince çerçeve ve sol üst köşesinin üstünde türünün adı (yer yoksa köşenin içinde) */
export function HoverMark({ box, label }: { box: Box; label: string }) {
  return (
    <>
      <div className="pfb-outline" style={box} />
      {label ? (
        <div className="pfb-tag" style={{ left: box.left, top: box.top >= TAG ? box.top - TAG : box.top }} aria-hidden="true">
          <Chip>{label}</Chip>
        </div>
      ) : null}
    </>
  );
}

/** İmlecin yanındaki ad: yeri her karede ./Interaction.tsx yazar (çizim yeniden yapılmaz) */
export function DragChip({ label, ref }: { label: string; ref: Ref<HTMLDivElement> }) {
  return (
    <div className="pfb-chip" ref={ref} aria-hidden="true">
      <Chip>{label}</Chip>
    </div>
  );
}
