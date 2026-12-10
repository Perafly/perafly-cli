/*
 * Hazır içerik: sitenin bölüm ve sayfa şablonlarını (`@site/templates`) kataloğa göre gerçek bloklara çevirir.
 */
import { BLOCKS } from "@site/blocks";
import { seedBlock } from "./core/normalize";
import type { Block, PageTemplate, SectionTemplate } from "./core/types";

/** Şablonun bölümü, yeni kimliklerle; tarifi katalogla uyuşmuyorsa `null` */
export const buildSection = (template: SectionTemplate, id: () => string): Block | null => seedBlock(BLOCKS, template.block, id);

/** Şablonun bölümleri, yeni kimliklerle; kurulamayan bölüm atlanır */
export const buildPage = (template: PageTemplate, id: () => string): Block[] =>
  template.sections.flatMap((seed) => {
    const block = seedBlock(BLOCKS, seed, id);
    // Sayfanın kökünde yalnız bölüm durur
    return block && BLOCKS.get(block.type)?.root === true ? [block] : [];
  });
