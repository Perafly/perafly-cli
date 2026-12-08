"use client";

import { useEffect } from "react";
import { connectStudio, type StudioOptions } from "./studio";

/**
 * Lets Studio edit the page visually. Render it once, in the root layout:
 *
 * ```tsx
 * import { PeraflyBridge } from "@perafly/site/react";
 * <body>{children}<PeraflyBridge /></body>
 * ```
 *
 * Outside Studio's frame it renders nothing and loads nothing.
 */
export function PeraflyBridge({ studioOrigin }: StudioOptions): null {
    // Origins never contain a space: one string keeps the effect stable when an array literal is passed
    const origins = Array.isArray(studioOrigin) ? studioOrigin.join(" ") : studioOrigin;
    useEffect(() => connectStudio({ studioOrigin: origins?.split(" ") }), [origins]);
    return null;
}

export type { StudioOptions };
