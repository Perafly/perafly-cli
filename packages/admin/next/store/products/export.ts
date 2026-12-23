/*
 * Ürünlerin CSV'si (`GET /admin/store/products/export`): listenin adresindeki arama ve süzgeçlerle ya da seçili
 * satırlarla (`?ids=…`, toplu işlem çubuğunun "Dışa aktar"ı). API dışa aktarmayı POST ile yapar (`exportStoreProducts`);
 * bu uç yalnız oturumla çağırır ve dosyayı indirme olarak verir (../../../panel/lib/csvDownload.ts). API reddederse aynı
 * listeye `?error=<kod>` ile döner. Okuma yapar, hiçbir şey değiştirmez.
 *
 * Dışa aktarmanın süzgeçleri listeninkilerdir: `q`, görünürlük, tür, kategori, etiket, stok ve iki onay kutusu
 * ("indirimde", "öne çıkan"; API'ye `true` olarak gider, işaretsizse gönderilmez). Gövdeyi
 * ../../../panel/store/products/list.ts `productExportOf` kurar. SDK'nın `StoreProductExportInput`'u bu sürümde ikisini
 * saymaz; API kabul eder (backend app/v1/openapiStore.ts `exportStoreProducts`) ve SDK gövdeyi olduğu gibi gönderir.
 */
import type { StoreProductExportInput } from "@perafly/site";
import { idsOf } from "../../../panel/lib/csv";
import { csvDownload } from "../../../panel/lib/csvDownload";
import { listHref, parseList } from "../../../panel/lib/listState";
import { STORE_HREF } from "../../../panel/shell/model";
import { PRODUCT_LIST, productExportOf } from "../../../panel/store/products/list";

export async function GET(request: Request): Promise<Response> {
    const search = new URL(request.url).searchParams;
    const state = parseList(search, PRODUCT_LIST);
    const input: StoreProductExportInput = productExportOf(state, idsOf(search));
    return csvDownload(listHref(STORE_HREF.products, state, PRODUCT_LIST), "products", ({ perafly }) => perafly.store.admin.products.export(input));
}
