/*
 * Yönetim panelinin sayfalara bakışı: yerleşik sayfalar ile oturumdaki kullanıcının okuyabildiği sayfa kayıtları,
 * taslak hâlleriyle.
 *
 * Ziyaretçinin gördüğü ./store.ts'tedir (yayınlanmış kayıtlar, Next.js'in önbelleğinden). Burası her seferinde
 * API'ye, oturumun belirteciyle sorar: panel hiçbir zaman önbellekten okumaz ve projenin anahtarını kullanmaz
 * (lib/admin/session.ts). Hangi kaydın hangi adresin sayfası olduğu iki yerde de aynı kuralla belirlenir.
 */
import "server-only";
import { cache } from "react";
import { can, isPeraflyError, type ContentRecord, type Grants, type PeraflyClient } from "@perafly/site";
import { requireSession } from "../panel/lib/session";
import { BUILTIN, codeNav, extraLinks, getContent } from "@site/server";
import { BLOCKS } from "@site/blocks";
import { DEFAULT_HEADER, normalizeHeader } from "../core/header";
import { navFrom, normalizeNav } from "../core/nav";
import { normalizeDoc } from "../core/normalize";
import { normalizePath, pageSettings } from "../core/page";
import { normalizeSaved } from "../core/saved";
import { isDefaultTheme, normalizeTheme } from "../core/theme";
import type { PageSettings } from "../core/state";
import { EMPTY_DOC } from "../core/types";
import { UI_LANG, texts } from "../i18n";
import type { BuiltinPage } from "./builtin";
import { footerOf, withoutParts } from "./footer";
import { pathProblem } from "./paths";
import type { AdminPage, AdminPages, PageLink, PageRecord, PageRights, PageSummary, StrayRecord } from "./types";

/** Sitede sayfası olmayan kaydın nedeni, panelde gösterildiği gibi */
const T = texts({
  tr: { badPath: "Adresi geçersiz.", older: "Aynı adreste daha eski bir sayfa var." },
  en: { badPath: "Its URL isn't valid.", older: "An older page already uses the same URL." },
});

/** Sayfaların durduğu koleksiyon (content/schema.json) */
export const PAGES = "pages";

/** Site stillerinin durduğu koleksiyon: tema onun `theme` alanındadır */
export const SETTINGS = "settings";

/**
 * `settings` kaydında sayfa düzenleyicisinin sakladığı alanlar: site stilleri, menü, üst ve alt bilgi, kaydedilen
 * bölümler. Düzenleyici onları kendi ekranlarında yazar; panelin kayıt formu göstermez (ham veridir, elle düzenlenince
 * düzenleyici onu okuyamayabilir).
 */
export const SETTINGS_BUILDER_FIELDS: readonly string[] = ["theme", "nav", "header", "footer", "sections"];

export const pageRights = (grants: Grants | null | undefined): PageRights => ({
  create: can(grants, PAGES, "create"),
  update: can(grants, PAGES, "update"),
  delete: can(grants, PAGES, "delete"),
  publish: can(grants, PAGES, "publish"),
});

export interface PageRecords {
  /** Koleksiyonda taslak açık mı */
  drafts: boolean;
  /** Eklenme sırasıyla, taslak hâlleriyle */
  records: ContentRecord<PageRecord>[];
}

/**
 * Oturumdaki kullanıcının gördüğü sayfa kayıtları. Koleksiyon projede yoksa (`perafly data apply` öncesi) ya da rol
 * onu okuyamıyorsa `null`: API ikisine de aynı cevabı verir.
 */
export const readPageRecords = async (perafly: PeraflyClient): Promise<PageRecords | null> => {
  try {
    const collection = await perafly.collections.get(PAGES);
    const records = await perafly.collection<PageRecord>(PAGES).all({ sort: "createdAt" }, { draft: collection.drafts });
    return { drafts: collection.drafts, records };
  } catch (error) {
    if (isPeraflyError(error) && (error.code === "collection_not_found" || error.status === 404 || error.status === 403)) return null;
    throw error;
  }
};

/** `path` adresinin kaydı: aynı adresi taşıyan kayıtlardan ilk oluşturulan (./store.ts ile aynı kural) */
export const recordAt = (records: readonly ContentRecord<PageRecord>[], path: string): ContentRecord<PageRecord> | null =>
  records.find((record) => normalizePath(record.path) === path) ?? null;

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const toAdminPage = (path: string, record: ContentRecord<PageRecord> | null, builtin: BuiltinPage | null, fallback: Partial<PageSettings>): AdminPage => {
  const normalized = normalizeDoc(record ? record.doc : (builtin?.doc ?? EMPTY_DOC), BLOCKS);
  // Alt bilginin bölümü sayfada durmaz (./footer.ts): kaydedilince belgeden atılır
  const doc = withoutParts(normalized.doc);
  const dropped = normalized.dropped + normalized.doc.blocks.length - doc.blocks.length;
  const settings = pageSettings({ ...record, path }, { ...fallback, path });
  return {
    path,
    name: builtin?.name ?? (settings.title || path),
    builtin: builtin !== null,
    recordId: record?.id ?? null,
    // Taslağı olmayan koleksiyonda kaydın durumu yoktur: her kayıt yayındadır
    status: record ? (record._status ?? "published") : "builtin",
    updatedAt: record?.updatedAt ?? null,
    settings,
    doc,
    dropped,
  };
};

