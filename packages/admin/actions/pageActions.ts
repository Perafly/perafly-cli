"use server";

/*
 * Sayfa düzenleyicisinin sunucudaki işleri: sayfayı kaydetmek, yayınlamak, yayından kaldırmak, silmek, çoğaltmak, yeni
 * sayfa açmak ve site stillerini kaydetmek.
 *
 * Panelin diğer eylemleri gibi (./actions.ts) hepsi oturumdaki kullanıcı olarak çalışır: belirteç `HttpOnly` çerezden
 * gelir, projenin gizli anahtarı hiç kullanılmaz, rolün neye izin verdiğine API karar verir.
 *
 * Tarayıcıdan gelen hiçbir şeye güvenilmez. Belge blok kataloğuna göre yeniden kurulur (bilinmeyen tür, alan ve
 * güvensiz adres atılır; ../core/normalize.ts), tema yeniden doğrulanır (../core/theme.ts), adres kurala göre
 * denetlenir (../core/page.ts, ../pages/paths.ts) ve gönderilen kayıt kimliği, oturumun okuyabildiği sayfa
 * kayıtları arasında aranır.
 *
 * Eylemler düzenleyicinin bileşenlerinden doğrudan çağrılır (form değil): cevapları düz nesnedir, hata fırlatmazlar.
 * Oturum bittiyse de öyledir: oturum açma sayfasına yönlendirmezler (düzenleyicide kaydedilmemiş iş o yönlendirmeyle
 * sessizce kaybolurdu), `ok: false` ile söylerler; kişi başka bir sekmede oturum açıp aynı sekmede yeniden dener.
 */
import { refresh, updateTag } from "next/cache";
import { collectionTag } from "@perafly/site/next";
import type { ContentRecord, PeraflyClient } from "@perafly/site";
import { BLOCKS } from "@site/blocks";
import { newId } from "../core/ids";
import { serialize } from "../core/markup";
import { createBlock, docBytes, normalizeDoc } from "../core/normalize";
import { PAGE_LIMITS, normalizePath, pageSettings } from "../core/page";
import type { PageSettings } from "../core/state";
import { isDefaultTheme, normalizeTheme, sameTheme } from "../core/theme";
import { clone } from "../core/tree";
import { LIMITS, type Block, type PageDoc, type PageTemplate } from "../core/types";
import { PAGES, SETTINGS, loadPages, pageRights, readPageRecords, recordAt, type PageRecords } from "../pages/admin";
import { BUILTIN } from "@site/server";
import { builderEnabled } from "../pages/enabled";
import { withoutParts } from "../pages/footer";
import { followPath } from "../pages/navSync";
import { pathProblem } from "../pages/paths";
import type { PageStatus } from "../pages/types";
import { PAGE_TEMPLATES } from "@site/templates";
import { buildPage } from "../templates";
import { failure } from "../panel/lib/errors";
import { getSession } from "../panel/lib/session";
import type { PageRecord } from "../pages/types";
import { slugify } from "@site/data";
import { texts } from "../i18n";

