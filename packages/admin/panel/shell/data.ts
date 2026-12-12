/*
 * Çerçevenin ve panel sayfalarının sunucuda topladığı küçük şeyler: oturumun izinlerinden neyin gösterileceği ve bir süs
 * okunamadığında sayfanın yine açılması.
 *
 * Yalnız sunucuda: sayfa düzenleyicisinin modülünü içe aktarır (`server-only`).
 */
import { can, canManageUsers, canMedia, canReadAnalytics, isPeraflyError, type Grants } from "@perafly/site";
import { SETTINGS } from "../../pages/admin";
import { builderEnabled } from "../../pages/enabled";
import { hasStore, type StoreCollectionShape } from "../lib/store";
import type { Access } from "./model";

/**
 * Oturumdaki rolün görebildikleri. Yalnız neyin çizileceğine karar verir; neye izin verildiğini API denetler. Mağazanın
 * kurulu olup olmadığı rolün okuyabildiği koleksiyonlardan anlaşılır (`readableCollections()`; okunamadıysa boş liste).
 */
export const accessOf = (grants: Grants, collections: readonly StoreCollectionShape[]): Access => ({
    builder: builderEnabled(),
    media: canMedia(grants),
    styles: can(grants, SETTINGS, "update"),
    users: canManageUsers(grants),
    analytics: canReadAnalytics(grants),
    store: hasStore(collections),
});

/**
 * Okunamayan özet (ağ, izin) yerine `fallback`: kenar çubuğunun rozeti ya da ana sayfanın bir listesi yüzünden panel
 * açılmaz olmaz. Perafly'ın hatası olmayan (bir yazılım hatası) yine fırlatılır.
 */
export const tolerate = async <T>(promise: Promise<T>, fallback: T): Promise<T> => {
    try {
        return await promise;
    } catch (error) {
        if (isPeraflyError(error)) return fallback;
        throw error;
    }
};
