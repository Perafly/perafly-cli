"use client";

/*
 * Üst bilginin paneli: tuvalde üst bilginin "Site üst bilgisini düzenle" düğmesi açar (`ui.panel = { kind: "header" }`).
 * Değişiklikler depoya `header` eylemiyle gider (geri alınabilir; aynı ayarın bir saniye içindeki değişimleri tek
 * adımdır) ve düzenleyicinin "Kaydet"iyle sayfayla birlikte kaydedilir. Tuval üst bilgiyi kaydedilmemiş ayarlarla hemen
 * çizer (components/layout/Header.tsx); ayarlar sitenin bütün sayfalarına uygulanır.
 *
 * Sekmeler: "Ögeler" (bilgi şeridi, WhatsApp, sosyal bağlantılar, çağrı düğmesi, yazısı ve adresi), "Tasarım"
 * (yerleşim, yükseklik, genişlik, sabitlik, logo boyu) ve "Renk" (zemin, renkleri, geçişin açısı, yazı rengi). Altta
 * "Varsayılana dön" bütün ayarları koddaki hâline döndürür: tek eylem, tek geri alma adımı.
 *
 * Tuvale tıklamak bu paneli kapatmaz (yalnız bölüm panelleri kapanır): kapatma düğmesi başlıktadır, Esc de kapatır.
 */
import { useId, useState, type ReactNode } from "react";
import { DEFAULT_HEADER, HEADER_LIMITS, isDefaultHeader, type HeaderSettings } from "../../core/header";
import { PALETTE_LABELS } from "../../core/theme";
import type { PanelSpot, Shell } from "../env";
import { useStore } from "../useStore";
import { HeaderButtonFields, HeaderLayouts } from "./HeaderParts";
import { Button, ColorField, FloatingPanel, Group, Row, Segmented, Slider, Tabs, Toggle } from "./ui";
import "./header.css";
import { socialLinks } from "@site/data";

export interface HeaderPanelProps {
  shell: Shell;
  at: PanelSpot;
  onClose: () => void;
}

type HeaderTab = "items" | "design" | "color";

const TABS: readonly { id: HeaderTab; label: string }[] = [
  { id: "items", label: "Ögeler" },
  { id: "design", label: "Tasarım" },
  { id: "color", label: "Renk" },
];

const HEIGHTS: readonly { value: HeaderSettings["height"]; label: string }[] = [
  { value: "s", label: "S" },
  { value: "m", label: "M" },
  { value: "l", label: "L" },
];

const WIDTHS: readonly { value: HeaderSettings["width"]; label: string }[] = [
  { value: "container", label: "Kenar boşluklu" },
  { value: "full", label: "Tam genişlik" },
];

const FILLS: readonly { value: HeaderSettings["fill"]; label: string }[] = [
  { value: "auto", label: "Otomatik" },
  { value: "solid", label: "Düz" },
  { value: "gradient", label: "Geçişli" },
];

const TEXTS: readonly { value: HeaderSettings["text"]; label: string }[] = [
  { value: "light", label: "Açık" },
  { value: "dark", label: "Koyu" },
];

const LOGO_MODES: readonly { value: "auto" | "custom"; label: string }[] = [
  { value: "auto", label: "Otomatik" },
  { value: "custom", label: "Özel" },
];

/** Koddaki logonun masaüstündeki boyu (components/layout/Header.tsx `lg:h-8.5`): "Özel"e geçince kaydırıcı buradan başlar */
const AUTO_LOGO = 34;

