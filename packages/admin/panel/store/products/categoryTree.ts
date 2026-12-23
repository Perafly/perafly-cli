/*
 * Kategorilerin ağacı (backend docs/API.md §24: en çok üç düzey): sıralı liste ve derinlik, bir kategorinin taşınabileceği
 * üst kategoriler, kardeşler arasında yukarı ve aşağı taşıma, yeni kategorinin sırası.
 *
 * Saf modüldür; testleri ./categoryTree.test.ts'tedir.
 */

/** Bir kategorinin burada bilinen kadarı (SDK `StoreCategory` buna uyar) */
export interface CategoryLike {
    id: string;
    name: string;
    parentId: string | null;
    position: number;
}

/** En derin düzeyin sırası (0: üst düzey): üç düzey */
export const MAX_DEPTH = 2;

/** Üst kategorisi listede olmayan kategori üst düzeydedir */
const parentOf = <C extends CategoryLike>(category: C, ids: ReadonlySet<string>): string | null => (category.parentId && ids.has(category.parentId) ? category.parentId : null);

const bySiblingOrder = (a: CategoryLike, b: CategoryLike): number => a.position - b.position || a.name.localeCompare(b.name, "tr");

/** Kardeşler, sıralarıyla */
export const siblingsOf = <C extends CategoryLike>(all: readonly C[], parentId: string | null): C[] => {
    const ids = new Set(all.map((category) => category.id));
    return all.filter((category) => parentOf(category, ids) === parentId).sort(bySiblingOrder);
};

/** Ağaç sırası: her kategori üst kategorisinin hemen altında, `position` sırasıyla; derinlik girintidir */
export const categoryTree = <C extends CategoryLike>(all: readonly C[]): { category: C; depth: number }[] => {
    const out: { category: C; depth: number }[] = [];
    const seen = new Set<string>();
    const walk = (parent: string | null, depth: number) => {
        for (const category of siblingsOf(all, parent)) {
            if (seen.has(category.id)) continue;
            seen.add(category.id);
            out.push({ category, depth });
            if (depth < 10) walk(category.id, depth + 1);
        }
    };
    walk(null, 0);
    return out;
};

/** Kategorinin derinliği (0: üst düzey) */
export const depthOf = (all: readonly CategoryLike[], id: string): number => categoryTree(all).find((entry) => entry.category.id === id)?.depth ?? 0;

/** Kategorinin altındaki bütün kategoriler (kendisi değil) */
export const descendantsOf = (all: readonly CategoryLike[], id: string): Set<string> => {
    const out = new Set<string>();
    const ids = new Set(all.map((category) => category.id));
    let frontier = [id];
    while (frontier.length) {
        const next = all.filter((category) => frontier.includes(parentOf(category, ids) ?? "") && !out.has(category.id)).map((category) => category.id);
        next.forEach((child) => out.add(child));
        frontier = next;
    }
    return out;
};

/** Kategorinin altındaki ağacın yüksekliği: altı boşsa 0, yalnız çocukları varsa 1 */
export const heightOf = (all: readonly CategoryLike[], id: string): number => {
    const tree = categoryTree(all);
    const own = tree.find((entry) => entry.category.id === id)?.depth ?? 0;
    const below = descendantsOf(all, id);
    return tree.filter((entry) => below.has(entry.category.id)).reduce((height, entry) => Math.max(height, entry.depth - own), 0);
};

/**
 * Kategorinin (yeni kategoride `null`) üst kategorisi olabilecekler, ağaç sırasıyla: kendisi ve altındakiler olamaz,
 * taşınınca en derin düzey üçüncüyü geçmemeli.
 */
export const parentChoices = <C extends CategoryLike>(all: readonly C[], id: string | null): { category: C; depth: number }[] => {
    const below = id ? descendantsOf(all, id) : new Set<string>();
    const height = id ? heightOf(all, id) : 0;
    return categoryTree(all).filter(({ category, depth }) => category.id !== id && !below.has(category.id) && depth + 1 + height <= MAX_DEPTH);
};

/**
 * Kardeşleri arasında bir yukarı ya da aşağı taşıma: kardeşlerin yeni sıraları (0, 1, 2…), yalnız değişenler. Kategori
 * zaten başta ya da sondaysa boş.
 */
export const moveWithin = (all: readonly CategoryLike[], id: string, direction: "up" | "down"): { id: string; position: number }[] => {
    const category = all.find((entry) => entry.id === id);
    if (!category) return [];
    const ids = new Set(all.map((entry) => entry.id));
    const siblings = siblingsOf(all, parentOf(category, ids));
    const index = siblings.findIndex((entry) => entry.id === id);
    const target = direction === "up" ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= siblings.length) return [];
    const order = [...siblings];
    [order[index], order[target]] = [order[target], order[index]];
    return order.flatMap((entry, position) => (entry.position === position ? [] : [{ id: entry.id, position }]));
};

/** Yeni kategorinin sırası: kardeşlerinin sonu */
export const nextPosition = (all: readonly CategoryLike[], parentId: string | null): number => siblingsOf(all, parentId).reduce((last, entry) => Math.max(last, entry.position + 1), 0);

/** Kategori kardeşlerinin başında ya da sonunda mı (taşıma düğmeleri) */
export const edgesOf = (all: readonly CategoryLike[], id: string): { first: boolean; last: boolean } => {
    const category = all.find((entry) => entry.id === id);
    if (!category) return { first: true, last: true };
    const siblings = siblingsOf(all, parentOf(category, new Set(all.map((entry) => entry.id))));
    const index = siblings.findIndex((entry) => entry.id === id);
    return { first: index <= 0, last: index === siblings.length - 1 };
};
