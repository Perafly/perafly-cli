/*
 * İndirim listesinin adres durumu (../../lib/listState.ts). Değerler sözleşmenindir (backend app/v1/openapiStore.ts
 * `listStoreDiscounts`). API indirimleri sıralatmaz: tek "sıra" vardır ve sorguya gönderilmez.
 *
 * Sekmeler başvuru paneldeki gibi üçtür: Etkin · Zamanlandı · Etkin değil. Sekmesiz adres "Etkin"dir; bu yüzden `status`
 * süzgecinin adreste yalnız öteki iki değeri vardır ve sorguya `discountStatusOf` ile gider.
 */
import type { ListSpec, ListState } from "../../lib/listState";

export const DISCOUNT_TAB_VALUES = ["active", "scheduled", "inactive"] as const;
export type DiscountTab = (typeof DISCOUNT_TAB_VALUES)[number];

export const DISCOUNT_LIST: ListSpec = {
    sorts: ["default"],
    filters: {
        status: { values: ["scheduled", "inactive"] },
        automatic: { values: ["true", "false"] },
    },
};

/** Listenin sekmesi: adreste yoksa `active` */
export const discountStatusOf = (state: ListState): DiscountTab => {
    const value = state.filters.status?.[0];
    return value === "scheduled" || value === "inactive" ? value : "active";
};
