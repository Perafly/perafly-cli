import "server-only";

/*
 * İndirim düzenleyicisinin okumaları (../../../next/store/discounts/new.tsx, edit.tsx): mağazanın para birimi,
 * kategoriler (kategori seçicisi için ağaç sırasıyla) ve kapsamdaki ürünlerin adları. Kategori ve ürün okuması ürün iznine
 * bağlıdır (`store.products`); rol okuyamıyorsa seçici yalnız kimlikleri gösterir, sayfa açılmaya devam eder.
 */
import { isPeraflyError, type PeraflyClient, type StoreCategory } from "@perafly/site";
import { storeState, storeSummary } from "../../lib/storeAccess";
import { moneyRange } from "../../lib/storeFormat";
import type { CategoryOption, PickedProduct } from "./Pickers";

/** Mağazanın para birimi: özetten, yoksa ayarlardan. Okunamazsa boş dize (tutar girdisi simgesiz görünür) */
export const storeCurrency = async (): Promise<string> => {
    const summary = await storeSummary();
    if (summary?.currency) return summary.currency;
    const state = await storeState();
    return state.kind === "ready" ? state.settings.currency : "";
};

/** Kategoriler ağaç sırasıyla (her kök, ardından altları; aynı düzeyde `position`, sonra ad) */
export const categoryOptions = (categories: readonly StoreCategory[]): CategoryOption[] => {
    const children = new Map<string | null, StoreCategory[]>();
    const known = new Set(categories.map((category) => category.id));
    for (const category of categories) {
        const parent = category.parentId && known.has(category.parentId) ? category.parentId : null;
        children.set(parent, [...(children.get(parent) ?? []), category]);
    }
    const out: CategoryOption[] = [];
    const seen = new Set<string>();
    const walk = (parent: string | null, depth: number) => {
        const list = [...(children.get(parent) ?? [])].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, "tr"));
        for (const category of list) {
            if (seen.has(category.id)) continue;
            seen.add(category.id);
            out.push({ id: category.id, name: category.name, depth, productCount: category.productCount });
            if (depth < 2) walk(category.id, depth + 1);
        }
    };
    walk(null, 0);
    return out;
};

/** Bütün kategoriler; rol okuyamıyorsa `null` */
export const loadCategories = async (perafly: PeraflyClient): Promise<CategoryOption[] | null> => {
    try {
        return categoryOptions(await perafly.store.admin.categories.list());
    } catch (error) {
        if (isPeraflyError(error) && (error.status === 403 || error.status === 404)) return null;
        throw error;
    }
};

/**
 * Kapsamdaki ürünler, adlarıyla (ürün listesi `ids` ile, 100'lük parçalar). Bulunamayan ya da rolün okuyamadığı ürün
 * kimliğiyle görünür; seçili kalır.
 */
export const loadProducts = async (perafly: PeraflyClient, ids: readonly string[], currency: string, unknown: string): Promise<PickedProduct[]> => {
    if (!ids.length) return [];
    const found = new Map<string, PickedProduct>();
    try {
        for (let start = 0; start < ids.length; start += 100) {
            const chunk = ids.slice(start, start + 100);
            const page = await perafly.store.admin.products.list({ ids: chunk, limit: 100 });
            for (const product of page.data) {
                found.set(product.id, { id: product.id, name: product.name, note: currency ? moneyRange(product.price.minMinor, product.price.maxMinor, currency) : undefined });
            }
        }
    } catch (error) {
        if (!(isPeraflyError(error) && (error.status === 403 || error.status === 404))) throw error;
    }
    return ids.map((id) => found.get(id) ?? { id, name: unknown, note: id });
};
