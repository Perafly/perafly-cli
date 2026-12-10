"use client";

/*
 * Seçim. En çok üç kısa seçenek boydan boya bölmeli bir denetimdir (hizalama, genişlik): hepsi bir bakışta görünür,
 * tek tıkla değişir. Daha fazlası ya da uzun adlısı açılır listedir. İkisi de arayüz takımınındır.
 *
 * Belgedeki değer seçeneklerden biri değilse ilk seçenek seçili görünür: sayfa da onu çizer (normalize.ts).
 */
import type { SelectField } from "../../core/types";
import { Segmented, SelectBox } from "../shell/ui";
import { Shell, type ControlProps } from "./shared";

/** Bölmeli denetimde bir seçeneğin adı en çok bu kadar karakter: 278 piksellik sütunda üç bölme yan yana sığsın */
const SHORT: Readonly<Record<number, number>> = { 1: 24, 2: 14, 3: 9 };

export function SelectControl({ field, value, onChange, id }: ControlProps<SelectField>) {
  const { options } = field;
  const current = options.find((option) => option.value === value)?.value ?? options[0]?.value ?? "";
  const segmented = options.length > 0 && options.length <= 3 && options.every((option) => option.label.length <= SHORT[options.length]);
  return (
    <Shell id={id} field={field} group={Boolean(field.help)}>
      {segmented ? (
        <Segmented block label={field.label} value={current} onChange={onChange} options={options} />
      ) : (
        <SelectBox block label={field.label} value={current} onChange={onChange} options={options} />
      )}
    </Shell>
  );
}
