import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SINGLE, can, type Collection, type Field, type Fields } from "@perafly/site";
import { submitRecord } from "@/app/admin/actions";
import { ActionForm, SubmitButton } from "@/components/admin/ActionForm";
import { FieldInput, type RelationOption } from "@/components/admin/FieldInput";
import { Status } from "@/components/admin/Status";
import { fieldLabel, formValues, isEditable, recordTitle } from "@/lib/admin/fields";
import { found, readableCollection, readableCollections } from "@/lib/admin/load";
import { requireSession } from "@/lib/admin/session";
import { studioUrl } from "@/lib/studio";

type Props = { params: Promise<{ collection: string; record: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const collection = await readableCollection((await params).collection);
    return { title: collection.label || collection.name };
}

/** What a field the panel does not edit holds, in a few words */
const summary = (field: Field, value: unknown): string => {
    if (value === undefined || value === null) return "Empty";
    if (Array.isArray(value)) return `${value.length} ${field.type === "blocks" ? (value.length === 1 ? "section" : "sections") : value.length === 1 ? "item" : "items"}`;
    if (field.type === "file" && typeof value === "string") return value;
    return "Filled in";
};

/*
 * The form for one record: an existing one (`rec_…`), the only one of a single collection (`single`), or a new one
 * (`new`). It is drawn from the collection's fields, so it follows the schema.
 */
export default async function RecordPage({ params }: Props) {
    const { perafly, session } = await requireSession();
    const { collection: name, record: ref } = await params;
    // One request: the schemas of every collection this user can read (the form's own, and the ones it points to)
    const collections = await readableCollections();
    const collection = await readableCollection(name);
    const base = `/admin/content/${collection.name}`;
    const single = collection.kind === "single";
    if (single && ref !== SINGLE) redirect(`${base}/${SINGLE}`);
    if (!single && ref === SINGLE) notFound();

    const records = perafly.collection<Fields>(collection.name);
    const record = ref === "new" ? null : await found(records.get(ref, { draft: collection.drafts }));
    if (!record && ref !== "new" && !single) notFound();

    const grants = session.grants;
    const mayWrite = record || single ? can(grants, collection.name, "update") : can(grants, collection.name, "create");
    const mayPublish = collection.drafts && can(grants, collection.name, "publish");
    const status = collection.drafts ? record?._status : undefined;
    const mayUnpublish = mayPublish && (status === "published" || status === "changed");
    // The API can delete the one record of a single collection too (the next save makes it again). The panel does not
    // offer that: an emptied home page or settings record is rarely what someone meant by "delete"
    const mayDelete = !single && can(grants, collection.name, "delete");
    const target = { collection: collection.name, record: record?.id ?? (single ? SINGLE : "new") };
    const initial = formValues(collection.fields, record);

    // The records a relation field can point to, for the collections this user can read
    const relations = new Map<string, RelationOption[]>();
    await Promise.all(
        collection.fields.flatMap((field) => {
            const related: Collection | undefined = field.type === "relation" ? collections.find((entry) => entry.name === field.collection) : undefined;
            if (!related || relations.has(related.name)) return [];
            relations.set(related.name, []);
            return [
                perafly.collection<Fields>(related.name).list({ limit: 100 }, { draft: related.drafts }).then((page) => {
                    relations.set(related.name, page.data.map((entry) => ({ id: entry.id, title: recordTitle(related, entry) })));
                })
            ];
        })
    );

    return (
        <>
            <header className="admin-header">
                <div>
                    {single ? null : (
                        <p className="crumb">
                            <Link href={base}>{collection.label || collection.name}</Link>
                        </p>
                    )}
                    <h1>{single ? collection.label || collection.name : record ? recordTitle(collection, record) : "New record"}</h1>
                </div>
                <Status status={status} />
            </header>

            {/*
              * One form for everything that can be done to the record; the button that was pressed says what
              * (`intent`). The key gives every record its own form state. "Save" comes first on purpose: the first
              * submit button is the one the Enter key presses.
              */}
            <ActionForm action={submitRecord} className="record-form stack" key={`${collection.name}/${ref}`}>
                <input type="hidden" name="collection" value={collection.name} />
                <input type="hidden" name="record" value={ref} />
                {collection.fields.map((field) =>
                    isEditable(field) ? (
                        <FieldInput
                            key={field.name}
                            field={field}
                            initial={initial}
                            relation={field.collection ? relations.get(field.collection) : undefined}
                            enforceRequired={!collection.drafts}
                            disabled={!mayWrite}
                        />
                    ) : (
                        <div className="field field-studio" key={field.name}>
                            <span className="field-label">{fieldLabel(field)}</span>
                            <p>
                                {summary(field, record?.[field.name])}.{" "}
                                <a href={studioUrl(session.project.id, target)} target="_blank" rel="noopener noreferrer">
                                    Edit in Studio
                                </a>
                            </p>
                            {field.help ? <p className="field-help">{field.help}</p> : null}
                        </div>
                    )
                )}
                {mayWrite ? (
                    <div className="form-actions">
                        {collection.drafts ? (
                            <>
                                <SubmitButton name="intent" value="save" className="button button-secondary">
                                    Save draft
                                </SubmitButton>
                                {mayPublish ? (
                                    <SubmitButton name="intent" value="publish">
                                        Save and publish
                                    </SubmitButton>
                                ) : null}
                            </>
                        ) : (
                            <SubmitButton name="intent" value="save">
                                Save
                            </SubmitButton>
                        )}
                    </div>
                ) : (
                    <div className="form-actions">
                        <p className="muted">Your role can read this, but not change it.</p>
                        {mayPublish && (status === "draft" || status === "changed") ? (
                            <SubmitButton name="intent" value="publish">
                                Publish
                            </SubmitButton>
                        ) : null}
                    </div>
                )}

                {/* `formNoValidate`: taking a record down or away does not depend on what its fields hold */}
                {record && (mayUnpublish || mayDelete) ? (
                    <div className="record-more">
                        {mayUnpublish ? (
                            <SubmitButton name="intent" value="unpublish" className="button button-secondary" formNoValidate>
                                Unpublish
                            </SubmitButton>
                        ) : null}
                        {mayDelete ? (
                            <details className="danger">
                                <summary>Delete</summary>
                                <p>This removes the record for good{status && status !== "draft" ? ", and takes it off the site" : ""}.</p>
                                <SubmitButton name="intent" value="delete" className="button button-danger" formNoValidate>
                                    Delete this record
                                </SubmitButton>
                            </details>
                        ) : null}
                    </div>
                ) : null}
            </ActionForm>
        </>
    );
}
