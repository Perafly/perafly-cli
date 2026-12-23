/*
 * Bir ürünün düzenleyicisi (`/admin/store/products/[product]`): ../../../panel/store/products/ProductEditor.tsx.
 * `?stock=<varyant>` stok panelini açar (../../../panel/store/products/StockSheet.tsx), `?done=<anahtar>` işlemden
 * sonraki bildirimi gösterir. Rol ürünleri yalnız okuyabiliyorsa alanlar kapalıdır, işlem düğmeleri yoktur.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isPeraflyError, type StoreProduct } from "@perafly/site";
import { texts } from "../../../i18n";
import { requireSession } from "../../../panel/lib/session";
import { storeAllows } from "../../../panel/lib/store";
import { storeAccess, storeSummary } from "../../../panel/lib/storeAccess";
import { STORE_HREF } from "../../../panel/shell/model";
import { editorData } from "../../../panel/store/products/editorData";
import { ProductEditor } from "../../../panel/store/products/ProductEditor";
import { StockSheet } from "../../../panel/store/products/StockSheet";
import { StoreNoAccess, storeErrorState } from "../../../panel/store/StoreStates";

const T = texts({
    tr: { product: "Ürün" },
    en: { product: "Product" },
});

type Props = { params: Promise<{ product: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const load = async (id: string): Promise<StoreProduct> => {
    const { perafly } = await requireSession();
    try {
        return await perafly.store.admin.products.get(id);
    } catch (error) {
        if (isPeraflyError(error) && (error.status === 404 || error.status === 400)) notFound();
        throw error;
    }
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    if (!storeAllows(await storeAccess(), "products")) return { title: T.product };
    try {
        return { title: (await load((await params).product)).name };
    } catch (error) {
        if (isPeraflyError(error)) return { title: T.product };
        throw error;
    }
}

export default async function EditProduct({ params, searchParams }: Props) {
    const access = await storeAccess();
    if (!storeAllows(access, "products")) return <StoreNoAccess area="products" />;
    let product: StoreProduct;
    try {
        product = await load((await params).product);
    } catch (error) {
        const shown = storeErrorState(error, STORE_HREF.products, "products");
        if (shown) return shown;
        throw error;
    }
    const [search, data, summary] = await Promise.all([searchParams, editorData(product), storeSummary()]);
    const mayWrite = storeAllows(access, "products", "write");
    const stockId = typeof search.stock === "string" ? search.stock : "";
    const stockVariant = mayWrite && stockId ? product.variants.find((variant) => variant.id === stockId) : undefined;
    return (
        <ProductEditor
            product={product}
            currency={data.settings?.currency ?? summary?.currency ?? "TRY"}
            settings={data.settings}
            categories={data.categories}
            tags={data.tags}
            related={data.related}
            mayWrite={mayWrite}
            mayUpload={data.mayUpload}
            maySettings={access.settings}
            origin={data.origin}
            search={search}
        >
            {stockVariant ? <StockSheet product={product} variant={stockVariant} /> : null}
        </ProductEditor>
    );
}
