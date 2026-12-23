/*
 * Ürünleri içe aktarma (`/admin/store/products/import`): CSV seçilir, önizlenir (`dryRun`), onaylanınca aktarılır.
 * Akış ../../../panel/store/products/ImportFlow.tsx'tedir; işlem ../../../actions/storeProducts.ts `importProducts`.
 */
import type { Metadata } from "next";
import { texts } from "../../../i18n";
import { storeAllows } from "../../../panel/lib/store";
import { storeAccess, storeSummary } from "../../../panel/lib/storeAccess";
import { STORE_HREF } from "../../../panel/shell/model";
import { PageHeader } from "../../../panel/shell/PageHeader";
import { ImportFlow } from "../../../panel/store/products/ImportFlow";
import { StoreNoAccess, StoreNotSetUp } from "../../../panel/store/StoreStates";
import "../../../panel/styles/kit.css";
import "../../../panel/store/products/products.css";

const T = texts({
    tr: { title: "Ürünleri içe aktar", products: "Ürünler", text: "Bir CSV dosyası seçin: önce önizlenir, hiçbir şey yazılmaz; onaylayınca ürünler eklenir ya da güncellenir." },
    en: { title: "Import products", products: "Products", text: "Choose a CSV file: it is previewed first and nothing is written; products are added or updated when you confirm." },
});

export const metadata: Metadata = { title: T.title };

export default async function ImportProducts() {
    const access = await storeAccess();
    if (!storeAllows(access, "products", "write")) return <StoreNoAccess area="products" />;
    const summary = await storeSummary();
    if (summary && !summary.setUp) return <StoreNotSetUp />;
    return (
        <>
            <PageHeader title={T.title} subtitle={T.text} crumbs={[{ label: T.products, href: STORE_HREF.products }, { label: T.title }]} />
            <ImportFlow />
        </>
    );
}
