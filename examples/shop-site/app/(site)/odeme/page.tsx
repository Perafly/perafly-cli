import type { Metadata } from "next";
import { StoreNotice } from "@/components/site/StoreNotice";
import { CheckoutForm } from "@/components/store/CheckoutForm";
import { getStore } from "@/lib/catalog";
import { messages, siteLocale } from "@/lib/i18n";

export const metadata: Metadata = { title: messages(siteLocale()).checkout.title, robots: { index: false, follow: false } };

/*
 * Checkout. The form runs in the browser with the publishable key: it prices the cart, places the order and sends the
 * customer to the payment page. See components/store/CheckoutForm.tsx
 */
export default async function CheckoutPage() {
    const store = await getStore();
    if (store.kind !== "open") return <StoreNotice state={store} locale={siteLocale()} />;
    return <CheckoutForm />;
}
