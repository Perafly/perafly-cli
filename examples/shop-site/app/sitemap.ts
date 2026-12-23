import type { MetadataRoute } from "next";
import { getCategories, getProducts } from "@/lib/catalog";
import { getInfoPages } from "@/lib/content";
import { CATALOG, categoryHref, productHref } from "@/lib/paths";
import { isConfigured } from "@/lib/perafly";

/*
 * The shop's addresses for search engines: the home page, the catalogue, the categories, the products on sale (up to
 * the first 500) and the shop's own pages. Addresses are absolute when SITE_URL is set (the published address);
 * otherwise they are paths, which search engines resolve against the sitemap's own address.
 */
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const base = (process.env.SITE_URL || "").replace(/\/+$/, "");
    const at = (path: string) => (path.startsWith("/") ? `${base}${path}` : path);
    if (!isConfigured()) return [{ url: at("/") }];
    const products = [];
    for (let offset = 0; offset < 500; offset += 100) {
        const page = await getProducts({ limit: 100, offset });
        products.push(...page.data);
        if (offset + page.data.length >= page.total || !page.data.length) break;
    }
    const [categories, pages] = await Promise.all([getCategories(), getInfoPages()]);
    return [
        { url: at("/") },
        { url: at(CATALOG) },
        ...categories.filter((c) => c.productCount > 0).map((c) => ({ url: at(categoryHref(c.slug)), lastModified: c.updatedAt })),
        ...products.map((p) => ({ url: at(productHref(p.slug)), lastModified: p.updatedAt, ...(p.images[0] ? { images: [at(p.images[0].src)] } : {}) })),
        ...pages.flatMap((p) => (p.slug ? [{ url: at(`/${encodeURIComponent(p.slug)}`), lastModified: p.updatedAt }] : []))
    ];
}
