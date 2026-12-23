/*
 * `@site/blocks`: the block catalog (server and browser). The page editor's "Add" panel, document checks and the
 * pages it builds learn the block types from here.
 *
 * Empty: this site has no page editor. Its pages are its own components (app/(site), components/).
 * Writing blocks (`defineBlock`): node_modules/@perafly/admin/docs/blocks.md, docs/site-guide.md §3.
 */
import type { SiteBlocks } from "@perafly/admin/contract";

/** In the order of the "Add" panel */
export const BLOCK_LIST: SiteBlocks["BLOCK_LIST"] = [];

/** Type name → definition */
export const BLOCKS: SiteBlocks["BLOCKS"] = new Map(BLOCK_LIST.map((def) => [def.type, def]));
