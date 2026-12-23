import type { StoreState } from "@/lib/catalog";
import { messages, type Locale } from "@/lib/i18n";
import { Notice } from "./Notice";

/** What a shop page shows while the store is not open: the step that opens it */
export function StoreNotice({ state, locale, as = "h1" }: { state: Exclude<StoreState, { kind: "open" }>; locale: Locale; as?: "h1" | "h2" }) {
    const t = messages(locale);
    if (state.kind === "unconfigured") {
        return (
            <Notice title={t.setup.connectTitle} as={as}>
                <p>{t.setup.connectText}</p>
                <pre className="command">
                    <code>perafly env ls</code>
                </pre>
            </Notice>
        );
    }
    if (state.kind === "importing") {
        return (
            <Notice title={t.setup.importingTitle} as={as}>
                <p>{t.setup.importingText}</p>
            </Notice>
        );
    }
    return (
        <Notice title={t.setup.storeTitle} as={as}>
            <p>{t.setup.storeText}</p>
            <pre className="command">
                <code>{"perafly store setup\nperafly store products import content/products.csv"}</code>
            </pre>
        </Notice>
    );
}
