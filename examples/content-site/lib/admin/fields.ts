/*
 * A record form made from the collection's schema.
 *
 * The panel does not know the collections in advance: it asks the API for their fields (`collections.get`) and builds
 * the form from that, so a field added with `perafly data apply` shows up here without a code change.
 *
 * This file is the form's logic, with no React and no Next.js in it: which fields the panel edits, how a record
 * becomes input values, and how submitted values become the request body. The inputs themselves are in
 * components/admin/FieldInput.tsx.
 */
import type { Collection, Field, Fields } from "@perafly/site";

/**
 * The field types this panel edits. Nested content (`object`, `list`, `blocks`), `json` and `file` are edited in
 * Studio; the panel shows them and leaves them exactly as they are.
 */
export const EDITABLE = ["text", "richtext", "number", "boolean", "date", "select", "relation", "image", "link"] as const;

export const isEditable = (field: Field): boolean => (EDITABLE as readonly string[]).includes(field.type);

/** The name of a field's input, or of one part of an image or a link: `f.title`, `f.cover.src` */
export const inputName = (field: string, part?: string): string => (part ? `f.${field}.${part}` : `f.${field}`);

const PARTS: Partial<Record<Field["type"], readonly string[]>> = { image: ["src", "alt"], link: ["href", "label", "newTab"] };

const inputNames = (field: Field): string[] => PARTS[field.type]?.map((part) => inputName(field.name, part)) ?? [inputName(field.name)];

/**
 * Input name → what the input holds. A checked box is `"on"`, an unchecked one `""`. An input that was not in the
 * submitted form (a disabled one is not sent) has no entry.
 */
export type FormValues = Record<string, string>;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const asText = (value: unknown): string => (typeof value === "string" ? value : typeof value === "number" && Number.isFinite(value) ? String(value) : "");

const MIDNIGHT = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.0+)?Z$/;

/**
 * A date as its input shows it. The API answers every date as a moment (`2026-03-04T00:00:00.000Z`), also when a day
 * was written (`2026-03-04`): midnight UTC is how a day is kept, so it is shown as the day again.
 */
const dateText = (value: unknown): string => {
    const text = asText(value);
    return text.match(MIDNIGHT)?.[1] ?? text;
};

/** A record as the values its form shows */
export const formValues = (fields: readonly Field[], record: Fields | null | undefined): FormValues => {
    const out: FormValues = {};
    for (const field of fields.filter(isEditable)) {
        const value = record?.[field.name];
        if (field.type === "image") {
            const image = isObject(value) ? value : {};
            out[inputName(field.name, "src")] = asText(image.src);
            out[inputName(field.name, "alt")] = asText(image.alt);
        } else if (field.type === "link") {
            const link = isObject(value) ? value : {};
            out[inputName(field.name, "href")] = asText(link.href);
            out[inputName(field.name, "label")] = asText(link.label);
            out[inputName(field.name, "newTab")] = link.newTab === true ? "on" : "";
        } else if (field.type === "boolean") {
            out[inputName(field.name)] = value === true ? "on" : "";
        } else if (field.type === "date") {
            out[inputName(field.name)] = dateText(value);
        } else {
            out[inputName(field.name)] = asText(value);
        }
    }
    return out;
};

/**
 * The submitted form as the same values, for the inputs that were in it.
 *
 * A checkbox is sent only when it is checked, so the form puts a hidden empty input of the same name before each one
 * (components/admin/FieldInput.tsx): the last value under a name is the answer, and "not checked" can be told from
 * "not in the form". Browsers send a textarea's line breaks as CRLF; content keeps LF.
 */
export const submittedValues = (fields: readonly Field[], form: FormData): FormValues => {
    const out: FormValues = {};
    for (const field of fields.filter(isEditable)) {
        for (const name of inputNames(field)) {
            const sent = form.getAll(name);
            const value = sent[sent.length - 1];
            if (typeof value === "string") out[name] = value.replace(/\r\n?/g, "\n");
        }
    }
    return out;
};

export interface FieldError {
    field: string;
    message: string;
}

