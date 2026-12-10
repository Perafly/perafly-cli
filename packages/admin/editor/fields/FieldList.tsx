"use client";

/*
 * İçerik alanlarının listesi: blok ve bölüm panellerinin "İçerik" sekmesi. Üstte bloğun notu (içeriği başka yerden
 * geliyorsa nereden geldiği), altında her alan için bir denetim (./FieldControl.tsx), alt alta.
 */
import type { Field } from "../../core/types";
import { Notice } from "../shell/ui";
import { FieldControl, type FieldControlProps } from "./FieldControl";

export interface FieldListProps {
  fields: readonly Field[];
  /** Alan adı → değer; eksik alan varsayılanından gelir (`defaults`) */
  values: Readonly<Record<string, unknown>>;
  defaults: Readonly<Record<string, unknown>>;
  onChange: (name: string, value: unknown) => void;
  /** Girdi kimliklerinin öneki */
  idPrefix: string;
  links?: FieldControlProps["links"];
  /** Bloğun notu (`BlockMeta.note`) */
  note?: string;
  palette?: FieldControlProps["palette"];
}

/** Bloğun kendi tasarım bileşeninin çizdiği alanlar (`custom`) listede yoktur */
export function FieldList({ fields, values, defaults, onChange, idPrefix, links, note, palette }: FieldListProps) {
  return (
    <div className="pfe-fields">
      {note ? <Notice kind="info">{note}</Notice> : null}
      {fields
        .filter((field) => !field.custom)
        .map((field) => (
          <FieldControl key={field.name} field={field} value={values[field.name] ?? defaults[field.name]} onChange={(next) => onChange(field.name, next)} id={`${idPrefix}-${field.name}`} links={links} palette={palette} />
        ))}
    </div>
  );
}
