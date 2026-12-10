/*
 * Yerinde yazılabilen düz metin: metnin kendi ögesi yoksa (bir düğmenin, rozetin ya da satırın içinde bir simgeyle yan
 * yana duruyorsa) düzenleyicide onu işaretli bir `<span>` ile sarar. Yayında işaret boştur ve metin olduğu gibi
 * çizilir: sayfanın HTML'i değişmez.
 *
 *   <Marked attrs={mark("label")}>{props.label}</Marked>
 *
 * Metnin kendi ögesi varsa (`<h2>`, `<p>`) sarmaya gerek yoktur: işaret o ögeye yayılır (`<h2 {...mark("title")}>`).
 * Kanca yoktur: sunucuda da tarayıcıda da çalışır.
 */
import type { ReactNode } from "react";
import type { Attrs } from "./types";

/** İşaret dolu mu: düzenleyicinin tuvalinde çiziliyor ve alan yerinde yazılabiliyor */
export const isMarked = (attrs: Attrs | undefined): attrs is Attrs => attrs !== undefined && "data-f" in attrs;

export function Marked({ attrs, children }: { attrs: Attrs | undefined; children: ReactNode }): ReactNode {
  return isMarked(attrs) ? <span {...attrs}>{children}</span> : children;
}