/** One field's value from its inputs; `undefined` when the field was left empty */
const fieldValue = (field: Field, values: FormValues, current: unknown): unknown | FieldError => {
    const raw = values[inputName(field.name)] ?? "";
    switch (field.type) {
        case "boolean":
            return raw === "on";
        case "number": {
            if (raw.trim() === "") return undefined;
            const number = Number(raw);
            return Number.isFinite(number) ? number : { field: field.name, message: "Enter a number." };
        }
        case "image": {
            const src = (values[inputName(field.name, "src")] ?? "").trim();
            if (!src) return undefined;
            const alt = (values[inputName(field.name, "alt")] ?? "").trim();
            // The size belongs to the file: it stays while the address stays
            const size = isObject(current) && current.src === src ? { width: current.width, height: current.height } : {};
            return { src, ...(alt ? { alt } : {}), ...(typeof size.width === "number" ? { width: size.width } : {}), ...(typeof size.height === "number" ? { height: size.height } : {}) };
        }
        case "link": {
            const href = (values[inputName(field.name, "href")] ?? "").trim();
            if (!href) return undefined;
            const label = (values[inputName(field.name, "label")] ?? "").trim();
            return { href, ...(label ? { label } : {}), ...(values[inputName(field.name, "newTab")] === "on" ? { newTab: true } : {}) };
        }
        case "text":
        case "richtext":
            return raw.trim() === "" ? undefined : raw;
        default:
            return raw.trim() === "" ? undefined : raw.trim();
    }
};

const isFieldError = (value: unknown): value is FieldError => isObject(value) && typeof value.message === "string" && typeof value.field === "string";

/**
 * The request body for a save.
 *
 * Only fields whose inputs differ from the record are sent: a save never rewrites what the person did not touch, and
 * never the fields this panel cannot edit. A field that was emptied is sent as `null`, which removes it. For a new
 * record (`current` is `null`) every filled field is sent.
 *
 * A field whose inputs were not in the form is left alone. Without that rule a form submitted with its inputs
 * disabled would read as "everything was emptied".
 */
export const recordBody = (fields: readonly Field[], values: FormValues, current: Fields | null | undefined): { body: Fields } | { error: FieldError } => {
    const before = formValues(fields, current);
    const body: Fields = {};
    for (const field of fields.filter(isEditable)) {
        const names = inputNames(field);
        if (names.some((name) => values[name] === undefined)) continue;
        if (current && names.every((name) => values[name] === before[name])) continue;
        const value = fieldValue(field, values, current?.[field.name]);
        if (isFieldError(value)) return { error: value };
        if (value !== undefined) {
            if (current || value !== false) body[field.name] = value;
        } else if (current && current[field.name] !== undefined) {
            body[field.name] = null;
        }
    }
    return { body };
};

/** `cover.src` or `sections[0].heading` → the form field it belongs to (`cover`, `sections`) */
export const topLevelField = (path: string | undefined): string | undefined => path?.match(/^[A-Za-z][A-Za-z0-9_]*/)?.[0];

/**
 * A date field holds a day (`2026-03-04`) or a moment (`2026-03-04T10:30:00Z`). A day gets the browser's date
 * picker; a moment is edited as text, so that no part of it is lost. `value` is what `formValues` gave.
 */
export const isDay = (value: string): boolean => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value);

/* ─── Lists ─── */

const COLUMN_TYPES: readonly string[] = ["text", "select", "date", "number", "boolean"];

/** The fields a record list shows as columns: the first few short ones */
export const listColumns = (collection: Pick<Collection, "fields">, max = 3): Field[] => collection.fields.filter((field) => COLUMN_TYPES.includes(field.type)).slice(0, max);

export const cellText = (field: Field, value: unknown, max = 80): string => {
    if (value === undefined || value === null) return "";
    if (field.type === "boolean") return value === true ? "Yes" : "No";
    // A day as it is; a moment to the minute, in UTC
    if (field.type === "date") return dateText(value).replace(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}).*$/, "$1 $2 UTC");
    const text = asText(value).replace(/\s+/g, " ").trim();
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

/** What to call a record in lists and headings: its first filled text field, otherwise its id */
export const recordTitle = (collection: Pick<Collection, "fields">, record: Fields | null | undefined): string => {
    for (const field of collection.fields) {
        if (field.type !== "text") continue;
        const value = record?.[field.name];
        if (typeof value === "string" && value.trim()) return cellText(field, value, 60);
    }
    return typeof record?.id === "string" ? record.id : "Untitled";
};

/** A field's name for people: its label, otherwise its name */
export const fieldLabel = (field: Pick<Field, "name" | "label">): string => field.label || field.name;
