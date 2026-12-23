/*
 * Draft preview. Studio opens `/api/perafly/preview?token=<read-only token>&to=<path>`; the handler checks the token
 * with the API, turns Draft Mode on and redirects to the page, which then renders drafts.
 *
 * Tell the project about this route once: `perafly studio --preview-path /api/perafly/preview`.
 */
import { previewHandler } from "@perafly/site/next";

export const GET = previewHandler();
