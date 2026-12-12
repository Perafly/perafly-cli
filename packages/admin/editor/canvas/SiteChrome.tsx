"use client";

/*
 * Tuvalde düzenlenmeyen parçaların üstündeki örtü: sitenin üst bilgisi, alt bilgisi ve (alt bilgi düzenlenirken)
 * sayfa. Canvas.tsx onları `inert` çizer; üzerine gelindiğinde koyu bir örtü ve ortasında bir düğme belirir. Düğme
 * kabuğa bir komut gönderir (`bridge.command`): üst bilginin panelini açar, alt bilgiyi ya da sayfayı düzenlenir yapar.
 * Örtü imleci tutar: altındaki bölüm seçilmez.
 */
import type { Bridge, Box } from "../bridge";
import { Button } from "../shell/ui";
import type { SitePart } from "./frame";
import { texts } from "../../i18n";

const LABEL: Record<SitePart, string> = texts({
  tr: { header: "Site üst bilgisini düzenle", footer: "Site alt bilgisini düzenle", page: "Sayfayı düzenle" },
  en: { header: "Edit site header", footer: "Edit site footer", page: "Edit page" },
});

export function SiteChrome({ bridge, part, box, onLeave }: { bridge: Bridge; part: SitePart; box: Box; onLeave: () => void }) {
  return (
    <div className="pfb-site pfb-live" style={box} onPointerLeave={onLeave}>
      <Button variant="card" upper icon="pencil" onClick={() => bridge.command(part)}>
        {LABEL[part]}
      </Button>
    </div>
  );
}
