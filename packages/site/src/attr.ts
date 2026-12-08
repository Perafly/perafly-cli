/*
 * `data-pf` marks an element as the rendering of one field of one record, so Studio can open the right form when the
 * element is clicked and show an unsaved value in place. The value is `collection:record:field`:
 *
 *   home:single:title
 *   posts:rec_8Kq…:title
 *   home:single:sections[0].heading
 */

export const EDIT_ATTRIBUTE = "data-pf";

export interface EditTarget {
    collection: string;
    /** A record id (`rec_…`) or `single` */
    record: string;
    /** Field path inside the record: `title`, `seo.description`, `sections[0].heading` */
    field: string;
}

const NAME = /^[a-z][a-z0-9_-]{0,63}$/;
const RECORD = /^(single|rec_[0-9A-Za-z]{1,64})$/;
const PATH = /^[a-z][a-zA-Z0-9_]{0,63}(\[\d{1,4}\]|\.[a-z][a-zA-Z0-9_]{0,63})*$/;

/** `fieldPath("sections", 0, "heading")` → `sections[0].heading` */
export const fieldPath = (...segments: (string | number)[]): string =>
    segments.reduce<string>((path, part) => (typeof part === "number" ? `${path}[${part}]` : path ? `${path}.${part}` : part), "");

export const formatTarget = (target: EditTarget): string => `${target.collection}:${target.record}:${target.field}`;

/** Reads a `data-pf` value; `null` unless it is exactly `collection:record:field` */
export const parseTarget = (value: unknown): EditTarget | null => {
    if (typeof value !== "string" || value.length > 512) return null;
    const [collection, record, field, ...rest] = value.split(":");
    if (rest.length || !collection || !record || !field) return null;
    return NAME.test(collection) && RECORD.test(record) && PATH.test(field) ? { collection, record, field } : null;
};

export type EditProps = { "data-pf"?: string };

/**
 * Props that mark an element as editable in Studio. Spread them on the element that shows the field.
 *
 * ```tsx
 * const edit = editable("posts", post);
 * <h1 {...edit("title")}>{post.title}</h1>
 * <p {...edit("sections", 0, "heading")}>…</p>
 * ```
 *
 * `record` is a record, its id, or `"single"`. With no record (not created yet) or `enabled: false` nothing is rendered.
 */
export const editable = (collection: string, record: string | { id: string } | null | undefined, enabled = true) => {
    const id = typeof record === "string" ? record : record?.id;
    return (...path: (string | number)[]): EditProps => {
        if (!enabled || !id) return {};
        const value = formatTarget({ collection, record: id, field: fieldPath(...path) });
        return parseTarget(value) ? { [EDIT_ATTRIBUTE]: value } : {};
    };
};
