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
import { paletteLabels } from "../../core/theme";
import type { PanelSpot, Shell } from "../env";
import { useStore } from "../useStore";
import { HeaderButtonFields, HeaderLayouts } from "./HeaderParts";
import { Button, ColorField, FloatingPanel, Group, Row, Segmented, Slider, Tabs, Toggle } from "./ui";
import "./header.css";
import { socialLinks } from "@site/data";
import { UI_LANG } from "../lang";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    items: "Ögeler",
    design: "Tasarım",
    color: "Renk",
    contained: "Kenar boşluklu",
    full: "Tam genişlik",
    auto: "Otomatik",
    solid: "Düz",
    gradient: "Geçişli",
    light: "Açık",
    dark: "Koyu",
    custom: "Özel",
    strip: "Bilgi şeridi",
    stripHint: "Adres, çalışma saatleri ve telefon; geniş ekranlarda en üstte durur.",
    whatsapp: "WhatsApp düğmesi",
    social: "Sosyal bağlantılar",
    noSocial: "Site ayarlarında sosyal medya adresi yok: eklenene dek simge görünmez.",
    button: "Düğme",
    layout: "Yerleşim",
    size: "Boyut",
    height: "Yükseklik",
    width: "Genişlik",
    sticky: "Sabit üst bilgi",
    stickyHint: "Sayfa kaydırılırken ekranın üstünde kalır.",
    logo: "Logo",
    logoSize: "Logo boyutu",
    logoHeight: "Logonun yüksekliği",
    logoHint: "Masaüstündeki yüksekliği; dar ekranlarda orantılı küçülür.",
    autoFill: (dark: boolean) => `Sayfanın üstünde saydam; sayfa kaydırılınca ${dark ? "açık" : "koyu"}, buzlu bir zemin alır.`,
    fill: "Zemin",
    startColor: "Başlangıç rengi",
    fillColor: "Zeminin rengi",
    endColor: "Bitiş rengi",
    angle: "Açı",
    angleLabel: "Geçişin açısı",
    text: "Yazı",
    textColor: "Yazı rengi",
    textHint: "Koyu zeminde açık, açık zeminde koyu yazı okunur.",
    header: "Üst bilgi",
    settings: "Üst bilgi ayarları",
    reset: "Varsayılana dön",
  },
  en: {
    items: "Elements",
    design: "Design",
    color: "Color",
    contained: "With margins",
    full: "Full width",
    auto: "Auto",
    solid: "Solid",
    gradient: "Gradient",
    light: "Light",
    dark: "Dark",
    custom: "Custom",
    strip: "Info bar",
    stripHint: "Address, opening hours and phone; shown at the very top on wide screens.",
    whatsapp: "WhatsApp button",
    social: "Social links",
    noSocial: "Site settings have no social media links, so no icons show until you add some.",
    button: "Button",
    layout: "Layout",
    size: "Size",
    height: "Height",
    width: "Width",
    sticky: "Sticky header",
    stickyHint: "Stays at the top of the screen while the page scrolls.",
    logo: "Logo",
    logoSize: "Logo size",
    logoHeight: "Logo height",
    logoHint: "Its height on desktop; it scales down on narrow screens.",
    autoFill: (dark: boolean) => `Transparent at the top of the page; when the page scrolls, it gets a ${dark ? "light" : "dark"} frosted background.`,
    fill: "Background",
    startColor: "Start color",
    fillColor: "Background color",
    endColor: "End color",
    angle: "Angle",
    angleLabel: "Gradient angle",
    text: "Text",
    textColor: "Text color",
    textHint: "Light text reads well on a dark background, dark text on a light one.",
    header: "Header",
    settings: "Header settings",
    reset: "Reset to default",
  },
});

/** Paletin renklerinin adları, arayüzün dilinde */
const PALETTE_NAMES = paletteLabels(UI_LANG);

export interface HeaderPanelProps {
  shell: Shell;
  at: PanelSpot;
  onClose: () => void;
}

type HeaderTab = "items" | "design" | "color";

const TABS: readonly { id: HeaderTab; label: string }[] = [
  { id: "items", label: T.items },
  { id: "design", label: T.design },
  { id: "color", label: T.color },
];

const HEIGHTS: readonly { value: HeaderSettings["height"]; label: string }[] = [
  { value: "s", label: "S" },
  { value: "m", label: "M" },
  { value: "l", label: "L" },
];

const WIDTHS: readonly { value: HeaderSettings["width"]; label: string }[] = [
  { value: "container", label: T.contained },
  { value: "full", label: T.full },
];

const FILLS: readonly { value: HeaderSettings["fill"]; label: string }[] = [
  { value: "auto", label: T.auto },
  { value: "solid", label: T.solid },
  { value: "gradient", label: T.gradient },
];

const TEXTS: readonly { value: HeaderSettings["text"]; label: string }[] = [
  { value: "light", label: T.light },
  { value: "dark", label: T.dark },
];

