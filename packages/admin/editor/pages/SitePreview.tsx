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
import { texts } from "../../i18n";

const T = texts({
  tr: {
    builtin: "Sayfa · Koddaki hâli",
    draft: "Sayfa · Taslak",
    published: "Sayfa · Yayında",
    changed: "Sayfa · Yayında, değişiklik var",
    desktop: "Masaüstü görünümü",
    mobile: "Telefon görünümü",
    edit: "Düzenle",
    width: "Önizleme genişliği",
    styles: "Site stilleri",
    open: "Sayfayı sitede aç",
    unpublished: "Sayfa yayında değil: sitede açılamaz",
    openShort: "Sitede aç",
    frame: (name: string) => `Önizleme: ${name}`,
  },
  en: {
    builtin: "Page · From code",
    draft: "Page · Draft",
    published: "Page · Published",
    changed: "Page · Published, has changes",
    desktop: "Desktop view",
    mobile: "Phone view",
    edit: "Edit",
    width: "Preview width",
    styles: "Site styles",
    open: "Open page on site",
    unpublished: "The page isn't published, so it can't be opened on the site",
    openShort: "Open on site",
    frame: (name: string) => `Preview: ${name}`,
  },
});

/** Sayfayı belirten sorgu: düzenleyicinin, önizlemenin ve bu ekranın adreslerinde aynıdır */
export const queryOf = (page: Pick<PageSummary, "builtin" | "path" | "recordId">): string => (page.builtin || page.recordId === null ? `path=${encodeURIComponent(page.path)}` : `id=${encodeURIComponent(page.recordId)}`);

/** Önizleme çubuğunun ikinci satırı */
const STATUS_LINE: Record<PageStatus, string> = {
  builtin: T.builtin,
  draft: T.draft,
  published: T.published,
  changed: T.changed,
};

const DEVICES = [
  { value: "desktop", label: T.desktop, icon: "desktop" },
  { value: "mobile", label: T.mobile, icon: "mobile" },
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
          <LinkButton href={`${editor}?${currentKey}`}>{T.edit}</LinkButton>
        </div>
        <div className="pfp-title">
          <p className="pfp-title-name">{current.name}</p>
          <p className="pfp-title-status">{STATUS_LINE[current.status]}</p>
        </div>
        <div className="pfp-tools">
          <Segmented iconOnly label={T.width} value={device} onChange={setDevice} options={DEVICES} />
          {styles ? <IconLink href={`${editor}?${currentKey}&panel=styles`} icon="brush" label={T.styles} /> : null}
          {current.status === "draft" ? (
            // Etkin değil ama odaklanabilir: neden açılamadığını ipucu söyler
            <IconButton icon="play" label={T.open} off={T.unpublished} />
          ) : (
            <Tooltip label={T.openShort} side="bottom">
              {/* Düz <a>: genel sayfanın başlıkları ancak yeni bir belgede geçerli olur (next.config.ts) */}
              <a href={current.path} target="_blank" rel="noopener noreferrer" className="pfs-ibtn" aria-label={T.open}>
                <Icon name="play" size={18} />
              </a>
            </Tooltip>
          )}
        </div>
      </div>
      <div className={cx("pfp-view", device === "mobile" && "is-mobile")}>
        <iframe key={`${currentKey}|${current.updatedAt ?? ""}|${stamp}`} className="pfp-frame" title={T.frame(current.name)} src={`${canvas}?view=1&${currentKey}`} />
      </div>
    </div>
  );
}
