import { S as StudioOptions } from './studio-DDnV9XJ3.js';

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
declare function PeraflyBridge({ studioOrigin }: StudioOptions): null;

export { PeraflyBridge, StudioOptions };
