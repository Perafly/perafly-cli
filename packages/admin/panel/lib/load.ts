/* Panelin bir sayfası için veri yükleme. */
import { cache } from "react";
import { notFound } from "next/navigation";
import { isPeraflyError, type Collection, type StoreSettings } from "@perafly/site";
import { requireSession } from "./session";

/**
 * Oturumdaki kullanıcının rolünün okuyabildiği koleksiyonlar, alanlarıyla. İstek başına bir kez sorulur: sayfa da
 * başlığı da buna bakar; kayıt formu ayrıca ilişki alanlarının gösterdiği koleksiyonları okur.
 */
export const readableCollections = cache(async (): Promise<Collection[]> => (await requireSession()).perafly.collections.list());

/**
 * Mağazanın ayarları (backend docs/API.md §24.2): para birimi ürün fiyatlarının birimidir. İstek başına bir kez sorulur;
 * mağaza kurulmamış projede de varsayılanlarla cevap gelir, mağazanın varlığı bu yüzden şemadan okunur (./store.ts).
 */
export const storeSettings = cache(async (): Promise<StoreSettings> => (await requireSession()).perafly.store.settings());

/** İçlerinden biri, adıyla. Olmayan koleksiyon ile rolün okuyamadığı koleksiyon aynı "bulunamadı"dır */
export const readableCollection = async (name: string): Promise<Collection> => (await readableCollections()).find((entry) => entry.name === name) ?? notFound();

/**
 * `promise` olmadan gösterilemeyen sayfa için: var olmayan ya da bu kullanıcının rolünün okuyamadığı şey "bulunamadı"
 * sayfasıdır. API ikisine de aynı cevabı verir, panel de öyle. Diğer hatalar (ağ) hata sayfasına gider.
 */
export const found = async <T>(promise: Promise<T>): Promise<T> => {
    try {
        return await promise;
    } catch (error) {
        if (isPeraflyError(error) && (error.status === 404 || error.status === 403)) notFound();
        throw error;
    }
};
