"use client";

/*
 * Tek değerli bir alanın denetimi, türüne göre. FieldControl ve listenin satırları (ListControl) buradan çizer.
 * Tanınmayan tür hiçbir şey çizmez: kodda artık olmayan bir alan tanımı panelde boşluk bırakmaz.
 */
import type { ScalarField } from "../../core/types";
import { BooleanControl } from "./BooleanControl";
import { ColorControl } from "./ColorControl";
import { ImageControl } from "./ImageControl";
import { NumberControl } from "./NumberControl";
import { SelectControl } from "./SelectControl";
import type { ControlProps } from "./shared";
import { TextControl } from "./TextControl";
import { UrlControl } from "./UrlControl";

export function ScalarControl({ field, ...rest }: ControlProps<ScalarField>) {
  switch (field.type) {
    case "text":
      return <TextControl field={field} {...rest} />;
    case "url":
      return <UrlControl field={field} {...rest} />;
    case "number":
      return <NumberControl field={field} {...rest} />;
    case "boolean":
      return <BooleanControl field={field} {...rest} />;
    case "select":
      return <SelectControl field={field} {...rest} />;
    case "image":
      return <ImageControl field={field} {...rest} />;
    case "color":
      return <ColorControl field={field} {...rest} />;
    default:
      return null;
  }
}
