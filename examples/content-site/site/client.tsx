/*
 * `@site/client`: the site's client context (browser). The page editor's canvas and thumbnails draw the site's client
 * components inside it; with the panel alone the package does not use any of this.
 *
 * It passes the content through as it is (`useSiteContent()`) and has no motion. Reference:
 * node_modules/@perafly/admin/docs/adapters.md (`@site/client`).
 */
"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { HeaderSettings } from "@perafly/admin/core/header";
import type { ClientSiteData } from "./data";

const SiteContent = createContext<ClientSiteData | null>(null);

/** The context the site's client components read content from */
export function SiteContentProvider({ data, children }: { data: ClientSiteData; children: ReactNode }) {
    return <SiteContent value={data}>{children}</SiteContent>;
}

/** The same context, with header settings not yet saved in the editor */
export function SiteContentOverride({ header, children }: { header: HeaderSettings; children: ReactNode }) {
    const parent = useContext(SiteContent);
    const value = useMemo(() => ({ ...parent, header }), [parent, header]);
    return <SiteContent value={value}>{children}</SiteContent>;
}

/** Content in a client component; empty outside the context */
export function useSiteContent(): ClientSiteData {
    return useContext(SiteContent) ?? {};
}

/** Turns the site's entrance animations off (canvas, thumbnails): there are none */
export const disableMotion = (): void => {};
