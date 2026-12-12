"use client";

/*
 * Site Stilleri'nin parçaları: ana görünümün kartları, seçilebilir küçük kartlar (hazır görünüm, yazı tipi paketi,
 * palet) ve canlı örnekler (yazı, düğme, form). Örnekler temanın o anki değerleriyle çizilir: sitenin bileşenlerini
 * kullanmazlar (kabukta sitenin stilleri yoktur), sitedeki görünüşü yalnız taklit ederler. Gerçeği tuvaldedir.
 */
import type { CSSProperties, ReactNode } from "react";
import type { Palette, SiteTheme } from "../../core/theme";
import { FONT_STACKS } from "../../react/fonts";
import { Icon } from "../icons";
import { cx } from "./ui";
import { fontLabel, SHAPE_RADIUS } from "./StylesData";
import { texts } from "../../i18n";

/** Örneklerin metinleri */
const T = texts({
  tr: { heading: "Başlık", body: "Paragraf metni böyle görünür.", button: "Teklif al", field: "Ad soyad", placeholder: "Adınızı yazın" },
  en: { heading: "Heading", body: "Paragraph text looks like this.", button: "Get a quote", field: "Full name", placeholder: "Enter your name" },
});

/** Paletin beş rengi yan yana (süs: renklerin adları yanlarındaki denetimlerdedir) */
export function Swatches({ palette, height = 28, className }: { palette: Palette; height?: number; className?: string }) {
  return (
    <span className={cx("pfy-swatches", className)} style={{ height }} aria-hidden="true">
      {palette.map((color, index) => (
        <span key={index} style={{ background: color }} />
      ))}
    </span>
  );
}

/**
 * Ana görünümün kartı: solda başlık ve canlı örnek, sağda ok. Kartın tamamı alt görünümü açar. `to` geri dönüşte
 * odağın bulacağı addır.
 */
export function HomeCard({ label, describe, to, onClick, children }: { label: string; describe?: string; to: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="pfy-card" data-pfy-to={to} aria-label={describe ? `${label}: ${describe}` : label} onClick={onClick}>
      <span className="pfy-card-main">
        <span className="pfy-label">{label}</span>
        {children}
      </span>
      <span className="pfy-card-chev">
        <Icon name="chevron" size={16} />
      </span>
    </button>
  );
}

/** Seçilebilir küçük kart: uygulanmış olan mavi çerçeve ve işaret taşır (`aria-pressed`) */
export function PickCard({ label, selected, onClick, children }: { label: string; selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="pfy-pick" aria-pressed={selected} aria-label={label} onClick={onClick}>
      {children}
      {selected ? (
        <span className="pfy-pick-check" aria-hidden="true">
          <Icon name="check" size={12} />
        </span>
      ) : null}
    </button>
  );
}

/* ─── Canlı örnekler ─── */

/** Sitenin başlıklarının görünüşü: kalınlık ve satır yüksekliği "sitenin kendi değeri"nde başlıklarınkine yakındır */
export const headingStyle = (theme: SiteTheme, size: number): CSSProperties => ({
  fontFamily: FONT_STACKS[theme.heading.font],
  fontSize: size,
  fontWeight: theme.heading.weight || 600,
  lineHeight: theme.heading.line || 1.15,
  letterSpacing: `${theme.heading.spacing}em`,
  textTransform: theme.heading.transform,
});

export const bodyStyle = (theme: SiteTheme, size: number): CSSProperties => ({
  fontFamily: FONT_STACKS[theme.body.font],
  fontSize: size,
  fontWeight: theme.body.weight || 400,
  lineHeight: theme.body.line || 1.5,
  letterSpacing: `${theme.body.spacing}em`,
  textTransform: theme.body.transform,
});

/**
 * Başlık ve paragraf örneği. `scaled`: boylar temel boyutu ve başlık ölçeğini izler (Yazı tipleri görünümü);
 * `caption`: altında iki yazı tipinin adı.
 */
export function TypeSample({ theme, scaled, caption }: { theme: SiteTheme; scaled?: boolean; caption?: boolean }) {
  const heading = scaled ? Math.round((26 * theme.heading.scale) / 100) : 24;
  const body = scaled ? Math.round((13 * theme.body.size) / 16) : 12;
  return (
    <span className="pfy-type" aria-hidden="true">
      <span className="pfy-type-heading" style={headingStyle(theme, heading)}>
        {T.heading}
      </span>
      <span className="pfy-type-body" style={bodyStyle(theme, body)}>
        {T.body}
      </span>
      {caption ? (
        // Yazı tiplerinin adları İngilizcedir: büyük harfe Türkçe kuralıyla çevrilmesin ("DİSPLAY")
        <span className="pfy-caption" lang="en">
          {fontLabel(theme.heading.font)} · {fontLabel(theme.body.font)}
        </span>
      ) : null}
    </span>
  );
}

/** Sitenin öntanımlı zemini (en koyu renk) üstünde örnek alanı; renkler paletten değişkenlerle gelir */
export function Stage({ palette, large, children }: { palette: Palette; large?: boolean; children: ReactNode }) {
  const vars = { "--pfy-p1": palette[0], "--pfy-p3": palette[2], "--pfy-p5": palette[4] } as CSSProperties;
  return (
    <span className={cx("pfy-stage", large && "is-large")} style={vars} aria-hidden="true">
      {children}
    </span>
  );
}

/**
 * Sitenin birincil düğmesi: vurgu zemininde en koyu yazı. Kalınlık "sitenin kendi değeri"nde yarı kalın, harf aralığı
 * sıfırda sitenin dar aralığıdır (components/ui/Button.tsx); büyük harf ayarı yoksa paragrafınkini izler.
 */
export function ButtonSample({ theme, label = T.button }: { theme: SiteTheme; label?: string }) {
  const { button } = theme;
  const style: CSSProperties = {
    fontFamily: FONT_STACKS[theme.body.font],
    fontWeight: button.weight || 600,
    letterSpacing: button.spacing ? `${button.spacing}em` : "-0.025em",
    textTransform: button.transform !== "none" ? button.transform : theme.body.transform,
    borderRadius: SHAPE_RADIUS[button.shape],
    paddingInline: Math.round((20 * button.pad) / 100),
  };
  return (
    <span className="pfy-sbtn" style={style}>
      {label}
    </span>
  );
}

/** Sitenin form kutusu: etiket ve boş bir giriş kutusu */
export function FieldSample({ theme }: { theme: SiteTheme }) {
  const font = { fontFamily: FONT_STACKS[theme.body.font] };
  return (
    <span className="pfy-sform" style={font}>
      <span className="pfy-sform-label">{T.field}</span>
      <span className="pfy-sfield" style={{ borderRadius: SHAPE_RADIUS[theme.form.shape] }}>
        {T.placeholder}
      </span>
    </span>
  );
}