interface ChromeFields {
  nav?: unknown;
  header?: unknown;
  footer?: unknown;
  sections?: unknown;
  theme?: unknown;
}

/** Ayarlar kaydı, oturumun gördüğü hâliyle; koleksiyon yoksa ya da kayıt hiç yazılmadıysa `null` */
const readChrome = async (perafly: PeraflyClient): Promise<ChromeFields | null> => {
  try {
    return await perafly.single<ChromeFields>(SETTINGS).get();
  } catch (error) {
    if (isPeraflyError(error) && (error.code === "collection_not_found" || error.status === 404 || error.status === 403)) return null;
    throw error;
  }
};

/** Panelin sayfa listesi: önce yerleşik sayfalar (koddaki sırayla), sonra düzenleyiciyle kurulanlar (eskiden yeniye) */
export const loadPages = cache(async (): Promise<AdminPages> => {
  const { perafly, session } = await requireSession();
  const [read, content, chrome] = await Promise.all([readPageRecords(perafly), getContent(), readChrome(perafly)]);
  const byPath = new Map<string, ContentRecord<PageRecord>>();
  const strays: StrayRecord[] = [];
  for (const record of read?.records ?? []) {
    const path = normalizePath(record.path);
    const reason = path === null ? T.badPath : byPath.has(path) ? T.older : BUILTIN.has(path) ? null : pathProblem(path);
    if (path === null || reason !== null) strays.push({ id: record.id, title: text(record.title), path: text(record.path), reason: reason ?? "" });
    else byPath.set(path, record);
  }
  const pages: AdminPage[] = [];
  for (const builtin of BUILTIN.values()) pages.push(toAdminPage(builtin.path, byPath.get(builtin.path) ?? null, builtin, builtin.defaults(content)));
  for (const [path, record] of byPath) {
    if (!BUILTIN.has(path)) pages.push(toAdminPage(path, record, null, {}));
  }
  const nav = normalizeNav(chrome?.nav);
  const code = codeNav();
  return {
    available: read !== null,
    drafts: read?.drafts ?? true,
    rights: pageRights(session.grants),
    styles: can(session.grants, SETTINGS, "update"),
    pages,
    strays,
    // Hiç kaydedilmemiş menü koddaki menüdür; sayfa olmayan satırlarını da (`extra`) site söyler
    nav: nav ?? navFrom(code.links, code.extra, (path) => BUILTIN.get(path)?.name),
    navSaved: nav !== null,
    header: chrome?.header === undefined || chrome.header === null ? DEFAULT_HEADER : normalizeHeader(chrome.header),
    headerSaved: chrome?.header !== undefined && chrome.header !== null,
    // Varsayılana döndürülmüş tema kaydedilmemiş sayılır: hiçbir CSS üretmez (./theme.ts)
    themeSaved: chrome?.theme !== undefined && chrome.theme !== null && !isDefaultTheme(normalizeTheme(chrome.theme)),
    footer: footerOf(chrome?.footer),
    library: normalizeSaved(chrome?.sections, BLOCKS, UI_LANG),
  };
});

/** Sayfayı belirten sorgu: `?path=/hakkimizda` yerleşik bir sayfadır, `?id=<kayıt>` düzenleyiciyle kurulmuş bir sayfa */
export type PageQuery = Readonly<Record<string, string | string[] | undefined>>;

/**
 * Sorgunun gösterdiği sayfa. Düzenleyiciyle kurulan sayfa kaydıyla anılır, çünkü adresi değişebilir: sayfa aynı sayfa
 * olarak kalır. Hiçbiri verilmediyse ana sayfa.
 */
export const pickPage = (pages: readonly AdminPage[], query: PageQuery): AdminPage | null => {
  const id = typeof query.id === "string" ? query.id : null;
  if (id !== null) return pages.find((entry) => !entry.builtin && entry.recordId === id) ?? null;
  const path = normalizePath(typeof query.path === "string" ? query.path : "/");
  return pages.find((entry) => entry.builtin && entry.path === path) ?? null;
};

/** Sayfayı belirten sorgu metni: `path=%2Fhakkimizda` ya da `id=…` (`pickPage`'in okuduğu) */
export const pageQuery = (page: Pick<AdminPage, "builtin" | "path" | "recordId">): string =>
  page.builtin || page.recordId === null ? `path=${encodeURIComponent(page.path)}` : `id=${encodeURIComponent(page.recordId)}`;

/** Sayfalar ekranına giden hâl: belge tarayıcıya gönderilmez */
export const toSummary = (page: AdminPage): PageSummary => ({
  path: page.path,
  name: page.name,
  builtin: page.builtin,
  recordId: page.recordId,
  status: page.status,
  updatedAt: page.updatedAt,
  settings: page.settings,
  dropped: page.dropped,
});

/** Düzenleyicideki adres alanlarının önerileri: sitenin sayfaları ve sitenin eklediği adresler (`extraLinks`) */
export const pageLinks = async (pages: readonly AdminPage[]): Promise<PageLink[]> => [
  ...pages.map((page) => ({ href: page.path, label: page.name })),
  ...extraLinks(await getContent()),
];
