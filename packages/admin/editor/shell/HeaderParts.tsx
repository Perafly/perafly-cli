"use client";

/*
 * Üst bilgi panelinin parçaları (./HeaderPanel.tsx): yerleşim karoları ve çağrı düğmesinin yazısı ile adresi.
 *
 * Yazı ve adres kutuları yazılırken bir taslak tutar. Depo her değişikliği `normalizeHeader`'dan geçirir: baştaki ve
 * sondaki boşluğu atar, boş yazıyı ve geçersiz adresi varsayılana çevirir. Kutu depodakini gösterseydi yazılan boşluk
 * hemen silinir, kutu boşaltılamaz, yarım adres ("htt") yazılamazdı. Taslak, depodaki değer ondan çıktığı sürece
 * gösterilir; depo başka yerden değişirse (geri alma) depodaki gösterilir. Odak kutudan çıkınca taslak bırakılır.
 * Adres yalnız geçerliyse depoya gider; yarım adres yazılırken düğme eski adresinde kalır.
 */
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { DEFAULT_HEADER, HEADER_LIMITS, normalizeHeader, type HeaderSettings } from "../../core/header";
import type { UrlField } from "../../core/types";
import { safeHref } from "../../core/url";
import { UrlControl } from "../fields/UrlControl";
import { Row, TextBox } from "./ui";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    split: "Menü ortada",
    left: "Menü solda",
    center: "Logo ortada",
    layout: "Yerleşim",
    href: "Düğmenin adresi",
    hrefHelp: "Sitenin bir sayfası (/teklif-al), sayfadaki bir bölüm (#form) ya da https:// ile başlayan bir adres.",
    label: "Düğmenin yazısı",
    labelHint: (fallback: string) => `Boş bırakılırsa düğmede “${fallback}” yazar.`,
  },
  en: {
    split: "Menu centered",
    left: "Menu left",
    center: "Logo centered",
    layout: "Layout",
    href: "Button link",
    hrefHelp: "A page on the site (/contact), a section on the page (#form) or a URL starting with https://.",
    label: "Button text",
    labelHint: (fallback: string) => `If left empty, the button says “${fallback}”.`,
  },
});

type Layout = HeaderSettings["layout"];

const LAYOUTS: readonly { value: Layout; label: string }[] = [
  { value: "split", label: T.split },
  { value: "left", label: T.left },
  { value: "center", label: T.center },
];

/** Yerleşimin şeması: logo (dolu kutu), menü (üç çizgi), düğme (yuvarlak uçlu kutu); "Logo ortada" iki satırdır */
function Sketch({ layout }: { layout: Layout }) {
  return (
    <svg className="pfh2-sketch" viewBox="0 0 72 40" aria-hidden="true" focusable="false">
      <rect className="pfh2-frame" x="0.75" y="0.75" width="70.5" height="38.5" rx="4" />
      {layout === "center" ? (
        <>
          <path className="pfh2-rule" d="M1 23h70" />
          <rect className="pfh2-logo" x="30" y="8" width="12" height="8" rx="1.5" />
          <rect className="pfh2-pill" x="53" y="8" width="12" height="8" rx="4" />
          <path className="pfh2-menu" d="M27 31h4M34 31h4M41 31h4" />
        </>
      ) : (
        <>
          <rect className="pfh2-logo" x="7" y="16" width="12" height="8" rx="1.5" />
          <path className="pfh2-menu" d={layout === "left" ? "M24 20h4M31 20h4M38 20h4" : "M27 20h4M34 20h4M41 20h4"} />
          <rect className="pfh2-pill" x="53" y="16" width="12" height="8" rx="4" />
        </>
      )}
    </svg>
  );
}

/** Üç yerleşim karosu: tek seçimli grup; oklar, Home ve End seçimi değiştirir */
export function HeaderLayouts({ value, onChange }: { value: Layout; onChange: (layout: Layout) => void }) {
  const group = useRef<HTMLDivElement>(null);
  const selected = LAYOUTS.findIndex((item) => item.value === value);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = LAYOUTS.length - 1;
    const from = Math.max(0, selected);
    let next: number;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = from === last ? 0 : from + 1;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = from === 0 ? last : from - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else return;
    event.preventDefault();
    onChange(LAYOUTS[next].value);
    group.current?.querySelectorAll<HTMLButtonElement>("[role='radio']")[next]?.focus();
  };
  return (
    <div ref={group} role="radiogroup" aria-label={T.layout} className="pfh2-layouts" onKeyDown={onKeyDown}>
      {LAYOUTS.map((item, index) => {
        const on = index === selected;
        return (
          <button key={item.value} type="button" role="radio" aria-checked={on} tabIndex={on || (selected === -1 && index === 0) ? 0 : -1} className="pfh2-layout" onClick={() => onChange(item.value)}>
            <Sketch layout={item.value} />
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

const HREF_FIELD: UrlField = {
  type: "url",
  name: "buttonHref",
  label: T.href,
  placeholder: DEFAULT_HEADER.buttonHref,
  help: T.hrefHelp,
};

/** Çağrı düğmesinin yazısı ve adresi; adresin önerileri sitenin sayfalarıdır */
export function HeaderButtonFields({
  header,
  links,
  onChange,
}: {
  header: HeaderSettings;
  links: readonly { href: string; label: string }[];
  onChange: (key: "buttonLabel" | "buttonHref", value: string) => void;
}) {
  const id = useId();
  const [label, setLabel] = useState<string | null>(null);
  const [href, setHref] = useState<string | null>(null);
  const shownLabel = label !== null && normalizeHeader({ ...header, buttonLabel: label }).buttonLabel === header.buttonLabel ? label : header.buttonLabel;
  const shownHref = href !== null && (safeHref(href) === "" || normalizeHeader({ ...header, buttonHref: href }).buttonHref === header.buttonHref) ? href : header.buttonHref;
  return (
    <>
      <div onBlur={() => setLabel(null)}>
        <Row label={T.label} htmlFor={`${id}-label`} stack hint={T.labelHint(DEFAULT_HEADER.buttonLabel)}>
          <TextBox
            id={`${id}-label`}
            value={shownLabel}
            onChange={(text) => {
              setLabel(text);
              onChange("buttonLabel", text);
            }}
            label={T.label}
            placeholder={DEFAULT_HEADER.buttonLabel}
            maxLength={HEADER_LIMITS.label}
            size="sm"
          />
        </Row>
      </div>
      <div className="pfh2-field" onBlur={() => setHref(null)}>
        <UrlControl
          field={HREF_FIELD}
          value={shownHref}
          onChange={(next) => {
            const text = typeof next === "string" ? next : "";
            setHref(text);
            if (safeHref(text)) onChange("buttonHref", text);
          }}
          id={`${id}-href`}
          links={links}
        />
      </div>
    </>
  );
}
