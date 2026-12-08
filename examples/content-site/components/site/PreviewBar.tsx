"use client";

import { usePathname } from "next/navigation";

/**
 * Shown while the visitor is in a draft preview (opened from Studio). The link leaves the preview and comes back to
 * the same page as visitors see it. A plain `<a>`: the route clears cookies, so it must be a real navigation.
 */
export function PreviewBar() {
    const path = usePathname();
    return (
        <div className="preview-bar" role="status">
            <span>Draft preview. Visitors do not see this version.</span>
            <a href={`/api/perafly/exit-preview?to=${encodeURIComponent(path)}`}>Exit preview</a>
        </div>
    );
}
