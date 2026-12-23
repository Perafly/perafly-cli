/*
 * Mağazanın panelde sunucuda okunan yarısı (backend docs/API.md §24): oturumun mağazada neye erişebildiği ve mağazanın
 * durumu. Saf hesaplar ./store.ts'tedir.
 *
 *   storeAccess()    rolün izinleri (SDK `canStore`, `canStoreSettings`, `canRefund`); API çağrısı yapmaz
 *   storeSummary()   mağazanın ana sayfasının sayıları (`getStoreSummary`): `setUp` mağazanın kurulu olup olmadığıdır
 *   storeState()     ayarlar ekranları için: kurulu (ayarlarıyla), kurulmamış, eski mağaza aktarılıyor, erişim yok
 *   storeSetUp()     kurulu mu: evet, hayır ya da bilinmiyor (`null`: rolün mağaza izni yok ya da okunamadı)
 *   storeHasOrder()  mağazada bu kimlikle sipariş var mı (ilk mağaza sürümünün kaydı aktarılmış mı)
 *
 * Kurulmamış mağaza bir hata değil, bir durumdur: ekran "Mağazayı kur" der. Her biri istek başına bir kez sorulur
 * (`cache`): çerçeve ve sayfa aynı cevabı paylaşır. Burada yalnız neyin gösterileceğine karar verilir; neye izin
 * verildiğini API denetler.
 *
 * Yalnız sunucuda (oturumu okur).
 */
import "server-only";
import { cache } from "react";
import { canRefund, canStore, canStoreSettings, isPeraflyError, type Grants, type StoreArea, type StoreSettings, type StoreSummary } from "@perafly/site";
import { requireSession } from "./session";
import { STORE_AREAS, storeAccessOf, storeAllows, type StoreAccess, type StoreLevelValue } from "./store";

const levelOf = (grants: Grants | null | undefined, area: StoreArea): StoreLevelValue => (canStore(grants, area, "write") ? "write" : canStore(grants, area, "read") ? "read" : "none");

/** Rolün izinlerinden mağaza erişimi (saf: çerçevenin ve testlerin kullandığı biçim) */
export const storeAccessFromGrants = (grants: Grants | null | undefined): StoreAccess =>
    storeAccessOf({
        ...(Object.fromEntries(STORE_AREAS.map((area) => [area, levelOf(grants, area)])) as Record<StoreArea, StoreLevelValue>),
        settings: canStoreSettings(grants),
        refunds: canRefund(grants),
    });

/** Oturumdaki rolün mağaza erişimi */
export const storeAccess = cache(async (): Promise<StoreAccess> => storeAccessFromGrants((await requireSession()).session.grants));

/**
 * Mağazanın ana sayfasının sayıları ve kurulum listesi. Rolün mağaza izni yoksa ya da okunamazsa (izin, ağ, eski
 * mağazanın aktarılması) `null`: çağıran sayıları göstermez. Kurulmamış mağaza `setUp: false` ile gelir.
 */
export const storeSummary = cache(async (): Promise<StoreSummary | null> => {
    if (!(await storeAccess()).any) return null;
    try {
        return await (await requireSession()).perafly.store.admin.summary();
    } catch (error) {
        if (isPeraflyError(error)) return null;
        throw error;
    }
});

/** Mağazanın ayarlar ekranlarındaki durumu */
export type StoreState =
    | { kind: "ready"; settings: StoreSettings }
    /** `setupStore` çağrılmamış: ekran kurulum düğmesini gösterir */
    | { kind: "not_set_up" }
    /** İlk mağazanın kayıtları bir kez aktarılıyor (409 `store_importing`): biraz sonra yeniden denenir */
    | { kind: "importing"; retryAfterSeconds: number | null }
    /** Rol ayarları okuyamıyor ya da proje yok (403, 404) */
    | { kind: "forbidden" };

/**
 * Mağazanın ayarları ve durumu (`getStoreSettings`). Kurulmamış ve aktarılan mağaza bir durumdur; ağ hatası ve
 * beklenmeyen cevap hata sayfasına gider.
 */
export const storeState = cache(async (): Promise<StoreState> => {
    try {
        return { kind: "ready", settings: await (await requireSession()).perafly.store.settings() };
    } catch (error) {
        if (isPeraflyError(error, "store_not_set_up")) return { kind: "not_set_up" };
        if (isPeraflyError(error, "store_importing")) {
            const seconds = error.problem.retryAfterSeconds;
            return { kind: "importing", retryAfterSeconds: typeof seconds === "number" && Number.isFinite(seconds) ? seconds : (error.retryAfter ?? null) };
        }
        if (isPeraflyError(error) && (error.status === 403 || error.status === 404)) return { kind: "forbidden" };
        throw error;
    }
});

/**
 * Mağaza kurulu mu: özetten (rolün mağaza izni varsa). Bilinmiyorsa `null`: çağıran bilinmeyeni "kurulu değil" saymaz
 * (eski mağazanın koleksiyonları o zaman İçerik'te görünmeye devam eder).
 */
export const storeSetUp = cache(async (): Promise<boolean | null> => (await storeSummary())?.setUp ?? null);

/**
 * Mağazada bu kimlikle bir sipariş var mı. İlk mağaza sürümünün `orders` kaydı aktarıldıysa aynı `rec_…` kimliğiyle
 * mağazadadır (API §24.11); işletim kaydı bozuk olduğu için aktarılamayan kayıt yalnız eski koleksiyonda durur.
 * Bilinemiyorsa (rol siparişleri okuyamıyor, kayıt aktarılmamış, API okunamadı) `false`: çağıran eski kaydı göstermeye
 * devam eder, var olmayan bir sayfaya yönlendirmez.
 */
export const storeHasOrder = cache(async (id: string): Promise<boolean> => {
    if (!storeAllows(await storeAccess(), "orders")) return false;
    try {
        await (await requireSession()).perafly.store.admin.orders.get(id);
        return true;
    } catch (error) {
        if (isPeraflyError(error)) return false;
        throw error;
    }
});
