/* Loading data for a page of the panel. */
import { cache } from "react";
import { notFound } from "next/navigation";
import { isPeraflyError, type Collection } from "@perafly/site";
import { requireSession } from "@/lib/admin/session";

/**
 * The collections the signed-in user's role can read, with their fields. Asked once per request: a page and its
 * title both need it, and a record form also reads the collections its relation fields point to.
 */
export const readableCollections = cache(async (): Promise<Collection[]> => (await requireSession()).perafly.collections.list());

/** One of them by name. A collection that does not exist and one the role cannot read are the same "not found" */
export const readableCollection = async (name: string): Promise<Collection> => (await readableCollections()).find((entry) => entry.name === name) ?? notFound();

/**
 * For a page that cannot be shown without `promise`: something that does not exist, or that this user's role cannot
 * read, is the "not found" page. The API answers the same way for both, so the panel does too. Other failures (the
 * network) go to the error page.
 */
export const found = async <T>(promise: Promise<T>): Promise<T> => {
    try {
        return await promise;
    } catch (error) {
        if (isPeraflyError(error) && (error.status === 404 || error.status === 403)) notFound();
        throw error;
    }
};
