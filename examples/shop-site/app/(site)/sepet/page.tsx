import type { Metadata } from "next";
import { StoreNotice } from "@/components/site/StoreNotice";
import { CartView } from "@/components/store/CartView";
import { getStore } from "@/lib/catalog";
import { messages, siteLocale } from "@/lib/i18n";

export const metadata: Metadata = { title: messages(siteLocale()).cartPage.title, robots: { index: false, follow: false } };

/* The cart. It lives in the browser (localStorage) and is priced there, live: see components/store/CartView.tsx */
export default async function CartPage() {
    const store = await getStore();
    if (store.kind !== "open") return <StoreNotice state={store} locale={siteLocale()} />;
    return <CartView />;
}
