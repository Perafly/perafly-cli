import type { Metadata } from "next";
import { OrderView } from "@/components/store/OrderView";
import { messages, siteLocale } from "@/lib/i18n";

export const metadata: Metadata = {
    // The page is static and cannot know the order's state: the tab's title starts neutral and OrderView puts the
    // state in it ("Thank you…", "Confirming your payment…") once the order has been read
    title: messages(siteLocale()).order.pageTitle,
    robots: { index: false, follow: false },
    // The address carries the order's view token: never pass it on to another site
    referrer: "no-referrer"
};

/*
 * The thank-you page: the store's `successPath`. The payment page sends the customer here with
 * `?order=ord_…&token=pfv_…`; the browser reads the order with that token alone (components/store/OrderView.tsx).
 * Nothing is rendered from the query on the server, so the page stays static.
 */
export default function OrderPage() {
    return <OrderView />;
}
