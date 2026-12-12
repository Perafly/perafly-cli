"use client";

/*
 * Görünüm alanlarının (`design: true`) sıkı çizimi: blok ve bölüm panellerinin "Tasarım" sekmesi. Her alan arayüz
 * takımının bir panel satırıdır (`Row`): solda adı, sağda denetimi; açıklaması (i) ipucundadır.
 *
 *   seçim, en çok dört seçenek   parçalı seçici. Bilinen adlar simgelidir (boşluk, hizalama, genişlik); simgesiz ve
 *                                adları uzunsa etiketin altında boydan boya
 *   seçim, daha fazlası          açılır seçim
 *   açık/kapalı                  anahtar
 *   sayı                         − / + düğmeli sayı kutusu
 *   metin, adres                 etiketin altında metin kutusu; `anchor` adlı alan "#" ile başlar, bağlantıyı kopyalar
 *   görsel, liste                içerik denetimi (./FieldControl.tsx)
 *
 * Ardışık aynı `group`'u taşıyan alanlar bir gruptur (`DesignGroups`): küçük büyük harfli başlık, altında satırlar.
 */
import { useEffect, useState, type ReactNode } from "react";
import { anchorId } from "../../core/anchor";
import { LIMITS, type Field, type SelectField } from "../../core/types";
import type { IconName } from "../icons";
import { Group, IconButton, NumberBox, Row, Segmented, SelectBox, TextBox, Toggle } from "../shell/ui";
import { FieldControl, type FieldControlProps } from "./FieldControl";
import { asText } from "./shared";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    copied: "Kopyalandı",
    copy: (slug: string) => `#${slug} bağlantısını kopyala`,
    nameFirst: "Önce bir ad yazın",
  },
  en: {
    copied: "Copied",
    copy: (slug: string) => `Copy the #${slug} link`,
    nameFirst: "Enter a name first",
  },
});

/** Bilinen seçim alanlarının simgeleri: alanın adı ve her seçeneğin simgesi. Seçeneklerin hepsi tabloda olmalı */
const ICON_SETS: readonly { name: string; icons: Readonly<Record<string, IconName>> }[] = [
  { name: "gap", icons: { none: "gap-none", small: "gap-small", large: "gap-large" } },
  { name: "align", icons: { top: "valign-top", center: "valign-middle", bottom: "valign-bottom" } },
  { name: "align", icons: { left: "align-left", center: "align-center", right: "align-right" } },
  { name: "width", icons: { container: "inset", full: "full-bleed" } },
];

/** Yan yana parçalı seçicide seçenek adlarının toplam uzunluğu en çok bu kadar: satırda etiketle birlikte sığsın */
const INLINE_CHARS = 12;

/** Boydan boya parçalı seçicide seçenek sayısına göre en uzun adın sınırı (320 piksellik panelde); aşan alan liste olur */
const BLOCK_CHARS: Readonly<Record<number, number>> = { 1: 24, 2: 14, 3: 9, 4: 6 };

const iconsOf = (field: SelectField): Readonly<Record<string, IconName>> | null =>
  ICON_SETS.find((set) => set.name === field.name && field.options.every((option) => option.value in set.icons))?.icons ?? null;

/** Kopyalandı işaretinin süresi */
const COPIED_MS = 1500;

/** "#ad" bağlantısını panoya kopyalar: bir düğmenin adresine yapıştırılır */
function AnchorCopy({ slug }: { slug: string | undefined }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <IconButton
      icon={copied ? "check" : "copy"}
      label={copied ? T.copied : slug ? T.copy(slug) : T.nameFirst}
      size="sm"
      tip="top"
      disabled={!slug}
      onClick={() => {
        if (!slug) return;
        navigator.clipboard?.writeText(`#${slug}`).then(
          () => setCopied(true),
          () => undefined,
        );
      }}
    />
  );
}

