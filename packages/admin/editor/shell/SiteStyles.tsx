"use client";

/*
 * Site Stilleri: yazı tipleri, renk paleti, düğmeler ve formlar. Bütün siteye uygulanır; değişiklik tuvalde hemen
 * görünür, sayfayla birlikte kaydedilir. Yüzen panel değildir: kabuk tuvali küçültür ve bunu sağına yerleştirir
 * (içinde bulunduğu sütunu doldurur).
 *
 * Tema depodadır (`state.theme`); panel kopyasını tutmaz. Her değişiklik temanın yeni hâlinin tamamıyla tek bir
 * `theme` eylemidir; değer o an depodan okunur, böylece bir kaydırıcının art arda gelen değerleri birbirini ezmez.
 * Anahtar ayarın adıdır ("heading.spacing"): aynı ayarın art arda değişimi tek geri alma adımıdır.
 *
 * Görünümler ana görünümden açılır ve "geri" ile döner (yerel durum). Görünüm değişince odak yeni başlığa geçer;
 * geri dönünce açan karta ya da satıra (`data-pfy-to`) döner.
 */
import { useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { DEFAULT_THEME, isDefaultTheme, type SiteTheme } from "../../core/theme";
import { FONT_STACKS } from "../../react/fonts";
import type { Shell } from "../env";
import { useStore } from "../useStore";
import { ActionRow, Button, Group, IconButton, Notice, Row, Segmented, Slider } from "./ui";
import { ColorsView } from "./StylesColors";
import { applyPreset, fontLabel, presetApplied, PRESETS, setButton, SHAPE_OPTIONS, type Edit } from "./StylesData";
import { ButtonTypeControls, FontsView, TypeView, type FontsTarget } from "./StylesFonts";
import { ButtonSample, FieldSample, HomeCard, PickCard, Stage, Swatches, TypeSample } from "./StylesParts";
import "./styles.css";
import { UI_LANG } from "../lang";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    title: "Site stilleri",
    lead: "Bütün sitenin görünümü: her sayfada geçerlidir, sayfayla birlikte kaydedilir.",
    fonts: "Yazı tipleri",
    headings: "Başlıklar",
    paragraphs: "Paragraflar",
    buttonText: "Düğme yazısı",
    colors: "Renkler",
    buttons: "Düğmeler",
    forms: "Formlar",
    shape: "Biçim",
    buttonShape: "Düğme biçimi",
    pad: "İç boşluk",
    padHint: "Düğme yazısının iki yanındaki boşluk.",
    fieldHint: "Formlardaki giriş kutularının köşeleri.",
    fieldShape: "Form kutusu biçimi",
    close: "Site stillerini kapat",
    readOnly: "Rolünüz site stillerini kaydedemiyor: buradaki değişiklikler yalnız bu oturumda görünür.",
    presets: "Hazır görünümler",
    preset: (name: string, heading: string, body: string) => `${name}: ${heading} ve ${body}`,
    and: (heading: string, body: string) => `${heading} ve ${body}`,
    reset: "Varsayılana dön",
  },
  en: {
    title: "Site styles",
    lead: "The look of the whole site: it applies to every page and is saved with the page.",
    fonts: "Fonts",
    headings: "Headings",
    paragraphs: "Paragraphs",
    buttonText: "Button text",
    colors: "Colors",
    buttons: "Buttons",
    forms: "Forms",
    shape: "Shape",
    buttonShape: "Button shape",
    pad: "Padding",
    padHint: "The space on both sides of the button text.",
    fieldHint: "The corners of input boxes in forms.",
    fieldShape: "Form field shape",
    close: "Close site styles",
    readOnly: "Your role can't save site styles: changes here only show in this session.",
    presets: "Preset looks",
    preset: (name: string, heading: string, body: string) => `${name}: ${heading} and ${body}`,
    and: (heading: string, body: string) => `${heading} and ${body}`,
    reset: "Reset to default",
  },
});

export interface SiteStylesProps {
  shell: Shell;
  onClose: () => void;
}

type View = "home" | "fonts" | FontsTarget | "colors" | "buttons" | "forms";

const VIEWS: Readonly<Record<View, { title: string; parent: View | null; lead?: string }>> = {
  home: { title: T.title, parent: null, lead: T.lead },
  fonts: { title: T.fonts, parent: "home" },
  heading: { title: T.headings, parent: "fonts" },
  body: { title: T.paragraphs, parent: "fonts" },
  "button-type": { title: T.buttonText, parent: "fonts" },
  colors: { title: T.colors, parent: "home" },
  buttons: { title: T.buttons, parent: "home" },
  forms: { title: T.forms, parent: "home" },
};