export function HeaderPanel({ shell, at, onClose }: HeaderPanelProps): ReactNode {
  const { bridge, env } = shell;
  const { store } = bridge;
  const header = useStore(store, (state) => state.header);
  const theme = useStore(store, (state) => state.theme);
  const [tab, setTab] = useState<HeaderTab>("items");
  const id = useId();

  /** Bir ayarı değiştirir. Depodaki o anki ayarların üstüne yazar: art arda gelen değişiklikler birbirini ezmez */
  const set = <K extends keyof HeaderSettings>(key: K, value: HeaderSettings[K]) => {
    store.dispatch({ type: "header", header: { ...store.getState().header, [key]: value }, key, at: Date.now() });
  };
  const reset = () => store.dispatch({ type: "header", header: DEFAULT_HEADER, key: "reset", at: Date.now() });
  const palette = theme.palette.map((color, index) => ({ token: `@${index + 1}`, color, label: PALETTE_LABELS[index] }));
  const hasSocial = socialLinks(env.source).length > 0;

  let body: ReactNode;
  if (tab === "items") {
    body = (
      <>
        <Group>
          <Row label="Bilgi şeridi" htmlFor={`${id}-strip`} hint="Adres, çalışma saatleri ve telefon; geniş ekranlarda en üstte durur.">
            <Toggle id={`${id}-strip`} checked={header.strip} onChange={(on) => set("strip", on)} label="Bilgi şeridi" />
          </Row>
          <Row label="WhatsApp düğmesi" htmlFor={`${id}-whatsapp`}>
            <Toggle id={`${id}-whatsapp`} checked={header.whatsapp} onChange={(on) => set("whatsapp", on)} label="WhatsApp düğmesi" />
          </Row>
          <Row label="Sosyal bağlantılar" htmlFor={`${id}-social`} hint={hasSocial ? undefined : "Site ayarlarında sosyal medya adresi yok: eklenene dek simge görünmez."}>
            <Toggle id={`${id}-social`} checked={header.social} onChange={(on) => set("social", on)} label="Sosyal bağlantılar" />
          </Row>
          <Row label="Düğme" htmlFor={`${id}-button`}>
            <Toggle id={`${id}-button`} checked={header.button} onChange={(on) => set("button", on)} label="Düğme" />
          </Row>
        </Group>
        {header.button ? (
          <Group title="Düğme">
            <HeaderButtonFields header={header} links={env.links} onChange={(key, value) => set(key, value)} />
          </Group>
        ) : null}
      </>
    );
  } else if (tab === "design") {
    body = (
      <>
        <Group title="Yerleşim">
          <HeaderLayouts value={header.layout} onChange={(layout) => set("layout", layout)} />
        </Group>
        <Group title="Boyut">
          <Row label="Yükseklik">
            <Segmented options={HEIGHTS} value={header.height} onChange={(height) => set("height", height)} label="Yükseklik" size="sm" />
          </Row>
          <Row label="Genişlik" stack>
            <Segmented options={WIDTHS} value={header.width} onChange={(width) => set("width", width)} label="Genişlik" block />
          </Row>
          <Row label="Sabit üst bilgi" htmlFor={`${id}-sticky`} hint="Sayfa kaydırılırken ekranın üstünde kalır.">
            <Toggle id={`${id}-sticky`} checked={header.sticky} onChange={(on) => set("sticky", on)} label="Sabit üst bilgi" />
          </Row>
        </Group>
        <Group title="Logo">
          <Row label="Logo boyutu">
            <Segmented options={LOGO_MODES} value={header.logo ? "custom" : "auto"} onChange={(mode) => set("logo", mode === "auto" ? 0 : header.logo || AUTO_LOGO)} label="Logo boyutu" size="sm" />
          </Row>
          {header.logo ? (
            <Row label="Logonun yüksekliği" stack hint="Masaüstündeki yüksekliği; dar ekranlarda orantılı küçülür.">
              <Slider value={header.logo} min={HEADER_LIMITS.logoMin} max={HEADER_LIMITS.logoMax} unit="px" onChange={(logo) => set("logo", logo)} label="Logonun yüksekliği" />
            </Row>
          ) : null}
        </Group>
      </>
    );
  } else {
    const fillHint =
      header.fill === "auto" ? `Sayfanın üstünde saydam; sayfa kaydırılınca ${header.text === "dark" ? "açık" : "koyu"}, buzlu bir zemin alır.` : undefined;
    body = (
      <>
        <Group>
          <Row label="Zemin" stack hint={fillHint}>
            <Segmented options={FILLS} value={header.fill} onChange={(fill) => set("fill", fill)} label="Zemin" block />
          </Row>
          {header.fill === "auto" ? null : (
            <Row label={header.fill === "gradient" ? "Başlangıç rengi" : "Renk"}>
              <ColorField value={header.color} onChange={(color) => set("color", color)} label={header.fill === "gradient" ? "Başlangıç rengi" : "Zeminin rengi"} palette={palette} />
            </Row>
          )}
          {header.fill === "gradient" ? (
            <>
              <Row label="Bitiş rengi">
                <ColorField value={header.color2} onChange={(color) => set("color2", color)} label="Bitiş rengi" palette={palette} />
              </Row>
              <Row label="Açı" stack>
                <Slider value={header.angle} min={0} max={359} unit="°" onChange={(angle) => set("angle", angle)} label="Geçişin açısı" />
              </Row>
            </>
          ) : null}
        </Group>
        <Group title="Yazı">
          <Row label="Yazı rengi" hint="Koyu zeminde açık, açık zeminde koyu yazı okunur.">
            <Segmented options={TEXTS} value={header.text} onChange={(text) => set("text", text)} label="Yazı rengi" size="sm" />
          </Row>
        </Group>
      </>
    );
  }

  return (
    <FloatingPanel
      label="Üst bilgi"
      initial={at}
      height={500}
      onClose={onClose}
      header={<Tabs label="Üst bilgi ayarları" value={tab} onChange={setTab} tabs={TABS} />}
      footer={
        <Button variant="ghost" size="sm" icon="refresh" disabled={isDefaultHeader(header)} onClick={reset}>
          Varsayılana dön
        </Button>
      }
    >
      <div className="pfh2-body" key={tab}>
        {body}
      </div>
    </FloatingPanel>
  );
}