const LOGO_MODES: readonly { value: "auto" | "custom"; label: string }[] = [
  { value: "auto", label: T.auto },
  { value: "custom", label: T.custom },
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
  const palette = theme.palette.map((color, index) => ({ token: `@${index + 1}`, color, label: PALETTE_NAMES[index] }));
  const hasSocial = socialLinks(env.source).length > 0;

  let body: ReactNode;
  if (tab === "items") {
    body = (
      <>
        <Group>
          <Row label={T.strip} htmlFor={`${id}-strip`} hint={T.stripHint}>
            <Toggle id={`${id}-strip`} checked={header.strip} onChange={(on) => set("strip", on)} label={T.strip} />
          </Row>
          <Row label={T.whatsapp} htmlFor={`${id}-whatsapp`}>
            <Toggle id={`${id}-whatsapp`} checked={header.whatsapp} onChange={(on) => set("whatsapp", on)} label={T.whatsapp} />
          </Row>
          <Row label={T.social} htmlFor={`${id}-social`} hint={hasSocial ? undefined : T.noSocial}>
            <Toggle id={`${id}-social`} checked={header.social} onChange={(on) => set("social", on)} label={T.social} />
          </Row>
          <Row label={T.button} htmlFor={`${id}-button`}>
            <Toggle id={`${id}-button`} checked={header.button} onChange={(on) => set("button", on)} label={T.button} />
          </Row>
        </Group>
        {header.button ? (
          <Group title={T.button}>
            <HeaderButtonFields header={header} links={env.links} onChange={(key, value) => set(key, value)} />
          </Group>
        ) : null}
      </>
    );
  } else if (tab === "design") {
    body = (
      <>
        <Group title={T.layout}>
          <HeaderLayouts value={header.layout} onChange={(layout) => set("layout", layout)} />
        </Group>
        <Group title={T.size}>
          <Row label={T.height}>
            <Segmented options={HEIGHTS} value={header.height} onChange={(height) => set("height", height)} label={T.height} size="sm" />
          </Row>
          <Row label={T.width} stack>
            <Segmented options={WIDTHS} value={header.width} onChange={(width) => set("width", width)} label={T.width} block />
          </Row>
          <Row label={T.sticky} htmlFor={`${id}-sticky`} hint={T.stickyHint}>
            <Toggle id={`${id}-sticky`} checked={header.sticky} onChange={(on) => set("sticky", on)} label={T.sticky} />
          </Row>
        </Group>
        <Group title={T.logo}>
          <Row label={T.logoSize}>
            <Segmented options={LOGO_MODES} value={header.logo ? "custom" : "auto"} onChange={(mode) => set("logo", mode === "auto" ? 0 : header.logo || AUTO_LOGO)} label={T.logoSize} size="sm" />
          </Row>
          {header.logo ? (
            <Row label={T.logoHeight} stack hint={T.logoHint}>
              <Slider value={header.logo} min={HEADER_LIMITS.logoMin} max={HEADER_LIMITS.logoMax} unit="px" onChange={(logo) => set("logo", logo)} label={T.logoHeight} />
            </Row>
          ) : null}
        </Group>
      </>
    );
  } else {
    const fillHint =
      header.fill === "auto" ? T.autoFill(header.text === "dark") : undefined;
    body = (
      <>
        <Group>
          <Row label={T.fill} stack hint={fillHint}>
            <Segmented options={FILLS} value={header.fill} onChange={(fill) => set("fill", fill)} label={T.fill} block />
          </Row>
          {header.fill === "auto" ? null : (
            <Row label={header.fill === "gradient" ? T.startColor : T.color}>
              <ColorField value={header.color} onChange={(color) => set("color", color)} label={header.fill === "gradient" ? T.startColor : T.fillColor} palette={palette} />
            </Row>
          )}
          {header.fill === "gradient" ? (
            <>
              <Row label={T.endColor}>
                <ColorField value={header.color2} onChange={(color) => set("color2", color)} label={T.endColor} palette={palette} />
              </Row>
              <Row label={T.angle} stack>
                <Slider value={header.angle} min={0} max={359} unit="°" onChange={(angle) => set("angle", angle)} label={T.angleLabel} />
              </Row>
            </>
          ) : null}
        </Group>
        <Group title={T.text}>
          <Row label={T.textColor} hint={T.textHint}>
            <Segmented options={TEXTS} value={header.text} onChange={(text) => set("text", text)} label={T.textColor} size="sm" />
          </Row>
        </Group>
      </>
    );
  }

  return (
    <FloatingPanel
      label={T.header}
      initial={at}
      height={500}
      onClose={onClose}
      header={<Tabs label={T.settings} value={tab} onChange={setTab} tabs={TABS} />}
      footer={
        <Button variant="ghost" size="sm" icon="refresh" disabled={isDefaultHeader(header)} onClick={reset}>
          {T.reset}
        </Button>
      }
    >
      <div className="pfh2-body" key={tab}>
        {body}
      </div>
    </FloatingPanel>
  );
}
