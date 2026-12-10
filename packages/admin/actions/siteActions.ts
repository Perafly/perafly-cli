"use server";

/*
 * Sitenin ortak parçalarının sunucudaki işleri: üst bilginin ayarları ve alt bilginin belgesi (düzenleyicinin
 * "Kaydet"i), menü (Sayfalar ekranı) ve kaydedilen bölümler ("Bölüm ekle" penceresinin "Kaydedilenler"i).
 *
 * Hepsi `settings` kaydının bir alanına yazılır (content/schema.json): o koleksiyonda taslak yoktur, kaydedilen hemen
 * yayındadır. ./pageActions.ts gibi oturumdaki kullanıcı olarak çalışır, hata fırlatmaz; tarayıcıdan gelen her şey
 * yeniden doğrulanır (../core/header.ts, nav.ts, saved.ts; belge kataloğa göre yeniden kurulur).
 */
import { refresh, updateTag } from "next/cache";
import { collectionTag } from "@perafly/site/next";
import type { PeraflyClient } from "@perafly/site";
import { BLOCKS } from "@site/blocks";
import { isDefaultHeader, normalizeHeader, sameHeader } from "../core/header";
import { newId } from "../core/ids";
import { normalizeNav, type SiteNav } from "../core/nav";
import { docBytes } from "../core/normalize";
import { SAVED_LIMITS, normalizeSaved, savedBlock, savedBytes, savedLabel, savedRecord, type SavedSection } from "../core/saved";
import { LIMITS } from "../core/types";
import { SETTINGS } from "../pages/admin";
import { builderEnabled } from "../pages/enabled";
import { defaultFooter, footerOf, isDefaultFooter } from "../pages/footer";
import { failure } from "../panel/lib/errors";
import { getSession } from "../panel/lib/session";

const OFF = "Sayfa düzenleyicisi bu sitede kapalı.";
const SIGNED_OUT = "Oturumunuz sona erdi. Yaptıklarınız bu sekmede duruyor: yeni bir sekmede oturum açın, sonra burada yeniden deneyin.";

/** Alan projenin şemasında yoksa API onu yok sayabilir: kaydedildi sanılmasın */
const noField = (what: string, field: string): string =>
  `${what} bu projede henüz saklanamıyor: ayarlar koleksiyonunda \`${field}\` alanı yok. Proje klasöründe \`perafly data apply content/schema.json\` çalıştırılmalı.`;

interface ChromeRecord {
  nav?: unknown;
  header?: unknown;
  footer?: unknown;
  sections?: unknown;
}

const settings = (perafly: PeraflyClient) => perafly.single<ChromeRecord>(SETTINGS);

type Started = { perafly: PeraflyClient } | { ok: false; error: string };

const start = async (): Promise<Started> => {
  if (!builderEnabled()) return { ok: false, error: OFF };
  const current = await getSession();
  if (!current) return { ok: false, error: SIGNED_OUT };
  return { perafly: current.perafly };
};

export type ChromeAnswer = { ok: true } | { ok: false; error: string };

export interface ChromeInput {
  /** Üst bilginin ayarları; verilmezse dokunulmaz */
  header?: unknown;
  /** Alt bilginin belgesi; verilmezse dokunulmaz */
  footer?: unknown;
}

/**
 * Düzenleyicinin "Kaydet"inde üst bilgi ve alt bilgi. Varsayılana dönmüş olan kayıttan kaldırılır: site koddaki hâlini
 * çizer.
 */
