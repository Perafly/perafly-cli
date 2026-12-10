/*
 * Panelin SEO ekranının verisi: sitenin sayfalarının arama görünümü raporu (../core/seo.ts).
 *
 * Sayfalar panelin gördüğü hâlleriyle okunur (./admin.ts `loadPages`): yerleşik sayfalar ve oturumdaki rolün okuyabildiği
 * kayıtlar, kaydedilmiş son hâlleriyle (taslak dahil). Rapor bu yüzden "kaydettiğim şey tamam mı" sorusunu cevaplar;
 * yayındaki site taslağı yayınlanana dek eskisini gösterir.
 */
import "server-only";
import { cache } from "react";
import { BLOCKS } from "@site/blocks";
import { seoReport, type SeoReport } from "../core/seo";
import { loadPages } from "./admin";

export const loadSeo = cache(async (): Promise<SeoReport> => {
  const { pages } = await loadPages();
  return seoReport(
    pages.map((page) => ({
      path: page.path,
      name: page.name,
      title: page.settings.title,
      description: page.settings.description,
      image: page.settings.image.src,
      noindex: page.settings.noindex,
      doc: page.doc,
    })),
    BLOCKS,
  );
});
