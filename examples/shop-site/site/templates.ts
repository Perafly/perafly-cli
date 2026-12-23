/*
 * `@site/templates`: the ready-made sections and pages of the page editor's "Add section" and "Add page" windows, and
 * their categories.
 *
 * All empty: templates are built from the site's blocks, and this site has none. Reference:
 * node_modules/@perafly/admin/docs/adapters.md (`@site/templates`), docs/site-guide.md §6.
 */
import type { SiteTemplates } from "@perafly/admin/contract";

export const SECTION_TEMPLATES: SiteTemplates["SECTION_TEMPLATES"] = [];

export const SECTION_CATEGORIES: SiteTemplates["SECTION_CATEGORIES"] = [];

export const PAGE_TEMPLATES: SiteTemplates["PAGE_TEMPLATES"] = [];

export const PAGE_CATEGORIES: SiteTemplates["PAGE_CATEGORIES"] = [];
