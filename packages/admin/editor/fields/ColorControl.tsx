"use client";

/*
 * Renk alanı: takımın renk seçicisi (../shell/ui.tsx `ColorField`), sitenin paletiyle. Değer `#rrggbb`, palet rengi
 * (`@1`…`@5`) ya da boş metindir (renk yok: blok kendi rengini kullanır).
 */
import type { ColorField as ColorFieldDef } from "../../core/types";
import { ColorField } from "../shell/ui";
import { Shell, asText, type ControlProps } from "./shared";

export function ColorControl({ field, value, onChange, id, palette }: ControlProps<ColorFieldDef>) {
  return (
    <Shell id={id} field={field} inline>
      <ColorField value={asText(value)} onChange={onChange} label={field.label} palette={palette} allowNone />
    </Shell>
  );
}
