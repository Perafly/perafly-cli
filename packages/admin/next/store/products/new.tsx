/*
 * Yeni ürün (`/admin/store/products/new`): ürün düzenleyicisinin boş hâli (../../../panel/store/products/ProductEditor.tsx).
 * `?type=service` hizmetle başlar (listenin "Hizmet" sekmesinden gelince). Kaydedilince ürünün sayfası açılır.
 */
import type { Metadata } from "next";
import { texts } from "../../../i18n";
import { storeAllows } from "../../../panel/lib/store";
import { storeAccess, storeSummary } from "../../../panel/lib/storeAccess";
import { editorData } from "../../../panel/store/products/editorData";
import { ProductEditor } from "../../../panel/store/products/ProductEditor";
import { StoreNoAccess, StoreNotSetUp } from "../../../panel/store/StoreStates";

const T = texts({
    tr: { title: "Yeni ürün" },
    en: { title: "New product" },
});

export const metadata: Metadata = { title: T.title };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function NewProduct({ searchParams }: Props) {
    const access = await storeAccess();
    if (!storeAllows(access, "products", "write")) return <StoreNoAccess area="products" />;
    const [summary, search] = await Promise.all([storeSummary(), searchParams]);
    if (summary && !summary.setUp) return <StoreNotSetUp />;
    const data = await editorData(null);
    const currency = data.settings?.currency ?? summary?.currency ?? "TRY";
    return (
        <ProductEditor
            product={null}
            initialType={search.type === "service" ? "service" : "physical"}
            currency={currency}
            settings={data.settings}
            categories={data.categories}
            tags={data.tags}
            related={[]}
            mayWrite
            mayUpload={data.mayUpload}
            maySettings={access.settings}
            origin={data.origin}
            search={search}
        />
    );
}
