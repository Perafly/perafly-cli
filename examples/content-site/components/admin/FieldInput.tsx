"use client";

/*
 * One field of the record form, drawn from its definition in the collection's schema. The input names come from
 * lib/admin/fields.ts (`inputName`), which is also what reads them back in the save action.
 */
import type { Field } from "@perafly/site";
import { useFormAnswer } from "@/components/admin/ActionForm";
import { fieldLabel, inputName, isDay, type FormValues } from "@/lib/admin/fields";

export interface RelationOption {
    id: string;
    title: string;
}

interface Props {
    field: Field;
    /** The record's values (lib/admin/fields.ts `formValues`) */
    initial: FormValues;
    /** Records of the related collection, when this session may read it */
    relation?: RelationOption[];
    /** Collections without drafts check `required` on every save; with drafts only publishing does */
    enforceRequired: boolean;
    disabled: boolean;
}

/** Text up to this length gets a one-line input; longer text a textarea */
const ONE_LINE = 200;

export function FieldInput({ field, initial, relation, enforceRequired, disabled }: Props) {
    const answer = useFormAnswer();
    const value = (part?: string): string => {
        const name = inputName(field.name, part);
        return answer.values?.[name] ?? initial[name] ?? "";
    };
    const id = `f-${field.name}`;
    const invalid = answer.field === field.name;
    const required = enforceRequired && field.required;
    const describedBy = [field.help ? `${id}-help` : "", invalid ? `${id}-error` : ""].filter(Boolean).join(" ");
    const shared = { id, name: inputName(field.name), disabled, required, "aria-invalid": invalid || undefined, "aria-describedby": describedBy || undefined };

    let control;
    switch (field.type) {
        case "richtext":
            control = <textarea {...shared} className="code" rows={14} defaultValue={value()} maxLength={field.maxLength} spellCheck />;
            break;
        case "text":
            control = (field.maxLength ?? Infinity) > ONE_LINE
                ? <textarea {...shared} rows={4} defaultValue={value()} maxLength={field.maxLength} />
                : <input {...shared} type="text" defaultValue={value()} maxLength={field.maxLength} />;
            break;
        case "number":
            control = <input {...shared} type="number" inputMode="decimal" step={field.integer ? 1 : "any"} min={field.min ?? undefined} max={field.max ?? undefined} defaultValue={value()} />;
            break;
        case "date":
            // A day gets the date picker. A value with a time in it stays text (ISO 8601), so that the time is not lost
            control = isDay(value())
                ? <input {...shared} type="date" defaultValue={value()} />
                : <input {...shared} type="text" defaultValue={value()} placeholder="2026-03-04 or 2026-03-04T10:30:00Z" />;
            break;
        case "boolean":
            // The hidden input says "this field was in the form" when the box is not checked (lib/admin/fields.ts)
            control = (
                <>
                    <input type="hidden" name={inputName(field.name)} value="" disabled={disabled} />
                    <input {...shared} required={false} type="checkbox" defaultChecked={value() === "on"} />
                </>
            );
            break;
        case "select":
            // The key remounts the control when the value to show changes: React does not move a select's default.
            // It stands before the spread on purpose: after one, the children would be compiled as a keyless list
            control = (
                <select key={value()} {...shared} defaultValue={value()}>
                    <option value="">—</option>
                    {(field.options ?? []).map((option) => (
                        <option key={option} value={option}>
                            {option}
                        </option>
                    ))}
                </select>
            );
            break;
        case "relation":
            control = relation ? (
                <select key={value()} {...shared} defaultValue={value()}>
                    <option value="">—</option>
                    {/* A record that is not in the list (beyond its first page) keeps its place */}
                    {value() && !relation.some((option) => option.id === value()) ? <option value={value()}>{value()}</option> : null}
                    {relation.map((option) => (
                        <option key={option.id} value={option.id}>
                            {option.title}
                        </option>
                    ))}
                </select>
            ) : (
                <input {...shared} type="text" defaultValue={value()} placeholder="rec_…" />
            );
            break;
        case "image":
            control = (
                <div className="field-parts">
                    <input {...shared} name={inputName(field.name, "src")} type="text" defaultValue={value("src")} placeholder="/_files/… or https://…" aria-label="Address" />
                    <input name={inputName(field.name, "alt")} type="text" defaultValue={value("alt")} placeholder="Describe the image for people who cannot see it" aria-label="Alternative text" disabled={disabled} />
                </div>
            );
            break;
        case "link":
            control = (
                <div className="field-parts">
                    <input {...shared} name={inputName(field.name, "href")} type="text" defaultValue={value("href")} placeholder="/about or https://…" aria-label="Address" />
                    <input name={inputName(field.name, "label")} type="text" defaultValue={value("label")} placeholder="Label" aria-label="Label" disabled={disabled} />
                    <label className="check">
                        <input type="hidden" name={inputName(field.name, "newTab")} value="" disabled={disabled} />
                        <input name={inputName(field.name, "newTab")} type="checkbox" defaultChecked={value("newTab") === "on"} disabled={disabled} />
                        Open in a new tab
                    </label>
                </div>
            );
            break;
        default:
            return null;
    }

    return (
        <div className={`field field-${field.type}`}>
            <label className="field-label" htmlFor={id}>
                {fieldLabel(field)}
                {field.required ? <span className="field-required"> (required)</span> : null}
            </label>
            {control}
            {field.type === "richtext" ? <p className="field-help">HTML. The API keeps headings, lists, links, images and basic formatting, and removes everything else.</p> : null}
            {field.help ? (
                <p className="field-help" id={`${id}-help`}>
                    {field.help}
                </p>
            ) : null}
            {/* The form's own message above is the one that is read out; this one stays next to the input */}
            {invalid && answer.error ? (
                <p className="field-error" id={`${id}-error`}>
                    {answer.error}
                </p>
            ) : null}
        </div>
    );
}
