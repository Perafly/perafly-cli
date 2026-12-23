import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { LinkValue } from "@perafly/site";

type Props = Omit<ComponentProps<"a">, "href"> & { link: LinkValue; children?: ReactNode };

/* The admin panel's address, with or without something after it */
const PANEL = /^\/admin(?:[/?#]|$)/;

/** A stored link is a path on the site, a fragment, or an http(s), mailto or tel address; only the first two stay inside */
const isInternal = (href: string): boolean => href.startsWith("/") || href.startsWith("#");

/**
 * Renders a `link` field. A path on the site is a client-side navigation; anything else is a plain anchor. Extra props
 * (such as the `data-pf` marker from `editable`) land on the `<a>` either way, which is what lets Studio show an
 * unsaved address or label in place.
 *
 * A link to the admin panel is a plain anchor too: the panel answers with headers of its own (no framing, only the
 * origin as referrer; `withPeraflyAdmin` in next.config.ts), and a browser applies those only to a page it loads as a
 * new document.
 */
export function SmartLink({ link, children, ...rest }: Props) {
    const content = children ?? link.label ?? link.href;
    const target = link.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {};
    if (isInternal(link.href) && !link.newTab && !PANEL.test(link.href)) {
        return (
            <Link href={link.href} {...rest}>
                {content}
            </Link>
        );
    }
    return (
        <a href={link.href} {...target} {...rest}>
            {content}
        </a>
    );
}