const T = texts({
  tr: {
    noCollection: "Sayfalar bu projede henüz açık değil ya da rolünüz göremiyor. Proje klasöründe `perafly data apply content/schema.json` çalıştırılmalı.",
    noThemeField: "Site stilleri bu projede henüz saklanamıyor: ayarlar koleksiyonunda `theme` alanı yok. Proje klasöründe `perafly data apply content/schema.json` çalıştırılmalı.",
    off: "Sayfa düzenleyicisi bu sitede kapalı.",
    signedOut: "Oturumunuz sona erdi. Yaptıklarınız bu sekmede duruyor: yeni bir sekmede oturum açın, sonra burada yeniden deneyin.",
    tooBig: (limit: number) => `Sayfa çok büyük: belge en çok ${limit} KB olabilir. Birkaç bloğu ya da uzun metinleri azaltın.`,
    badPath: "Adres geçersiz.",
    noTitle: "Sayfa başlığı boş olamaz.",
    pageGone: "Bu sayfa artık yok: başka bir yerden silinmiş olabilir.",
    pathTaken: "Bu adreste başka bir sayfa var.",
    notFound: "Sayfa bulunamadı.",
    giveTitle: "Sayfaya bir başlık verin.",
    templateGone: "Bu şablon artık yok. Başka bir şablon seçin.",
    pathExists: "Bu adreste zaten bir sayfa var.",
    /** Kopyanın adresi ve başlığı: `/hakkimizda-kopya`, kökün kopyası `/ana-sayfa-kopya` */
    rootSlug: "/ana-sayfa",
    copySlug: "kopya",
    copyTitle: (title: string) => `${title} (kopya)`,
    noCopyPath: "Kopya için boş bir adres bulunamadı. Önce eski kopyaları silin ya da adreslerini değiştirin.",
    recordGone: "Bu kayıt artık yok.",
    recordDeleted: "Kayıt silindi.",
    pageRecordGone: "Bu sayfanın kaydı artık yok.",
    live: "Sayfa yayında.",
    unpublishedBuiltin: "Yayından kaldırıldı: sitede sayfanın varsayılan hâli görünüyor. Taslağınız duruyor.",
    unpublished: "Yayından kaldırıldı. Taslak duruyor.",
    reset: "Sayfa varsayılan hâline döndü.",
    deleted: "Sayfa silindi.",
    unknownOp: "Bilinmeyen işlem.",
  },
  en: {
    noCollection: "Pages aren't enabled in this project yet, or your role can't see them. Run `perafly data apply content/schema.json` in the project folder.",
    noThemeField: "Site styles can't be saved in this project yet: the settings collection has no `theme` field. Run `perafly data apply content/schema.json` in the project folder.",
    off: "The page editor is turned off on this site.",
    signedOut: "Your session has ended. Your work is still in this tab: sign in in a new tab, then try again here.",
    tooBig: (limit: number) => `The page is too large: the document can be at most ${limit} KB. Remove some blocks or shorten long texts.`,
    badPath: "The URL isn't valid.",
    noTitle: "The page title can't be empty.",
    pageGone: "This page no longer exists: it may have been deleted elsewhere.",
    pathTaken: "Another page already uses this URL.",
    notFound: "Page not found.",
    giveTitle: "Give the page a title.",
    templateGone: "This template no longer exists. Choose another template.",
    pathExists: "A page already uses this URL.",
    rootSlug: "/home",
    copySlug: "copy",
    copyTitle: (title: string) => `${title} (copy)`,
    noCopyPath: "No free URL was found for the copy. Delete older copies or change their URLs first.",
    recordGone: "This record no longer exists.",
    recordDeleted: "Record deleted.",
    pageRecordGone: "This page's record no longer exists.",
    live: "The page is live.",
    unpublishedBuiltin: "Unpublished: the site now shows the page's default version. Your draft is kept.",
    unpublished: "Unpublished. The draft is kept.",
    reset: "The page is back to its default version.",
    deleted: "Page deleted.",
    unknownOp: "Unknown action.",
  },
});

const NO_COLLECTION = T.noCollection;
const NO_THEME_FIELD = T.noThemeField;
const OFF = T.off;
const SIGNED_OUT = T.signedOut;
const TOO_BIG = T.tooBig(LIMITS.bytes / 1024);

/** Hangi sayfa: yerleşik sayfa adresiyle, düzenleyiciyle kurulan sayfa kayıt kimliğiyle anılır (adresi değişebilir) */
export interface PageRef {
  /** Yerleşik sayfanın adresi. Düzenleyiciyle kurulan sayfada `null` */
  builtin: string | null;
  /** Düzenleyiciyle kurulan sayfanın kayıt kimliği. Yerleşik sayfada `null` */
  id: string | null;
}

export interface SavePageInput extends PageRef {
  /** Sayfa ayarları: başlık, adres, açıklama, paylaşım görseli */
  page: unknown;
  /** Belge (bloklar) */
  doc: unknown;
  /** Kaydı yayına da al. Taslağı olmayan koleksiyonda her kayıt zaten yayındadır */
  publish: boolean;
}

export type SavePageAnswer =
  | {
      ok: true;
      id: string;
      status: PageStatus;
      /** Sayfanın kaydedildiği adres */
      path: string;
      /** Belgeden atılan blok sayısı (türü kodda olmayanlar) */
      dropped: number;
    }
  | { ok: false; error: string; field?: string };

interface Target {
  /** Yerleşik sayfanın adresi; düzenleyiciyle kurulan sayfada `null` */
  origin: string | null;
  id: string | null;
}

const targetOf = (ref: PageRef | null | undefined): Target | null => {
  const origin = ref?.builtin == null ? null : normalizePath(ref.builtin);
  if (origin !== null && BUILTIN.has(origin)) return { origin, id: null };
  return typeof ref?.id === "string" && ref.id ? { origin: null, id: ref.id } : null;
};