export function SiteStyles({ shell, onClose }: SiteStylesProps): ReactNode {
  const { store } = shell.bridge;
  const theme = useStore(store, (state) => state.theme);
  const [view, setView] = useState<View>("home");
  const root = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const parent = VIEWS[view].parent;

  const edit: Edit = (key, change) => store.dispatch({ type: "theme", theme: change(store.getState().theme), key, at: Date.now() });

  // Odak yeni görünümün başlığına: ekran okuyucu nereye gelindiğini okur. flushSync: başlık odaklanmadan önce çizilmiş olmalı
  const open = (next: View) => {
    flushSync(() => setView(next));
    title.current?.focus();
  };

  const back = () => {
    if (!parent) return;
    const from = view;
    flushSync(() => setView(parent));
    const mark = root.current?.querySelector(`[data-pfy-to="${from}"]`);
    const opener = mark instanceof HTMLButtonElement ? mark : mark?.querySelector("button");
    (opener ?? title.current)?.focus();
  };

  let content: ReactNode;
  switch (view) {
    case "home":
      content = <HomeView theme={theme} edit={edit} open={open} />;
      break;
    case "fonts":
      content = <FontsView theme={theme} edit={edit} open={open} />;
      break;
    case "heading":
    case "body":
      content = <TypeView part={view} theme={theme} edit={edit} />;
      break;
    case "button-type":
      content = (
        <>
          <Stage palette={theme.palette} large>
            <ButtonSample theme={theme} />
          </Stage>
          <ButtonTypeControls theme={theme} edit={edit} />
        </>
      );
      break;
    case "colors":
      content = <ColorsView theme={theme} edit={edit} store={store} />;
      break;
    case "buttons":
      content = (
        <>
          <Stage palette={theme.palette} large>
            <ButtonSample theme={theme} />
          </Stage>
          <Row label={T.shape} stack>
            <Segmented label={T.buttonShape} block options={SHAPE_OPTIONS} value={theme.button.shape} onChange={(shape) => edit("button.shape", setButton({ shape }))} />
          </Row>
          <Row label={T.pad} stack hint={T.padHint}>
            <Slider label={T.pad} value={theme.button.pad} min={60} max={160} unit="%" onChange={(pad) => edit("button.pad", setButton({ pad }))} />
          </Row>
          <Group divider>
            <ButtonTypeControls theme={theme} edit={edit} />
          </Group>
        </>
      );
      break;
    case "forms":
      content = (
        <>
          <Stage palette={theme.palette} large>
            <FieldSample theme={theme} />
          </Stage>
          <Row label={T.shape} stack hint={T.fieldHint}>
            <Segmented label={T.fieldShape} block options={SHAPE_OPTIONS} value={theme.form.shape} onChange={(shape) => edit("form.shape", (current) => ({ ...current, form: { ...current.form, shape } }))} />
          </Row>
        </>
      );
      break;
  }

  return (
    <section ref={root} lang={UI_LANG} className="pfs pfy" aria-label={T.title}>
      <header className="pfy-head">
        {parent ? (
          <Button variant="ghost" icon="chevronLeft" className="pfy-back" onClick={back}>
            {VIEWS[parent].title}
          </Button>
        ) : null}
        <IconButton icon="close" label={T.close} className="pfy-close" onClick={onClose} />
      </header>
      {/* Görünüm değişince gövde yeniden kurulur: kaydırma başa döner */}
      <div key={view} className="pfy-body">
        <h2 ref={title} tabIndex={-1} className="pfy-title">
          {VIEWS[view].title}
        </h2>
        {VIEWS[view].lead ? <p className="pfy-lead">{VIEWS[view].lead}</p> : null}
        {shell.env.styles ? null : (
          <div className="pfy-notice">
            <Notice kind="info">{T.readOnly}</Notice>
          </div>
        )}
        {content}
      </div>
    </section>
  );
}

function HomeView({ theme, edit, open }: { theme: SiteTheme; edit: Edit; open: (view: View) => void }) {
  const presetsId = useId();
  return (
    <>
      <div className="pfy-cards">
        <div className="pfy-box" role="group" aria-labelledby={presetsId}>
          <span id={presetsId} className="pfy-label">
            {T.presets}
          </span>
          <div className="pfy-picks">
            {PRESETS.map((preset) => (
              <PickCard
                key={preset.key}
                label={T.preset(preset.name, fontLabel(preset.pack.heading), fontLabel(preset.pack.body))}
                selected={presetApplied(theme, preset)}
                onClick={() => edit("preset", (current) => applyPreset(current, preset))}
              >
                <span className="pfy-look">
                  <span className="pfy-look-aa" style={{ fontFamily: FONT_STACKS[preset.pack.heading] }}>
                    Aa
                  </span>
                  <Swatches palette={preset.palette} height={24} />
                </span>
                <span className="pfy-pick-name">{preset.name}</span>
              </PickCard>
            ))}
          </div>
        </div>
        <HomeCard label={T.fonts} describe={T.and(fontLabel(theme.heading.font), fontLabel(theme.body.font))} to="fonts" onClick={() => open("fonts")}>
          <TypeSample theme={theme} />
        </HomeCard>
        <HomeCard label={T.colors} to="colors" onClick={() => open("colors")}>
          <Swatches palette={theme.palette} height={40} />
        </HomeCard>
        <HomeCard label={T.buttons} to="buttons" onClick={() => open("buttons")}>
          <Stage palette={theme.palette}>
            <ButtonSample theme={theme} />
          </Stage>
        </HomeCard>
        <HomeCard label={T.forms} to="forms" onClick={() => open("forms")}>
          <Stage palette={theme.palette}>
            <FieldSample theme={theme} />
          </Stage>
        </HomeCard>
      </div>
      <ActionRow label={T.reset} icon="refresh" disabled={isDefaultTheme(theme)} onClick={() => edit("reset", () => DEFAULT_THEME)} />
    </>
  );
}
