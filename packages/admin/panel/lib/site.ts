/*
 * Sitenin panele verdiği tarif (`@site/config`), panelin okuduğu hâliyle.
 *
 * `NAV` ve `VIEWS` isteğe bağlıdır: tarif vermeyen sitede panel koleksiyonları şemadan öğrendiği kadarıyla gösterir.
 * Modül bu yüzden bütün olarak içe aktarılır (adıyla istenen dışa aktarım, sitede yoksa derlemeyi kırardı).
 */
import { cache } from "react";
import * as config from "@site/config";
import type { SiteConfig } from "../../contract";
import { resolveNav, type CollectionView, type NavSection, type ResolvedNav } from "../../core/admin";
import { UI_LANG } from "../../i18n";
import { PAGES } from "../../pages/admin";
import { readableCollections } from "./load";
import { legacyStoreCollections } from "./store";
import { storeSetUp } from "./storeAccess";

const site: SiteConfig = config;

/** Sitenin kenar çubuğuna eklediği bölümler; tarif yoksa boş */
export const NAV: readonly NavSection[] = site.NAV ?? [];

const NO_VIEW: CollectionView = {};

/** Koleksiyonun paneldeki sunumu; tarif yoksa her şey şemadan çıkar */
export const viewOf = (collection: string): CollectionView => site.VIEWS?.[collection] ?? NO_VIEW;

/**
 * Oturumdaki rolün gördüğü kenar çubuğu: sitenin bölümleri, rolün okuyabildiği koleksiyonlarla. Sayfa düzenleyicisinin
 * koleksiyonu burada görünmez: kendi ekranı vardır (/admin/pages). İlk mağazanın (0.3.0) koleksiyonları (`products`,
 * `orders`…; ./store.ts `legacyStoreCollections`) mağaza kurulunca görünmez: kayıtları API'nin mağazasına aktarılmıştır,
 * yerleşik "Mağaza" bölümü onları gösterir. Mağazanın kurulu olduğu bilinmiyorsa (rolün mağaza izni yok) görünmeye devam
 * ederler; özete yalnız böyle bir koleksiyon varken sorulur. İstek başına bir kez çözülür. Panelin koyduğu bölüm adı
 * ("İçerik") arayüzün dilindedir.
 */
export const adminNav = cache(async (): Promise<ResolvedNav> => {
    const collections = await readableCollections();
    const legacy = legacyStoreCollections(collections);
    const hidden = legacy.length && (await storeSetUp()) === true ? [PAGES, ...legacy] : [PAGES];
    return resolveNav(NAV, collections, hidden, UI_LANG);
});
