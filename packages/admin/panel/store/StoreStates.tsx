/*
 * Mağaza sayfalarının ortak durumları: rolün açmadığı sayfa, kurulmamış mağaza, aktarılan eski mağaza. Her mağaza
 * sayfası önce erişimi sorar (../lib/storeAccess.ts `storeAccess`, ../lib/store.ts `storeAllows`) ve gerekirse bunlardan
 * birini döner:
 *
 *   const access = await storeAccess();
 *   if (!storeAllows(access, "products")) return <StoreNoAccess area="products" />;
 *   const summary = await storeSummary();
 *   if (summary && !summary.setUp) return <StoreNotSetUp />;
 *
 * Bu yalnız neyin gösterileceğidir; neye izin verildiğine API karar verir.
 */
import type { ReactNode } from "react";
import { isPeraflyError } from "@perafly/site";
import { Icon } from "../../editor/icons";
import { LinkButton, Notice } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import { NoAccess } from "../components/NoAccess";
import { messageOf } from "../lib/errors";
import type { StoreAreaValue } from "../lib/store";
import { STORE_HREF } from "../shell/model";
import "../styles/fields.css";
import "../styles/kit.css";

const T = texts({
    tr: {
        permission: { products: "ürünleri görme", orders: "siparişleri görme", customers: "müşterileri görme", discounts: "indirimleri görme", settings: "mağaza ayarlarını yönetme", refunds: "iade yapma", any: "mağazayı görme" },
        what: "bu sayfayı görebilir",
        notSetUpTitle: "Mağaza henüz kurulmadı",
        notSetUpText: "Mağazayı kurduğunuzda ürün ekleyebilir, ödemeleri bağlayabilir ve sipariş alabilirsiniz.",
        setUp: "Mağazaya git",
        importingTitle: "Mağaza hazırlanıyor",
        importingText: (minutes: number | null) => (minutes ? `İlk mağazanın kayıtları aktarılıyor. Yaklaşık ${minutes} dakika sonra yeniden açın.` : "İlk mağazanın kayıtları aktarılıyor. Birkaç saniye sonra yeniden deneyin."),
        reload: "Yeniden dene",
    },
    en: {
        permission: { products: "view products", orders: "view orders", customers: "view customers", discounts: "view discounts", settings: "manage store settings", refunds: "issue refunds", any: "view the store" },
        what: "see this page",
        notSetUpTitle: "The store isn't set up yet",
        notSetUpText: "Once the store is set up you can add products, connect payments and take orders.",
        setUp: "Go to the store",
        importingTitle: "The store is getting ready",
        importingText: (minutes: number | null) => (minutes ? `The first store's records are being moved over. Open this again in about ${minutes} minutes.` : "The first store's records are being moved over. Try again in a few seconds."),
        reload: "Try again",
    },
});

/** Rolün açmadığı mağaza sayfası; `area` hangi iznin gerektiğini söyler */
export function StoreNoAccess({ area = "any" }: { area?: StoreAreaValue | "settings" | "refunds" | "any" }) {
    return <NoAccess what={T.what} permission={T.permission[area]} />;
}

/** Kurulmamış mağaza: kurulum mağazanın ana sayfasındadır (orada "Mağazayı kur" düğmesi durur) */
export function StoreNotSetUp({ action }: { action?: ReactNode }) {
    return (
        <div className="pfc-state">
            <div className="pfs-empty">
                <span className="pfs-empty-icon">
                    <Icon name="card" size={18} />
                </span>
                <h2 className="pfs-empty-title">{T.notSetUpTitle}</h2>
                <p className="pfs-empty-text">{T.notSetUpText}</p>
                <div className="pfs-empty-action">
                    {action ?? (
                        <LinkButton href={STORE_HREF.home} variant="dark" upper>
                            {T.setUp}
                        </LinkButton>
                    )}
                </div>
            </div>
        </div>
    );
}

/** Eski mağazanın kayıtları aktarılıyor (409 `store_importing`; API §24.11: birkaç saniye sonra yeniden denenir) */
export function StoreImporting({ retryAfterSeconds, href }: { retryAfterSeconds: number | null; href: string }) {
    const minutes = retryAfterSeconds ? Math.max(1, Math.ceil(retryAfterSeconds / 60)) : null;
    return (
        <div className="pfc-state">
            <div className="pfs-empty">
                <span className="pfs-empty-icon">
                    <Icon name="timer" size={18} />
                </span>
                <h2 className="pfs-empty-title">{T.importingTitle}</h2>
                <p className="pfs-empty-text">{T.importingText(minutes)}</p>
                <div className="pfs-empty-action">
                    <LinkButton href={href} variant="outline" upper>
                        {T.reload}
                    </LinkButton>
                </div>
            </div>
        </div>
    );
}

/**
 * Bir mağaza okumasının hatası, sayfanın durumu olarak: kurulmamış mağaza, aktarılan eski mağaza, rolün açmadığı alan.
 * Başka bir hata `null` döner; çağıran onu yeniden fırlatır (hata sayfası).
 *
 *   try { page = await perafly.store.admin.products.list(query); }
 *   catch (error) { const state = storeErrorState(error, BASE, "products"); if (state) return state; throw error; }
 */
export const storeErrorState = (error: unknown, href: string, area?: StoreAreaValue | "settings"): ReactNode | null => {
    if (isPeraflyError(error, "store_not_set_up")) return <StoreNotSetUp />;
    if (isPeraflyError(error, "store_importing")) {
        const seconds = error.problem.retryAfterSeconds;
        return <StoreImporting retryAfterSeconds={typeof seconds === "number" && Number.isFinite(seconds) ? seconds : (error.retryAfter ?? null)} href={href} />;
    }
    if (isPeraflyError(error) && error.status === 403) return <StoreNoAccess area={area ?? "any"} />;
    return null;
};

/** Bir indirme ya da yönlendirmenin listeye bıraktığı hata (`?error=<kod>`), panelin dilinde */
export function ListError({ search }: { search: Readonly<Record<string, string | string[] | undefined>> }) {
    const code = typeof search.error === "string" ? search.error : null;
    if (!code || !/^[a-z0-9_]{1,64}$/.test(code)) return null;
    return (
        <div className="pfk-list-error">
            <Notice kind="error">{messageOf(code)}</Notice>
        </div>
    );
}
