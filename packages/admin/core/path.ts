/*
 * Alan yolu: bir bloğun ayarları içinde tek bir değerin adresi.
 *
 *   "title"            `title` alanı
 *   "items.2.label"    `items` listesinin üçüncü ögesinin `label` alt alanı
 *
 * Tuvalde yerinde yazılan metin bu yolla işaretlenir (`data-f`; ../react/types.ts `mark`) ve bu yolla okunup
 * yazılır.
 */
import type { AnyMeta, ListItem, Props, ScalarField } from "./types";

export interface FieldPath {
  /** Alanın adı */
  name: string;
  /** Liste alanında ögenin sırası ve alt alanın adı */
  index?: number;
  sub?: string;
}

export const parsePath = (path: string): FieldPath | null => {
  const parts = path.split(".");
  if (parts.length === 1 && parts[0]) return { name: parts[0] };
  if (parts.length === 3 && parts[0] && /^\d{1,4}$/.test(parts[1]) && parts[2]) return { name: parts[0], index: Number(parts[1]), sub: parts[2] };
  return null;
};

/** Liste ögesindeki bir alt alanın yolu */
export const listPath = (name: string, index: number, sub: string): string => `${name}.${index}.${sub}`;

/** Yolun gösterdiği alanın tanımı; yol tek değerli bir alanı göstermiyorsa `null` */
export const fieldAt = (meta: AnyMeta, path: string): ScalarField | null => {
  const parsed = parsePath(path);
  if (!parsed) return null;
  const field = meta.fields.find((entry) => entry.name === parsed.name);
  if (!field) return null;
  if (parsed.sub === undefined) return field.type === "list" ? null : field;
  return field.type === "list" ? (field.fields.find((entry) => entry.name === parsed.sub) ?? null) : null;
};

const items = (props: Props, name: string): readonly ListItem[] => {
  const value = props[name];
  return Array.isArray(value) ? (value as ListItem[]) : [];
};

/** Yoldaki değer; yol hiçbir şeyi göstermiyorsa `undefined` */
export const valueAt = (props: Props, path: string): unknown => {
  const parsed = parsePath(path);
  if (!parsed) return undefined;
  if (parsed.sub === undefined || parsed.index === undefined) return props[parsed.name];
  return items(props, parsed.name)[parsed.index]?.[parsed.sub];
};

/**
 * Yoldaki değeri değiştiren ayar yaması (`props` eylemine verilir). Liste ögesinde liste yeniden kurulur, öteki
 * ögeler aynı nesne kalır. Yol olmayan bir ögeyi gösteriyorsa `null`.
 */
export const patchAt = (props: Props, path: string, value: unknown): Props | null => {
  const parsed = parsePath(path);
  if (!parsed) return null;
  if (parsed.sub === undefined || parsed.index === undefined) return { [parsed.name]: value };
  const list = items(props, parsed.name);
  const { index, sub } = parsed;
  if (index >= list.length) return null;
  return { [parsed.name]: list.map((item, at) => (at === index ? { ...item, [sub]: value } : item)) };
};
