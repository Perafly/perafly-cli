/*
 * Bölümün hareketli arka planı: video ya da sanat (kendi çizdiğimiz desen). Bölümün görsel katmanının (`pfx-media`,
 * ./render.tsx) içinde, karartmanın altında çizilir; görünümleri ./backdrop.css'tedir.
 *
 * Video sessiz ve döngüde, sayfa açılınca kendiliğinden oynar. Kapak görseli (`look.image`) hem videonun kapağıdır hem
 * altında bir CSS zemini olarak durur: video yüklenene dek ve hareketi azaltmak isteyen ziyaretçide (video gizlenir) o
 * görünür. Yalnız doğrudan dosya (`.mp4`, `.webm`; adres Video bloğunun kuralıyla okunur) oynar: YouTube ya da Vimeo
 * sayfası bir `<video>` kaynağı değildir, öyle bir adreste yalnız kapak çizilir.
 *
 * Sanatın renkleri, hızı ve ölçeği CSS değişkenleridir; verilmeyen renk bölümün renk temasından gelir. Düzenleyicinin
 * arka plan panelindeki küçük önizlemeler de bu bileşeni çizer.
 *
 * Kancası yoktur: yayındaki sayfada sunucu bileşeni, tuvalde istemci bileşeni olarak çalışır.
 */
import type { CSSProperties } from "react";
import { videoSource } from "../core/video";
import { colorCss, filterCss, type ArtKey, type BlockLook, type Style } from "../core/look";
import "./backdrop.css";

/** Süzgecin stili: `filter` ve bulanıklıkta katmanın büyütülmesi */
export interface FilterStyle {
  filter: string;
  transform?: string;
}

/**
 * Arka plan görselinin ya da videosunun süzgeci, stil olarak; süzgeç yoksa `null`. Bulanıklık kenarları saydamlaştırır
 * (kenardaki benekler dışarıdaki boşlukla karışır): bulanık katman biraz büyütülür, saydam kenarı bölümün dışında kalır.
 */
export const filterStyle = (look: Pick<BlockLook, "filter" | "filterAmount">): FilterStyle | null => {
  const filter = filterCss(look);
  if (!filter) return null;
  return look.filter === "blur" ? { filter, transform: "scale(1.1)" } : { filter };
};

/** Görselin odak noktası (`object-position` / `background-position`); verilmemişse `undefined`: CSS'in ortası geçerli */
const focalOf = (look: BlockLook): string | undefined => (look.focalX === undefined && look.focalY === undefined ? undefined : `${look.focalX ?? 50}% ${look.focalY ?? 50}%`);

/** CSS `url()`: adres güvenli adres kuralından geçmiştir (boşluk, ters bölü yok); tırnağı kaçırılır */
const cssUrl = (src: string): string => `url("${src.replace(/"/g, '\\"')}")`;

const styleOf = (style: Style): CSSProperties | undefined => (Object.keys(style).length ? (style as CSSProperties) : undefined);

function VideoLayer({ look, src }: { look: BlockLook; src: string }) {
  const poster = look.image?.src;
  const source = videoSource(src);
  const focal = focalOf(look);
  const filter = filterStyle(look);
  return (
    <>
      {poster ? <div className="pfx-poster" style={styleOf({ backgroundImage: cssUrl(poster), ...(focal ? { backgroundPosition: focal } : {}), ...filter })} /> : null}
      {source?.kind === "file" ? (
        <video className="pfx-video" src={source.src} autoPlay muted loop playsInline preload="metadata" poster={poster} style={styleOf({ ...(focal ? { objectPosition: focal } : {}), ...filter })} />
      ) : null}
    </>
  );
}

function ArtLayer({ look, art }: { look: BlockLook; art: ArtKey }) {
  const vars: Style = {};
  if (look.artColor) vars["--pfx-c1"] = colorCss(look.artColor);
  if (look.artColor2) vars["--pfx-c2"] = colorCss(look.artColor2);
  // Hız bir süre çarpanıdır: %200 hızda süreler yarıya iner. Sıfır hız desenin durmasıdır
  if (look.artSpeed === 0) vars["--pfx-play"] = "paused";
  else if (look.artSpeed !== undefined) vars["--pfx-time"] = String(Number((100 / look.artSpeed).toFixed(3)));
  if (look.artScale !== undefined) vars["--pfx-scale"] = String(look.artScale / 100);
  return <div className={`pfx-art pfx-art-${art}`} style={styleOf(vars)} />;
}

/** Görünümün video ya da sanat arka planı; görünümde ikisi de yoksa hiçbir şey */
export function Backdrop({ look }: { look: BlockLook }) {
  if (look.media === "video" && look.video) return <VideoLayer look={look} src={look.video} />;
  if (look.media === "art" && look.art) return <ArtLayer look={look} art={look.art} />;
  return null;
}
