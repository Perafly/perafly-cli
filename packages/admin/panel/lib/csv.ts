/*
 * Dışa aktarma indirmelerinin saf yardımcıları (./csvDownload.ts): dosya adı ve seçili satırların kimlikleri.
 */

/** Dosya adı yalnız güvenli karakterlerle; `.csv` ile biter */
export const safeFilename = (name: string, fallback: string): string => {
    const cleaned = name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
    const base = cleaned || fallback;
    return base.toLowerCase().endsWith(".csv") ? base : `${base}.csv`;
};

/** Seçili satırların kimlikleri (`?ids=…`), tekrarsız, en çok 100 */
export const idsOf = (search: URLSearchParams): string[] => {
    const seen = new Set<string>();
    for (const value of search.getAll("ids").flatMap((entry) => entry.split(","))) {
        const id = value.trim();
        if (id && id.length <= 64 && /^[A-Za-z0-9_-]+$/.test(id)) seen.add(id);
        if (seen.size === 100) break;
    }
    return [...seen];
};
