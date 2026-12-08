"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * After a save, Studio asks the framed page to show the new draft. By default the page reloads; cancelling the
 * `perafly:refresh` event and refreshing the router instead keeps the scroll position and avoids the flash.
 * Outside Studio the event never fires.
 */
export function StudioRefresh() {
    const router = useRouter();
    useEffect(() => {
        const onRefresh = (event: Event) => {
            event.preventDefault();
            router.refresh();
        };
        window.addEventListener("perafly:refresh", onRefresh);
        return () => window.removeEventListener("perafly:refresh", onRefresh);
    }, [router]);
    return null;
}
