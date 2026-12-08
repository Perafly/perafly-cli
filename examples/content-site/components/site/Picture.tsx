import type { ComponentProps } from "react";
import type { ImageValue } from "@perafly/site";

type Props = Omit<ComponentProps<"img">, "src" | "alt" | "width" | "height"> & { image: ImageValue; priority?: boolean };

/**
 * Renders an `image` field as a plain `<img>`.
 *
 * `src` is a path on the site (`/_files/…` for media picked in Studio, or a file in `public/`) or an `https://`
 * address. Width and height come from the field when it has them, so the page does not jump while the file loads.
 * Extra props (the `data-pf` marker) land on the `<img>`, which is what Studio changes when a new image is picked.
 *
 * Images load when they come near the screen. `priority` is for the one a page opens with: it loads at once, ahead
 * of the rest. That image is wrapped in `<picture>`, for a reason that is easy to miss. React adds a preload hint to
 * a page's data for every `<img>` that is not lazy, and Next.js fetches that data for the links on screen. Without
 * the wrapper every page that links to the home page would download the home page's opening image too. Inside
 * `<picture>` React leaves the loading to the browser, which starts as soon as it reads the tag. The wrapper has no
 * box of its own (`picture` in app/globals.css), so styles and layout see only the `<img>`.
 */
export function Picture({ image, priority = false, ...rest }: Props) {
    const img = (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            src={image.src}
            alt={image.alt ?? ""}
            width={image.width}
            height={image.height}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : undefined}
            decoding="async"
            {...rest}
        />
    );
    return priority ? <picture>{img}</picture> : img;
}