interface Checked {
  path: string;
  settings: PageSettings;
}

/** Ayarları ve adresi denetler. Yerleşik sayfanın adresi kilitlidir: gönderilen ne olursa olsun kendi adresine yazılır */
const checkSettings = (target: Target, raw: unknown): Checked | { ok: false; error: string; field?: string } => {
  const settings = pageSettings(raw);
  const path = target.origin ?? normalizePath(settings.path);
  const problem = target.origin !== null ? null : pathProblem(path);
  if (path === null || problem !== null) return { ok: false, error: problem ?? T.badPath, field: "path" };
  if (!settings.title) return { ok: false, error: T.noTitle, field: "title" };
  return { path, settings };
};

type Found = { record: ContentRecord<PageRecord> | null } | { ok: false; error: string; field?: string };

/** Hedefin kaydı (yerleşik sayfanın kaydı olmayabilir) ve adresin başka bir sayfada olmadığı */
const findRecord = (read: PageRecords, target: Target, path: string): Found => {
  const record = target.origin !== null ? recordAt(read.records, path) : (read.records.find((entry) => entry.id === target.id) ?? null);
  if (target.origin === null && !record) return { ok: false, error: T.pageGone };
  const taken = recordAt(read.records, path);
  if (taken && taken.id !== record?.id) return { ok: false, error: T.pathTaken, field: "path" };
  return { record };
};

/**
 * Gizleme ayarı: açıksa yazılır, kapanmışsa kayıttan kaldırılır; hiç açılmamışsa hiç yazılmaz (alanı şemasında
 * olmayan projede kayıt değişmez)
 */
const hideField = <K extends "hideHeader" | "hideFooter">(name: K, on: boolean, record: ContentRecord<PageRecord> | null): Partial<Record<K, true | null>> =>
  on ? ({ [name]: true } as Record<K, true>) : record?.[name] === true ? ({ [name]: null } as Record<K, null>) : {};

/** Ayar alanları: `null` alanı kayıttan kaldırır (boşaltılan açıklama ve görsel eski değeriyle kalmaz) */
const settingFields = (path: string, settings: PageSettings, record: ContentRecord<PageRecord> | null) => ({
  title: settings.title,
  path,
  noindex: settings.noindex,
  description: settings.description || null,
  image: settings.image.src ? settings.image : null,
  ...hideField("hideHeader", settings.hideHeader, record),
  ...hideField("hideFooter", settings.hideFooter, record),
});

/** Yeni kayıtta boş alan hiç yazılmaz */
const createFields = (path: string, settings: PageSettings, doc: PageDoc) => ({
  title: settings.title,
  path,
  noindex: settings.noindex,
  doc,
  ...(settings.description ? { description: settings.description } : {}),
  ...(settings.image.src ? { image: settings.image } : {}),
  ...(settings.hideHeader ? { hideHeader: true } : {}),
  ...(settings.hideFooter ? { hideFooter: true } : {}),
});

/** Kaydın eski adresi: düzenleyiciyle kurulan sayfanın adresi değiştiyse menüdeki satırı da taşınır */
const oldPath = (record: ContentRecord<PageRecord> | null): string | null => (record ? normalizePath(record.path) : null);

const pages = (perafly: PeraflyClient) => perafly.collection<PageRecord>(PAGES);

/**
 * Düzenleyicinin "Kaydet" ve "Yayınla" düğmeleri. Yerleşik sayfanın ilk kaydı onun kaydını oluşturur: site o andan
 * sonra (yayınlanınca) koddaki hâli yerine bu kaydı çizer.
 */