export async function saveChrome(input: ChromeInput): Promise<ChromeAnswer> {
  const started = await start();
  if ("ok" in started) return started;
  const { perafly } = started;
  const patch: { header?: unknown; footer?: unknown } = {};
  const header = input?.header === undefined ? null : normalizeHeader(input.header);
  if (header) patch.header = isDefaultHeader(header) ? null : header;
  if (input?.footer !== undefined) {
    const doc = footerOf(input.footer) ?? defaultFooter();
    if (docBytes(doc) > LIMITS.bytes) return { ok: false, error: `Alt bilgi çok büyük: belge en çok ${LIMITS.bytes / 1024} KB olabilir.` };
    patch.footer = isDefaultFooter(doc) ? null : doc;
  }
  if (!Object.keys(patch).length) return { ok: true };
  try {
    const record = await settings(perafly).save(patch);
    if (header && patch.header !== null && !sameHeader(normalizeHeader(record.header), header)) return { ok: false, error: noField("Üst bilgi", "header") };
    if (patch.footer !== undefined && patch.footer !== null && (record.footer === undefined || record.footer === null)) return { ok: false, error: noField("Alt bilgi", "footer") };
    updateTag(collectionTag(SETTINGS));
    return { ok: true };
  } catch (error) {
    const { message, field } = failure(error);
    return { ok: false, error: field === "header" || field === "footer" ? `${message} ${noField(field === "header" ? "Üst bilgi" : "Alt bilgi", field)}` : message };
  }
}

export type NavAnswer = { ok: true; nav: SiteNav } | { ok: false; error: string };

/** Sayfalar ekranındaki menü: her değişiklik hemen kaydedilir ve sitede görünür */
export async function saveNav(input: unknown): Promise<NavAnswer> {
  const started = await start();
  if ("ok" in started) return started;
  const { perafly } = started;
  const nav = normalizeNav(input);
  if (!nav) return { ok: false, error: "Menü okunamadı. Sayfayı yenileyip yeniden deneyin." };
  try {
    const record = await settings(perafly).save({ nav });
    if (!normalizeNav(record.nav)) return { ok: false, error: noField("Menü", "nav") };
    updateTag(collectionTag(SETTINGS));
    refresh();
    return { ok: true, nav };
  } catch (error) {
    const { message, field } = failure(error);
    return { ok: false, error: field === "nav" ? `${message} ${noField("Menü", "nav")}` : message };
  }
}

export type SectionsAnswer = { ok: true; items: SavedSection[] } | { ok: false; error: string };

const writeSections = async (perafly: PeraflyClient, items: SavedSection[]): Promise<SectionsAnswer> => {
  if (savedBytes(items) > SAVED_LIMITS.bytes) return { ok: false, error: "Kaydedilen bölümler çok büyüdü. Önce eskilerden birini silin." };
  const record = await settings(perafly).save({ sections: savedRecord(items) });
  if (normalizeSaved(record.sections, BLOCKS).length !== items.length) return { ok: false, error: noField("Kaydedilen bölümler", "sections") };
  return { ok: true, items };
};

/** Kaydedilen bölümler, en yeni başta */
const readSections = async (perafly: PeraflyClient): Promise<SavedSection[]> => normalizeSaved((await settings(perafly).get())?.sections, BLOCKS);

/** "Bölümü kaydet": bölüm bir adla "Kaydedilenler"in başına yazılır */
export async function saveSection(input: { label: unknown; block: unknown }): Promise<SectionsAnswer> {
  const started = await start();
  if ("ok" in started) return started;
  const { perafly } = started;
  const block = savedBlock(input?.block, BLOCKS);
  if (!block) return { ok: false, error: "Bu bölüm kaydedilemez." };
  try {
    const items = await readSections(perafly);
    if (items.length >= SAVED_LIMITS.items) return { ok: false, error: `En çok ${SAVED_LIMITS.items} bölüm kaydedilebilir. Önce eskilerden birini silin.` };
    const entry: SavedSection = { id: newId(), label: savedLabel(input?.label, "Kaydedilen bölüm"), at: new Date().toISOString(), block };
    return await writeSections(perafly, [entry, ...items]);
  } catch (error) {
    return { ok: false, error: failure(error).message };
  }
}

/** "Kaydedilenler"den bir bölümü siler */
export async function deleteSection(id: string): Promise<SectionsAnswer> {
  const started = await start();
  if ("ok" in started) return started;
  const { perafly } = started;
  try {
    const items = await readSections(perafly);
    const next = items.filter((item) => item.id !== id);
    if (next.length === items.length) return { ok: true, items };
    return await writeSections(perafly, next);
  } catch (error) {
    return { ok: false, error: failure(error).message };
  }
}
