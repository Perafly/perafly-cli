import type { ComponentProps } from "react";

type Props = Omit<ComponentProps<"div">, "children" | "dangerouslySetInnerHTML"> & { html: string | undefined };

/**
 * Renders a `richtext` field.
 *
 * The value is HTML, and it is safe to print as HTML because the API cleaned it when it was written: a fixed set of
 * tags (paragraphs, headings, lists, links, images, basic formatting), no scripts, no event handlers, no styles. Do not
 * use this component for text that comes from anywhere else.
 */
export function RichText({ html, ...rest }: Props) {
    if (!html) return null;
    return <div {...rest} dangerouslySetInnerHTML={{ __html: html }} />;
}