export async function savePage(input: SavePageInput): Promise<SavePageAnswer> {
  if (!builderEnabled()) return { ok: false, error: OFF };
  const current = await getSession();
  if (!current) return { ok: false, error: SIGNED_OUT };
  const { perafly } = current;
  const target = targetOf(input);
  if (!target) return { ok: false, error: T.notFound };
  const checked = checkSettings(target, input.page);
  if ("ok" in checked) return checked;
  const { path, settings } = checked;
  const normalized = normalizeDoc(input.doc, BLOCKS);
  // Alt bilginin bölümü sayfaya konamaz (../pages/footer.ts)
  const doc = withoutParts(normalized.doc);
  const dropped = normalized.dropped + normalized.doc.blocks.length - doc.blocks.length;
  if (docBytes(doc) > LIMITS.bytes) return { ok: false, error: TOO_BIG };
  try {
    const read = await readPageRecords(perafly);
    if (!read) return { ok: false, error: NO_COLLECTION };
    const found = findRecord(read, target, path);
    if ("ok" in found) return found;
    const options = read.drafts ? { publish: input.publish === true } : undefined;
    const before = oldPath(found.record);
    const record = found.record ? await pages(perafly).update(found.record.id, { ...settingFields(path, settings, found.record), doc }, options) : await pages(perafly).create(createFields(path, settings, doc), options);
    const status: PageStatus = record._status ?? "published";
    // Ziyaretçinin gördüğü değiştiyse sitenin önbellekteki kopyası hemen düşer
    if (status === "published") updateTag(collectionTag(PAGES));
    if (before !== null && before !== path) await followPath(perafly, before, path);
    return { ok: true, id: record.id, status, path, dropped };
  } catch (error) {
    const { message, field } = failure(error);
    return { ok: false, error: message, field };
  }
}

export interface PageSettingsInput extends PageRef {
  /** Sayfa ayarları: başlık, adres, açıklama, paylaşım görseli, arama motorlarına kapalı */
  page: unknown;
}

/**
 * Sayfalar ekranındaki "Sayfa ayarları" penceresi: yalnız ayarları yazar, belgeye dokunmaz.
 *
 * Yayındaki sayfanın (bekleyen değişikliği yoksa) ayarları hemen yayına çıkar; taslağı ya da bekleyen değişikliği olan
 * sayfada taslağa yazılır ve sayfa yayınlanınca çıkar. Kaydı olmayan yerleşik sayfa, koddaki belgesiyle kayda geçer.
 */
export async function savePageSettings(input: PageSettingsInput): Promise<SavePageAnswer> {
  if (!builderEnabled()) return { ok: false, error: OFF };
  const current = await getSession();
  if (!current) return { ok: false, error: SIGNED_OUT };
  const { perafly, session } = current;
  const target = targetOf(input);
  if (!target) return { ok: false, error: T.notFound };
  const checked = checkSettings(target, input.page);
  if ("ok" in checked) return checked;
  const { path, settings } = checked;
  try {
    const read = await readPageRecords(perafly);
    if (!read) return { ok: false, error: NO_COLLECTION };
    const found = findRecord(read, target, path);
    if ("ok" in found) return found;
    const live = !found.record || (found.record._status ?? "published") === "published";
    const options = read.drafts ? { publish: live && pageRights(session.grants).publish } : undefined;
    const before = oldPath(found.record);
    const record = found.record
      ? await pages(perafly).update(found.record.id, settingFields(path, settings, found.record), options)
      : await pages(perafly).create(createFields(path, settings, BUILTIN.get(path)?.doc ?? { v: 1, blocks: [] }), options);
    const status: PageStatus = record._status ?? "published";
    if (status === "published") updateTag(collectionTag(PAGES));
    if (before !== null && before !== path) await followPath(perafly, before, path);
    refresh();
    return { ok: true, id: record.id, status, path, dropped: 0 };
  } catch (error) {
    const { message, field } = failure(error);
    return { ok: false, error: message, field };
  }
}

export type ThemeAnswer = { ok: true } | { ok: false; error: string };

/**
 * Site Stilleri'nin "Kaydet"i. Tema ayarlar kaydının `theme` alanına yazılır; o koleksiyonda taslak yoktur, kaydedilen
 * tema hemen yayındadır. Varsayılana dönmüş tema kayıttan kaldırılır.
 */
export async function saveTheme(input: unknown): Promise<ThemeAnswer> {
  if (!builderEnabled()) return { ok: false, error: OFF };
  const current = await getSession();
  if (!current) return { ok: false, error: SIGNED_OUT };
  const { perafly } = current;
  const theme = normalizeTheme(input);
  const value = isDefaultTheme(theme) ? null : theme;
  try {
    const record = await perafly.single<{ theme?: unknown }>(SETTINGS).save({ theme: value });
    // Alan projenin şemasında yoksa API onu yok sayabilir: kaydedildi sanılmasın
    if (value !== null && !sameTheme(normalizeTheme(record.theme), theme)) return { ok: false, error: NO_THEME_FIELD };
    updateTag(collectionTag(SETTINGS));
    return { ok: true };
  } catch (error) {
    const { message, field } = failure(error);
    return { ok: false, error: field === "theme" ? `${message} ${NO_THEME_FIELD}` : message };
  }
}

