import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SINGLE, can, type Fields } from "@perafly/site";
import { Status } from "@/components/admin/Status";
import { cellText, fieldLabel, listColumns, recordTitle } from "@/lib/admin/fields";
import { found, readableCollection } from "@/lib/admin/load";
import { requireSession } from "@/lib/admin/session";

type Props = { params: Promise<{ collection: string }>; searchParams: Promise<{ cursor?: string | string[] }> };

const PAGE_SIZE = 25;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const collection = await readableCollection((await params).collection);
    return { title: collection.label || collection.name };
}

/* The records of a list collection, newest change first, in the draft view when the collection has drafts. */
export default async function CollectionPage({ params, searchParams }: Props) {
    const { perafly, session } = await requireSession();
    const { collection: name } = await params;
    const collection = await readableCollection(name);
    const base = `/admin/content/${collection.name}`;
    if (collection.kind === "single") redirect(`${base}/${SINGLE}`);
    const { cursor } = await searchParams;
    const page = await found(
        perafly.collection<Fields>(collection.name).list({ sort: "-updatedAt", limit: PAGE_SIZE, cursor: typeof cursor === "string" ? cursor : undefined }, { draft: collection.drafts })
    );
    const columns = listColumns(collection);
    return (
        <>
            <header className="admin-header">
                <h1>{collection.label || collection.name}</h1>
                {can(session.grants, collection.name, "create") ? (
                    <Link className="button" href={`${base}/new`}>
                        New
                    </Link>
                ) : null}
            </header>
            {page.data.length ? (
                <div className="table-wrap">
                    <table className="table">
                        <thead>
                            <tr>
                                {columns.length ? columns.map((field) => <th key={field.name}>{fieldLabel(field)}</th>) : <th>Record</th>}
                                {collection.drafts ? <th>Status</th> : null}
                                <th>Changed</th>
                            </tr>
                        </thead>
                        <tbody>
                            {page.data.map((record) => (
                                <tr key={record.id}>
                                    {columns.length ? (
                                        columns.map((field, i) => (
                                            <td key={field.name}>
                                                {i === 0 ? <Link href={`${base}/${record.id}`}>{cellText(field, record[field.name]) || "Untitled"}</Link> : cellText(field, record[field.name])}
                                            </td>
                                        ))
                                    ) : (
                                        <td>
                                            <Link href={`${base}/${record.id}`}>{recordTitle(collection, record)}</Link>
                                        </td>
                                    )}
                                    {collection.drafts ? (
                                        <td>
                                            <Status status={record._status} />
                                        </td>
                                    ) : null}
                                    <td>
                                        <time dateTime={record.updatedAt}>{record.updatedAt.slice(0, 10)}</time>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <p className="muted">Nothing here yet.</p>
            )}
            {page.nextCursor ? (
                <p>
                    <Link href={`${base}?cursor=${encodeURIComponent(page.nextCursor)}`}>Older records</Link>
                </p>
            ) : null}
        </>
    );
}
