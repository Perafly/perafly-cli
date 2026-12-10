/*
 * Sayfaların arama görünümü: hangi sayfanın başlığı ve açıklaması eksik, hangi görselin alternatif metni yok.
 *
 * Panelin SEO ekranı bu raporu gösterir. Rapor yalnız sayılabilen şeyi sayar: sayfanın ayarları (başlık, açıklama,
 * paylaşım görseli, arama motorlarına kapalı mı) ve belgesindeki görseller. Görselleri blok kataloğundan bulur: türün
 * alan tanımında görsel olan her alan (liste alanının görsel alt alanları dahil). Bölümün arka plan görseli süstür ve
 * sayılmaz.
 *
 * Alternatif metni boş görsel her zaman hata değildir: süs görseli boş bırakılır. Rapor bunu ayırt edemez; ekran sayıyı
 * "eksik" diye değil "boş" diye söyler ve kararı kişiye bırakır.
 *
 * Bu dosyada React ve Next.js yoktur: `npm test` burada koşar.
 */
import type { Block, Catalog, PageDoc } from "./types";

/** Raporun bir sayfa hakkında bildikleri: ayarları (kaydınki ya da koddaki varsayılan) ve belgesi */
export interface SeoInput {
  path: string;
  name: string;
  title: string;
  description: string;
  /** Paylaşım görselinin adresi; boşsa sitenin varsayılan görseli kullanılır */
  image: string;
  noindex: boolean;
  doc: PageDoc;
}

export interface SeoPage {
  path: string;
  name: string;
  title: boolean;
  description: boolean;
  /** Sayfanın kendi paylaşım görseli var */
  image: boolean;
  noindex: boolean;
  /** Belgedeki görsellerin sayısı ve alternatif metni boş olanlar */
  images: number;
  emptyAlt: number;
}

export interface SeoReport {
  /** Verilen sırayla */
  pages: SeoPage[];
  /** Arama motorlarına açık sayfalar; `done`: başlığı ve açıklaması dolu olanlar */
  metadata: { done: number; total: number };
  /** Bütün sayfalardaki görseller; `done`: alternatif metni dolu olanlar */
  alt: { done: number; total: number };
}

const filled = (value: unknown): boolean => typeof value === "string" && value.trim() !== "";

interface Count {
  images: number;
  emptyAlt: number;
}

/** Görsel alanının değeri: adresi doluysa sayılır */
const countImage = (value: unknown, count: Count): void => {
  if (typeof value !== "object" || value === null) return;
  const image = value as { src?: unknown; alt?: unknown };
  if (!filled(image.src)) return;
  count.images += 1;
  if (!filled(image.alt)) count.emptyAlt += 1;
};

const countBlock = (block: Block, catalog: Catalog, count: Count): void => {
  for (const field of catalog.get(block.type)?.fields ?? []) {
    const value = block.props[field.name];
    if (field.type === "image") countImage(value, count);
    else if (field.type === "list" && Array.isArray(value)) {
      const images = field.fields.filter((sub) => sub.type === "image");
      for (const item of value) {
        if (typeof item !== "object" || item === null) continue;
        for (const sub of images) countImage((item as Record<string, unknown>)[sub.name], count);
      }
    }
  }
  for (const children of Object.values(block.slots ?? {})) children.forEach((child) => countBlock(child, catalog, count));
};

export const seoReport = (pages: readonly SeoInput[], catalog: Catalog): SeoReport => {
  const rows: SeoPage[] = pages.map((page) => {
    const count: Count = { images: 0, emptyAlt: 0 };
    page.doc.blocks.forEach((block) => countBlock(block, catalog, count));
    return { path: page.path, name: page.name, title: filled(page.title), description: filled(page.description), image: filled(page.image), noindex: page.noindex, ...count };
  });
  const open = rows.filter((row) => !row.noindex);
  const images = rows.reduce((sum, row) => sum + row.images, 0);
  return {
    pages: rows,
    metadata: { done: open.filter((row) => row.title && row.description).length, total: open.length },
    alt: { done: images - rows.reduce((sum, row) => sum + row.emptyAlt, 0), total: images },
  };
};
