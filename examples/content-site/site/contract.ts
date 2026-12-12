/*
 * Do this site's `@site/*` modules fit the admin package's contract (`@perafly/admin/contract`)? Checked when the site
 * compiles: if a module misses an export or an export has the wrong signature, `tsc` reports it in this file, on that
 * module's line. There is no running code; the file exists for the type check. The contract:
 * node_modules/@perafly/admin/docs/adapters.md.
 */
import type { ClientShape, Fits, SiteBlocks, SiteChrome, SiteClient, SiteConfig, SiteDataModule, SiteServer, SiteTemplates, SiteText, SourceShape } from "@perafly/admin/contract";
import type * as blocks from "./blocks";
import type * as chrome from "./chrome";
import type * as client from "./client";
import type * as config from "./config";
import type * as data from "./data";
import type * as server from "./server";
import type * as templates from "./templates";
import type * as text from "./text";

export type Contract = [
    Fits<typeof config, SiteConfig>,
    Fits<typeof data, SiteDataModule>,
    Fits<data.SiteSource, SourceShape>,
    Fits<data.ClientSiteData, ClientShape>,
    Fits<typeof server, SiteServer>,
    Fits<typeof client, SiteClient>,
    Fits<typeof chrome, SiteChrome>,
    Fits<typeof text, SiteText>,
    Fits<typeof blocks, SiteBlocks>,
    Fits<typeof templates, SiteTemplates>,
];
