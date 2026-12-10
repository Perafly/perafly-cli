/*
 * Sitenin ortak parçalarının sunucudaki yüzü: menü, üst bilgi ayarları, alt bilginin belgesi ve üst ya da alt bilgisi
 * gizlenen sayfalar.
 *
 * Menü, üst bilgi ve alt bilgi `settings` kaydındadır (o koleksiyonda taslak yoktur: kaydedilen hemen yayındadır);
 * sayfaların gizleme ayarları yayınlanmış sayfa kayıtlarındadır. Hiç kaydedilmemiş olan `null`dır ve site koddaki
 * hâlini çizer: sayfa düzenleyicisi hiç kullanılmamış sitenin HTML'i değişmez.
 */
import "server-only";
import { cache } from "react";
import { BUILTIN, footerSource, getRawChrome } from "@site/server";
import type { ClientSiteData, SiteSource } from "@site/data";
import { isDefaultHeader, normalizeHeader, type HeaderSettings } from "../core/header";
import { normalizeNav, resolveNav, type NavView } from "../core/nav";
import type { PageDoc } from "../core/types";
import { footerOf, isDefaultFooter } from "./footer";
import { recordsByPath } from "./store";

export interface SiteChromeData {
  /** Kaydedilmiş menü, çözülmüş hâliyle; yoksa `null` (koddaki menü) */
  nav: NavView[] | null;
  /** Kaydedilmiş üst bilgi ayarları; yoksa ya da varsayılansa `null` */
  header: HeaderSettings | null;
  /** Kaydedilmiş alt bilgi; yoksa ya da varsayılansa `null` (koddaki alt bilgi) */
  footer: PageDoc | null;
  /** Üst ya da alt bilgisi gizlenen sayfaların adresleri */
  bare: { header: string[]; footer: string[] };
}

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export const getSiteChrome = cache(async (): Promise<SiteChromeData> => {
  const [raw, records] = await Promise.all([getRawChrome(), recordsByPath()]);
  const bare: SiteChromeData["bare"] = { header: [], footer: [] };
  for (const [path, record] of records) {
    if (record.hideHeader === true) bare.header.push(path);
    if (record.hideFooter === true) bare.footer.push(path);
  }
  // Menüdeki sayfanın adı: yerleşik sayfanın adı ya da kaydın başlığı. Sitede olmayan sayfa menüde çizilmez
  const name = (path: string): string | null => {
    const builtin = BUILTIN.get(path);
    if (builtin) return builtin.name;
    const record = records.get(path);
    return record ? text(record.title) || path : null;
  };
  const nav = normalizeNav(raw.nav);
  const header = raw.header === undefined || raw.header === null ? null : normalizeHeader(raw.header);
  const footer = footerOf(raw.footer);
  return {
    nav: nav ? resolveNav(nav, name) : null,
    header: header && !isDefaultHeader(header) ? header : null,
    footer: footer && !isDefaultFooter(footer) ? footer : null,
    bare,
  };
});

/**
 * İstemci bileşenlerine giden içerik, menü ve üst bilgi ayarlarıyla: kaydedilmemiş olan hiç yazılmaz. Sosyal medya
 * adresleri yalnız üst bilgi onları gösteriyorsa eklenir (sayfanın yükü gereksiz büyümesin).
 */
export const withChrome = (data: ClientSiteData, chrome: SiteChromeData, social: readonly string[]): ClientSiteData => ({
  ...data,
  ...(chrome.nav ? { nav: chrome.nav } : {}),
  ...(chrome.header ? { header: chrome.header } : {}),
  ...(chrome.header?.social && social.length ? { social: [...social] } : {}),
});

/** Alt bilgiyi çizen bloklar için içerik: blog açık mı ve menü */
export const withFooterSource = (source: SiteSource, chrome: SiteChromeData): SiteSource => ({
  ...footerSource(source),
  ...(chrome.nav ? { nav: chrome.nav } : {}),
});