export interface CreatePageInput {
  title: string;
  /** Boş bırakılırsa başlıktan türetilir */
  path?: string;
  /** Sayfa şablonunun adı (builder/templates); verilmezse sayfa bir başlık ve boş bir bölümle açılır */
  template?: string | null;
}

export type CreatePageAnswer = { ok: true; id: string; path: string } | { ok: false; error: string; field?: string };

const clean = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const onlyBlocks = (blocks: readonly (Block | null)[]): Block[] => blocks.filter((block): block is Block => block !== null);

/** Yeni sayfa boş açılmaz: sayfa başlığı ve içine blok konabilecek bir bölümle başlar */
const starterDoc = (title: string): PageDoc => ({
  v: 1,
  blocks: onlyBlocks([createBlock(BLOCKS, "page-hero", newId, { crumb: title, title }), createBlock(BLOCKS, BLOCKS.has("free") ? "free" : "section", newId)]),
});

/**
 * Sayfa başlığı bölümüne yeni sayfanın adı: kırıntıdaki ad ve yuvasındaki ilk başlık bloğunun metni. Ad düz metindir:
 * başlığın biçimli metnine kaçışlı yazılır (`*` biçim işareti olmasın).
 */
const retitle = (block: Block, title: string): Block => {
  const content = block.slots?.content ?? [];
  const at = content.findIndex((child) => child.type === "heading");
  const text = serialize([{ kind: "text", text: title }]);
  return {
    ...block,
    props: { ...block.props, crumb: title },
    ...(at < 0 ? {} : { slots: { ...block.slots, content: content.map((child, index) => (index === at ? { ...child, props: { ...child.props, text } } : child)) } }),
  };
};

/** Şablondan sayfa: ilk bölüm bir sayfa başlığıysa adı yeni sayfanın başlığı olur */
const templateDoc = (template: PageTemplate, title: string): PageDoc => {
  const blocks = buildPage(template, newId);
  const [first, ...rest] = blocks;
  if (first?.type === "page-hero") return { v: 1, blocks: [retitle(first, title), ...rest] };
  return { v: 1, blocks };
};

/**
 * "Sayfa ekle" penceresi. Sayfa taslak olarak oluşur (taslağı olmayan koleksiyonda hemen yayındadır); adres boş
 * bırakılırsa başlıktan türetilir.
 */
export async function createPage(input: CreatePageInput): Promise<CreatePageAnswer> {
  if (!builderEnabled()) return { ok: false, error: OFF };
  const current = await getSession();
  if (!current) return { ok: false, error: SIGNED_OUT };
  const { perafly } = current;
  const title = clean(input?.title).slice(0, PAGE_LIMITS.title);
  if (!title) return { ok: false, error: T.giveTitle, field: "title" };
  const path = normalizePath(clean(input?.path) || `/${slugify(title)}`);
  const problem = pathProblem(path);
  if (path === null || problem !== null) return { ok: false, error: problem ?? T.badPath, field: "path" };
  const name = clean(input?.template);
  const template = name ? PAGE_TEMPLATES.find((entry) => entry.id === name) : undefined;
  if (name && !template) return { ok: false, error: T.templateGone };
  const doc = template ? templateDoc(template, title) : starterDoc(title);
  if (docBytes(doc) > LIMITS.bytes) return { ok: false, error: TOO_BIG };
  try {
    const read = await readPageRecords(perafly);
    if (!read) return { ok: false, error: NO_COLLECTION };
    if (recordAt(read.records, path)) return { ok: false, error: T.pathExists, field: "path" };
    const record = await pages(perafly).create({ title, path, doc }, read.drafts ? { publish: false } : undefined);
    if (!read.drafts) updateTag(collectionTag(PAGES));
    refresh();
    return { ok: true, id: record.id, path };
  } catch (error) {
    const { message, field } = failure(error);
    return { ok: false, error: message, field };
  }
}

/** Kopyanın adresi: `/hakkimizda-kopya`, doluysa `/hakkimizda-kopya-2`… */
const copyPath = (source: string, taken: ReadonlySet<string>): string | null => {
  const base = source === "/" ? T.rootSlug : source;
  for (let n = 1; n <= 20; n++) {
    const candidate = normalizePath(`${base}-${T.copySlug}${n === 1 ? "" : `-${n}`}`);
    if (candidate !== null && pathProblem(candidate) === null && !taken.has(candidate)) return candidate;
  }
  return null;
};

