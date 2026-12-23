/*
 * The one Perafly client the server pages share (server only).
 *
 * `serverClient()` reads the project from `PERAFLY_PROJECT_ID` and uses the project key on the server: the secret key
 * when the host provides one, otherwise the publishable key. Neither leaves the server through this file; the browser
 * gets only the publishable key, and only from app/(site)/layout.tsx.
 *
 * Reads are cached by Next.js: the site's own collections under `perafly:<collection>` (the change hook expires them),
 * the store's catalogue under `perafly:store` (`STORE_TAG`, refreshed after `revalidate` seconds). In a draft preview
 * opened from Studio the same calls read drafts and cache nothing.
 */
import "server-only";
import { cache } from "react";
import { serverClient } from "@perafly/site/next";

/** `false` until the project is known. On Perafly it always is; locally it comes from `.env.local` */
export const isConfigured = (): boolean => Boolean(process.env.PERAFLY_PROJECT_ID);

/** One client per render, so every read of a page agrees on "published" or "draft" */
export const perafly = cache(() => serverClient());

/** `true` while the visitor is in a draft preview */
export const isPreview = async (): Promise<boolean> => isConfigured() && (await perafly()).draft;

/**
 * What the browser may know to talk to the store: the project and the publishable key (`pfp_…`, not a secret). The
 * secret key is never read here
 */
export const browserConfig = (): { project: string; publishableKey: string | null; baseUrl: string | null } | null => {
    const project = process.env.PERAFLY_PROJECT_ID;
    if (!project) return null;
    const key = process.env.PERAFLY_PUBLISHABLE_KEY || "";
    return { project, publishableKey: key.startsWith("pfp_") ? key : null, baseUrl: process.env.PERAFLY_API_URL || null };
};
