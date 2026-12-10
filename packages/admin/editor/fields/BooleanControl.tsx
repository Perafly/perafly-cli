"use client";

/*
 * Açık/kapalı: etiketin sağında arayüz takımının anahtarı. Anahtar bir düğmedir (`role="switch"`): Boşluk ve Enter ile
 * değişir, etikete tıklamak da değiştirir. Açıklaması olan alan bir gruptur: açıklama grubun açıklaması olarak okunur.
 */
import type { BooleanField } from "../../core/types";
import { Toggle } from "../shell/ui";
import { Shell, type ControlProps } from "./shared";

export function BooleanControl({ field, value, onChange, id }: ControlProps<BooleanField>) {
  return <Shell id={id} field={field} labelFor={id} group={Boolean(field.help)} inline aside={<Toggle id={id} checked={value === true} onChange={onChange} label={field.label} />} />;
}