/**
 * Sayfa ayarlarındaki "Sayfayı çoğalt". Kopya, kaynağın o anki taslak hâlinden (kaydı olmayan yerleşik sayfada koddaki
 * hâlinden) taslak olarak oluşur; blokları yeni kimlik alır.
 */
export async function duplicatePage(ref: PageRef): Promise<CreatePageAnswer> {
  if (!builderEnabled()) return { ok: false, error: OFF };
  const current = await getSession();
  if (!current) return { ok: false, error: SIGNED_OUT };
  const { perafly } = current;
  const target = targetOf(ref);
  if (!target) return { ok: false, error: T.notFound };
  try {
    const all = await loadPages();
    if (!all.available) return { ok: false, error: NO_COLLECTION };
    const source = target.origin !== null ? all.pages.find((entry) => entry.builtin && entry.path === target.origin) : all.pages.find((entry) => !entry.builtin && entry.recordId === target.id);
    if (!source) return { ok: false, error: T.pageGone };
    const path = copyPath(source.path, new Set([...all.pages.map((entry) => entry.path), ...all.strays.map((entry) => normalizePath(entry.path) ?? "")]));
    if (!path) return { ok: false, error: T.noCopyPath };
    const title = T.copyTitle(source.settings.title || source.name).slice(0, PAGE_LIMITS.title);
    const doc: PageDoc = { v: 1, blocks: source.doc.blocks.map((block) => clone(block, newId)) };
    // Kopya arama motorlarına kapalı açılır: aynı içerik iki adreste dizine girmesin
    const record = await pages(perafly).create(createFields(path, { ...source.settings, title, path, noindex: true }, doc), all.drafts ? { publish: false } : undefined);
    if (!all.drafts) updateTag(collectionTag(PAGES));
    refresh();
    return { ok: true, id: record.id, path };
  } catch (error) {
    const { message, field } = failure(error);
    return { ok: false, error: message, field };
  }
}

/**
 * Sayfalar ekranındaki işlemler:
 *
 *   publish    sayfanın taslağını yayına alır (hedef: adres)
 *   unpublish  sayfayı siteden kaldırır, taslağını saklar. Yerleşik sayfada site koddaki hâline döner (hedef: adres)
 *   delete     kaydı siler. Yerleşik sayfada bu "varsayılana dön"dür: sayfa koddaki hâliyle kalır (hedef: adres)
 *   discard    sitede sayfası olmayan bir kaydı (adresi geçersiz ya da çakışan) siler (hedef: kayıt kimliği)
 */
export type PageOp = "publish" | "unpublish" | "delete" | "discard";

export type ManageAnswer = { ok: true; notice: string } | { ok: false; error: string };

export async function managePage(op: PageOp, target: string): Promise<ManageAnswer> {
  if (!builderEnabled()) return { ok: false, error: OFF };
  const current = await getSession();
  if (!current) return { ok: false, error: SIGNED_OUT };
  const { perafly } = current;
  let notice: string;
  try {
    const read = await readPageRecords(perafly);
    if (!read) return { ok: false, error: NO_COLLECTION };
    const records = pages(perafly);
    if (op === "discard") {
      // Yalnız gerçekten sayfası olmayan kayıt bu yolla silinir
      const stray = read.records.find((record) => record.id === target);
      const path = stray ? normalizePath(stray.path) : null;
      if (!stray || (path !== null && recordAt(read.records, path)?.id === stray.id && (BUILTIN.has(path) || pathProblem(path) === null))) return { ok: false, error: T.recordGone };
      await records.delete(stray.id);
      notice = T.recordDeleted;
    } else {
      const path = normalizePath(target);
      const record = path === null ? null : recordAt(read.records, path);
      if (path === null || !record) return { ok: false, error: T.pageRecordGone };
      const builtin = BUILTIN.has(path);
      if (op === "publish") {
        await records.publish(record.id);
        notice = T.live;
      } else if (op === "unpublish") {
        await records.unpublish(record.id);
        notice = builtin ? T.unpublishedBuiltin : T.unpublished;
      } else if (op === "delete") {
        await records.delete(record.id);
        notice = builtin ? T.reset : T.deleted;
        // Silinen sayfanın menüdeki satırı da kalkar
        if (!builtin) await followPath(perafly, path, null);
      } else {
        return { ok: false, error: T.unknownOp };
      }
    }
    updateTag(collectionTag(PAGES));
  } catch (error) {
    return { ok: false, error: failure(error).message };
  }
  refresh();
  return { ok: true, notice };
}
