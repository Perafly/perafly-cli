/*
 * Panelin ana sayfasının ve kenar çubuğunun okuduğu özetler: bekleyen kayıt sayıları ve "Başlarken" listeleri.
 *
 * Hepsi oturumun belirteciyle okunur: rolün göremediği şey sayılmaz. Bir özet okunamazsa (ağ, izin) o parça boş kalır;
 * ana sayfa bir süs yüzünden açılmaz olmaz.
 */
import "server-only";
import { cache } from "react";
import { can, canManageUsers, isPeraflyError, type Collection } from "@perafly/site";
import { pending } from "@site/config";
import type { PendingCount } from "../../core/admin";
import { checklist, type ChecklistGroup } from "../../core/checklist";
import { UI_LANG } from "../../i18n";
import { loadPages, PAGES } from "../../pages/admin";
import { builderEnabled } from "../../pages/enabled";
import { loadSeo } from "../../pages/seo";
import { readableCollections } from "./load";
import { requireSession } from "./session";
import { adminNav, viewOf } from "./site";

/** Bir koleksiyonda en çok bu kadar kayıt sayılır; fazlası "99+" diye yazılır */
const COUNT_LIMIT = 100;

export { pendingText, type PendingCount } from "../../core/admin";

const tolerate = async <T>(promise: Promise<T>, fallback: T): Promise<T> => {
    try {
        return await promise;
    } catch (error) {
        if (isPeraflyError(error)) return fallback;
        throw error;
    }
};

/**
 * Bekleyen kayıtlar: hangi koleksiyonda neyin sayılacağını site söyler (`@site/config` `pending`). Yalnız bekleyeni
 * olan koleksiyonlar döner, kenar çubuğundaki sırayla. İstek başına bir kez sayılır: çerçeve (rozetler, bildirimler) ve
 * ana sayfa aynı sonucu paylaşır.
 */
export const loadPending = cache(async (): Promise<PendingCount[]> => {
    const { perafly } = await requireSession();
    const [collections, nav] = await Promise.all([readableCollections(), adminNav()]);
    // Kenar çubuğunda olmayan koleksiyon sayılmaz (kurulan mağazanın eski koleksiyonları: ./site.ts `adminNav`)
    const shown = new Set([...nav.sections.flatMap((section) => section.items), ...nav.settings].map((entry) => entry.collection));
    const counts = await Promise.all(
        collections.map(async (collection: Collection): Promise<PendingCount | null> => {
            const rule = collection.kind === "list" && collection.name !== PAGES && shown.has(collection.name) ? pending(collection.name) : null;
            if (!rule) return null;
            const page = await tolerate(perafly.collection(collection.name).list({ filter: rule.filter, limit: COUNT_LIMIT }), null);
            if (!page?.data.length) return null;
            const capped = page.nextCursor !== null;
            const search = new URLSearchParams(rule.filter).toString();
            return {
                collection: collection.name,
                label: collection.label || collection.name,
                count: capped ? COUNT_LIMIT - 1 : page.data.length,
                capped,
                word: rule.word,
                href: `/admin/content/${collection.name}${search ? `?${search}` : ""}`,
            };
        })
    );
    return counts.filter((entry): entry is PendingCount => entry !== null);
});

/** Ana sayfadaki "Başlarken" listeleri (../../core/checklist.ts), sitenin o anki durumundan */
export const loadChecklist = cache(async (): Promise<ChecklistGroup[]> => {
    const { perafly, session } = await requireSession();
    const [nav, collections] = await Promise.all([adminNav(), readableCollections()]);
    const byName = new Map(collections.map((collection) => [collection.name, collection]));

    // Sayfa düzenleyicisi kapalıysa ya da rol sayfaları göremiyorsa "Sitenizi kurun" grubu çıkmaz
    const site = builderEnabled()
        ? await tolerate(
              (async () => {
                  const pages = await loadPages();
                  if (!pages.available) return null;
                  const saved = pages.pages.filter((page) => page.recordId !== null);
                  return {
                      saved: saved.length,
                      unpublished: saved.filter((page) => page.status === "draft" || page.status === "changed").length,
                      nav: pages.navSaved,
                      header: pages.headerSaved,
                      theme: pages.themeSaved,
                      described: (await loadSeo()).metadata,
                      can: { settings: pages.styles, edit: pages.rights.update, publish: pages.rights.publish },
                  };
              })(),
              null
          )
        : null;

    // Kayıt eklenebilen listeler: gelen kutuları (kayıtlarını site oluşturur) ve rolün yazamadıkları sayılmaz
    const lists = nav.sections.flatMap((section) => section.items).filter((entry) => !entry.single && !viewOf(entry.collection).inbox && can(session.grants, entry.collection, "create"));
    const singles = [...nav.settings, ...nav.sections.flatMap((section) => section.items).filter((entry) => entry.single)].filter((entry) => can(session.grants, entry.collection, "update"));
    const [savedSingles, users] = await Promise.all([
        Promise.all(singles.map((entry) => tolerate(perafly.single(entry.collection).get({ draft: byName.get(entry.collection)?.drafts ?? false }), null))),
        canManageUsers(session.grants) ? tolerate(perafly.users.list(), null) : Promise.resolve(null),
    ]);

    return checklist(
        {
            site,
            collections: lists.map((entry) => ({ label: entry.label, href: entry.href, records: byName.get(entry.collection)?.recordCount ?? 0 })),
            settings: singles.map((entry, index) => ({ label: entry.label, href: entry.href, saved: savedSingles[index] !== null })),
            named: Boolean(session.user?.name?.trim()),
            users: users ? users.length : null,
        },
        UI_LANG
    );
});
