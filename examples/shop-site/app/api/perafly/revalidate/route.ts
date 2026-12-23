/*
 * The change hook. Every collection in content/schema.json points its hook at this route; Perafly calls it when
 * visitors should see something new (a publish, an unpublish, a delete; any write in a collection without drafts).
 *
 * `revalidateHandler` checks the signature with PERAFLY_WEBHOOK_SECRET and expires what `serverClient()` cached for
 * that collection. Until the hook is set up, pages still refresh on their own after a minute.
 *
 * The store's catalogue (products, categories) has no change hook yet: it is cached under `perafly:store` and
 * refreshes on its own within a minute. The cart and checkout always price live.
 */
import { revalidateHandler } from "@perafly/site/next";

export const POST = revalidateHandler();
