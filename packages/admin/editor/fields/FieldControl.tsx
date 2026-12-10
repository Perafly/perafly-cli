"use client";

/*
 * Sayfa düzenleyicisinin sağ panelindeki bir alan: etiketi, denetimi ve açıklaması. Denetim alanın türünden seçilir
 * (../../core/types.ts `Field`); tanınmayan tür hiçbir şey çizmez.
 *
 *   <FieldControl field={field} value={block.props[field.name]} onChange={(next) => setProp(block.id, field.name, next)} id={`f-${block.id}-${field.name}`} links={pages} />
 *
 * Denetimler denetimlidir: gösterdikleri her zaman `value`'dur, onu hiç değiştirmezler; her düzenleme alanın yeni
 * değerinin tamamıyla `onChange`'i çağırır (listede yeni dizi ve yeni satır nesneleri). Ebeveyn geleni saklayıp
 * bileşeni aynı olayın içinde yeni değerle yeniden çizer; yazarken imlecin yerinde kalması buna dayanır.
 *
 * Denetimler düzenleyicinin arayüz takımıyla kurulur (../shell/ui.tsx: anahtar, parçalı seçici, açılır seçim, düğme,
 * menü) ve `.pfs` sınıflı bir atanın içinde çizilir; kendi parçalarının görünüşü fields.css'tedir, renk ve ölçüleri
 * takımın değişkenlerinden (--pfs-*) alır.
 */
import type { ReactNode } from "react";
import type { Field } from "../../core/types";
import type { Palette } from "../shell/ui";
import { ListControl } from "./ListControl";
import { ScalarControl } from "./ScalarControl";
import "./fields.css";

export interface FieldControlProps {
  field: Field;
  /** The field's current value from the document; treat it as untrusted (may have the wrong shape) */
  value: unknown;
  /** Called with the complete new value of the field: string, number, boolean, { src, alt }, or an array of row objects */
  onChange: (value: unknown) => void;
  /** Unique id prefix for label/control association */
  id: string;
  /** Site pages offered as suggestions for url fields */
  links?: readonly { href: string; label: string }[];
  /** The site palette offered in color fields */
  palette?: Palette;
}

/** One field: label, control, help text */
export function FieldControl({ field, ...rest }: FieldControlProps): ReactNode {
  return field.type === "list" ? <ListControl field={field} {...rest} /> : <ScalarControl field={field} {...rest} />;
}
