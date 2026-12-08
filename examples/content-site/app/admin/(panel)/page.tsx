import Link from "next/link";
import { SINGLE } from "@perafly/site";
import { readableCollections } from "@/lib/admin/load";

/*
 * The content the signed-in user may read. Nothing here is written for this site in particular: the list comes from
 * the API (`collections.list()` answers with the collections the user's role can read), so a collection added with
 * `perafly data apply` appears on its own.
 */
export default async function AdminHome() {
    const collections = await readableCollections();
    return (
        <>
            <header className="admin-header">
                <h1>Content</h1>
            </header>
            {collections.length ? (
                <ul className="card-list">
                    {collections.map((collection) => (
                        <li key={collection.id}>
                            <Link className="card" href={`/admin/content/${collection.name}${collection.kind === "single" ? `/${SINGLE}` : ""}`}>
                                <strong>{collection.label || collection.name}</strong>
                                <span className="muted">
                                    {collection.kind === "single" ? "One page" : `${collection.recordCount} ${collection.recordCount === 1 ? "record" : "records"}`}
                                    {collection.drafts ? " · drafts" : ""}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="muted">Your role cannot read any collection yet. Ask whoever manages this site.</p>
            )}
        </>
    );
}
