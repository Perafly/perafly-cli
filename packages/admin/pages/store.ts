/*
 * Bir adresin sayfası: `pages` koleksiyonundaki kayıt ya da, kayıt yoksa, koddaki yerleşik sayfa.
 *
 * Kayıtların hepsi tek istekte okunur ve Next.js'in önbelleğinde durur (lib/content.ts `getPageRecords`); adres
 * bellekte aranır. Böylece olmayan bir adrese gelen her istek Perafly'a yeni bir istek açmaz. Ziyaretçi yayınlanmış
 * kayıtları, taslak önizlemesi taslakları görür: ayrım lib/content.ts'teki istemcidedir.
 */
import "server-only";
import { cache } from "react";
import type { ContentRecord } from "@perafly/site";
import { BUILTIN, getContent, getPageRecords } from "@site/server";
import { BLOCKS } from "@site/blocks";
import { normalizeDoc } from "../core/normalize";
import { normalizePath, pageSettings } from "../core/page";
import type { PageSettings } from "../core/state";
import type { PageDoc } from "../core/types";
import type { BuiltinPage } from "./builtin";
import { withoutParts } from "./footer";
import { pathProblem } from "./paths";
import type { PageRecord } from "./types";

export interface SitePage {
  path: string;
  /** Koddaki yerleşik sayfa; düzenleyiciyle kurulmuş sayfada `null` */
  builtin: BuiltinPage | null;
  /** Sayfa bir kayıttan çiziliyorsa kaydın kimliği */
  recordId: string | null;
  settings: PageSettings;
  doc: PageDoc;
}

/**
 * Adres → kayıt. Adresi kurala uymayan ya da kodda başka bir rotaya ait olan kayıt (API'den elle yazılmış) sayfa
 * değildir. Aynı adresi taşıyan iki kayıttan ilk oluşturulan geçerlidir.
 */
export const recordsByPath = cache(async (): Promise<ReadonlyMap<string, ContentRecord<PageRecord>>> => {
  const map = new Map<string, ContentRecord<PageRecord>>();
  for (const record of await getPageRecords()) {
    const path = normalizePath(record.path);
    if (path === null || map.has(path)) continue;
    if (!BUILTIN.has(path) && pathProblem(path) !== null) continue;
    map.set(path, record);
  }
  return map;
});

/**
 * Kaydı sayfaya çevirir: belge kataloğa göre temizlenir, eksik ayarlar yerleşik sayfanınkilerden tamamlanır. Kaydı
 * olmayan yerleşik sayfanın koddaki belgesi de temizlenir: orada yalnız `props` ile yazılmış bölümlerin yuvaları
 * türlerinin geçişinden kurulur (`BlockMeta.upgrade`).
 */
export const toSitePage = (path: string, record: ContentRecord<PageRecord> | null, builtin: BuiltinPage | null, fallback: Partial<PageSettings>): SitePage => ({
  path,
  builtin,
  recordId: record?.id ?? null,
  settings: pageSettings({ ...record, path }, { ...fallback, path }),
  doc: record ? withoutParts(normalizeDoc(record.doc, BLOCKS).doc) : builtin ? normalizeDoc(builtin.doc, BLOCKS).doc : { v: 1, blocks: [] },
});

/** `path` adresindeki sayfa (`normalizePath`'ten geçmiş adres); yoksa `null` */
export const getPage = cache(async (path: string): Promise<SitePage | null> => {
  const builtin = BUILTIN.get(path) ?? null;
  const record = (await recordsByPath()).get(path) ?? null;
  if (!record && !builtin) return null;
  return toSitePage(path, record, builtin, builtin ? builtin.defaults(await getContent()) : {});
});

/** Düzenleyiciyle kurulmuş, arama motorlarına açık sayfaların adresleri: site haritası için */
export const listCustomPaths = cache(async (): Promise<string[]> => {
  const paths: string[] = [];
  for (const [path, record] of await recordsByPath()) {
    if (!BUILTIN.has(path) && record.noindex !== true) paths.push(path);
  }
  return paths;
});
