/*
 * `@site/blocks`: blok kataloğu (sunucuda ve tarayıcıda). Sayfa düzenleyicisinin "Ekle" paneli, belgenin doğrulanması
 * ve sayfaların çizimi blok türlerini buradan öğrenir.
 *
 * Başlangıç hâlinde katalog boştur: yalnız panel olan sitenin bloğu yoktur. Düzenleyiciyi eklemeden önce blokları
 * yazın (`defineBlock`): node_modules/@perafly/admin/docs/blocks.md, docs/site-guide.md §3.
 */
import type { SiteBlocks } from "@perafly/admin/contract";

/** Ekle panelindeki sırayla */
export const BLOCK_LIST: SiteBlocks["BLOCK_LIST"] = [];

/** Tür adı → tanım */
export const BLOCKS: SiteBlocks["BLOCKS"] = new Map(BLOCK_LIST.map((def) => [def.type, def]));