/** Tek bir görünüm alanı, takımın panel satırı olarak */
export function DesignRow({ field, value, onChange, id, links, palette }: FieldControlProps): ReactNode {
  switch (field.type) {
    case "select": {
      const { options } = field;
      const current = options.find((option) => option.value === value)?.value ?? options[0]?.value ?? "";
      const icons = iconsOf(field);
      const longest = Math.max(0, ...options.map((option) => option.label.length));
      if (icons === null && longest > (BLOCK_CHARS[options.length] ?? 0)) {
        return (
          <Row label={field.label} info={field.help}>
            <SelectBox label={field.label} value={current} onChange={onChange} options={options} />
          </Row>
        );
      }
      const choices = options.map((option) => ({ value: option.value, label: option.label, icon: icons?.[option.value] }));
      const inline = icons !== null || options.reduce((sum, option) => sum + option.label.length, 0) <= INLINE_CHARS;
      return (
        <Row label={field.label} info={field.help} stack={!inline}>
          <Segmented label={field.label} value={current} onChange={onChange} options={choices} iconOnly={icons !== null} block={!inline} />
        </Row>
      );
    }
    case "boolean":
      return (
        <Row label={field.label} info={field.help} htmlFor={id}>
          <Toggle id={id} checked={value === true} onChange={onChange} label={field.label} />
        </Row>
      );
    case "number": {
      const number = typeof value === "number" && Number.isFinite(value) ? value : (field.min ?? 0);
      return (
        <Row label={field.label} info={field.help}>
          <NumberBox stepper label={field.label} value={number} onChange={onChange} min={field.min} max={field.max} step={field.step} />
        </Row>
      );
    }
    case "text":
    case "url": {
      const text = asText(value);
      const anchor = field.name === "anchor";
      const max = field.type === "text" ? (field.max ?? (field.multiline ? LIMITS.text : LIMITS.line)) : LIMITS.url;
      return (
        <Row label={field.label} info={field.help} stack>
          <TextBox
            id={id}
            size="sm"
            label={field.label}
            value={text}
            onChange={onChange}
            placeholder={field.placeholder}
            maxLength={max}
            multiline={field.type === "text" && field.multiline === true}
            type={field.type === "url" ? "url" : "text"}
            icon={anchor ? "hash" : undefined}
            trailing={anchor ? <AnchorCopy slug={anchorId(text)} /> : undefined}
          />
        </Row>
      );
    }
    default:
      return (
        <div className="pfe-design-field">
          <FieldControl field={field} value={value} onChange={onChange} id={id} links={links} palette={palette} />
        </div>
      );
  }
}

/** Ardışık aynı `group`'u taşıyan alanlar */
const groupsOf = (fields: readonly Field[]): { title: string | undefined; fields: Field[] }[] => {
  const groups: { title: string | undefined; fields: Field[] }[] = [];
  for (const field of fields) {
    const last = groups[groups.length - 1];
    if (last && last.title === field.group) last.fields.push(field);
    else groups.push({ title: field.group, fields: [field] });
  }
  return groups;
};

export interface DesignGroupsProps {
  fields: readonly Field[];
  /** Alan adı → değer; eksik alan varsayılanından gelir (`defaults`) */
  values: Readonly<Record<string, unknown>>;
  defaults: Readonly<Record<string, unknown>>;
  onChange: (name: string, value: unknown) => void;
  /** Girdi kimliklerinin öneki: aynı belgede iki panel açık olsa da kimlikler çakışmaz */
  idPrefix: string;
  links?: FieldControlProps["links"];
  palette?: FieldControlProps["palette"];
}

/** Grubun tek alanı alt alta bir yazı alanıysa grup başlığı yazılmaz: alanın kendi büyük harfli etiketi başlık olur */
const titleOf = (group: { title: string | undefined; fields: Field[] }): string | undefined => {
  const [only] = group.fields;
  return group.fields.length === 1 && (only.type === "text" || only.type === "url") ? undefined : group.title;
};

/** Görünüm alanları, gruplarıyla. Bloğun kendi tasarım bileşeninin çizdiği alanlar (`custom`) burada yoktur */
export function DesignGroups({ fields, values, defaults, onChange, idPrefix, links, palette }: DesignGroupsProps) {
  return groupsOf(fields.filter((field) => !field.custom)).map((group, index) => (
    <Group key={`${index}-${group.title ?? ""}`} title={titleOf(group)}>
      {group.fields.map((field) => (
        <DesignRow key={field.name} field={field} value={values[field.name] ?? defaults[field.name]} onChange={(next) => onChange(field.name, next)} id={`${idPrefix}-${field.name}`} links={links} palette={palette} />
      ))}
    </Group>
  ));
}
