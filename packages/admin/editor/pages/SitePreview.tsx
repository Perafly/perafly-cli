"use client";

/*
 * Sitenin önizlemesi: üstünde "Düzenle" çubuğu (sayfanın adı ve durumu, cihaz seçici, site stilleri, sitede aç), altında
 * sayfanın kendisi. Sayfalar ekranının sağ yarısıdır (./PagesScreen.tsx) ve panelin "Web sitesi" sayfasının tamamıdır
 * (../../next/panel/website.tsx): ikisi aynı önizlemeyi gösterir, yalnız solundaki gezinme değişir.
 *
 * Önizleme tuval rotasıdır (`/admin/canvas?view=1&…`): sayfayı kaydedilmiş son hâliyle, sitenin üst ve alt bilgisiyle
 * çizer. Sayfa, kaydı ya da `stamp` değişince baştan yüklenir.
 */
import { useState } from "react";
import type { Device } from "../../core/state";
import type { PageStatus, PageSummary } from "../../pages/types";
import { Icon } from "../icons";
import { IconButton, IconLink, LinkButton, Segmented, Tooltip, cx } from "../shell/ui";
import "./preview.css";

/** Sayfayı belirten sorgu: düzenleyicinin, önizlemenin ve bu ekranın adreslerinde aynıdır */
export const queryOf = (page: Pick<PageSummary, "builtin" | "path" | "recordId">): string => (page.builtin || page.recordId === null ? `path=${encodeURIComponent(page.path)}` : `id=${encodeURIComponent(page.recordId)}`);

/** Önizleme çubuğunun ikinci satırı */
const STATUS_LINE: Record<PageStatus, string> = {
  builtin: "Sayfa · Koddaki hâli",
  draft: "Sayfa · Taslak",
  published: "Sayfa · Yayında",
  changed: "Sayfa · Yayında, değişiklik var",
};

const DEVICES = [
  { value: "desktop", label: "Masaüstü görünümü", icon: "desktop" },
  { value: "mobile", label: "Telefon görünümü", icon: "mobile" },
] as const;

export interface SitePreviewProps {
  current: Pick<PageSummary, "builtin" | "path" | "recordId" | "name" | "status" | "updatedAt">;
  /** Rol site stillerini kaydedebiliyor: fırça düğmesi çizilir */
  styles: boolean;
  /** Düzenleyicinin adresi; verilmezse /admin/pages/edit */
  editor?: string;
  /** Tuvalin adresi; verilmezse /admin/canvas */
  canvas?: string;
  /** Önizlemenin baştan yüklenmesini isteyen başka her şey (kaydedilmiş menü): değişince çerçeve yenilenir */
  stamp?: string;
}

export function SitePreview({ current, styles, editor = "/admin/pages/edit", canvas = "/admin/canvas", stamp = "" }: SitePreviewProps) {
  const [device, setDevice] = useState<Device>("desktop");
  const currentKey = queryOf(current);
  return (
    <div className="pfp-card">
      <div className="pfp-bar">
        <div className="pfp-bar-start">
          <LinkButton href={`${editor}?${currentKey}`}>Düzenle</LinkButton>
        </div>
        <div className="pfp-title">
          <p className="pfp-title-name">{current.name}</p>
          <p className="pfp-title-status">{STATUS_LINE[current.status]}</p>
        </div>
        <div className="pfp-tools">
          <Segmented iconOnly label="Önizleme genişliği" value={device} onChange={setDevice} options={DEVICES} />
          {styles ? <IconLink href={`${editor}?${currentKey}&panel=styles`} icon="brush" label="Site stilleri" /> : null}
          {current.status === "draft" ? (
            // Etkin değil ama odaklanabilir: neden açılamadığını ipucu söyler
            <IconButton icon="play" label="Sayfayı sitede aç" off="Sayfa yayında değil: sitede açılamaz" />
          ) : (
            <Tooltip label="Sitede aç" side="bottom">
              {/* Düz <a>: genel sayfanın başlıkları ancak yeni bir belgede geçerli olur (next.config.ts) */}
              <a href={current.path} target="_blank" rel="noopener noreferrer" className="pfs-ibtn" aria-label="Sayfayı sitede aç">
                <Icon name="play" size={18} />
              </a>
            </Tooltip>
          )}
        </div>
      </div>
      <div className={cx("pfp-view", device === "mobile" && "is-mobile")}>
        <iframe key={`${currentKey}|${current.updatedAt ?? ""}|${stamp}`} className="pfp-frame" title={`Önizleme: ${current.name}`} src={`${canvas}?view=1&${currentKey}`} />
      </div>
    </div>
  );
}
