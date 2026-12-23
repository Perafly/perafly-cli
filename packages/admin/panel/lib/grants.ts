/*
 * Bir rolün izinleri: formdan veriye, veriden metne.
 *
 * İzinler veridir: koleksiyon başına (ya da `*`: kendi satırı olmayan her koleksiyon) bir eylem kümesi, ayrıca medya
 * erişimi, rolün kullanıcıları yönetip yönetmediği ve sitenin trafik özetini (Ölçüm) okuyup okumadığı. Bir koleksiyonun kendi satırı o koleksiyon için `*` satırının
 * yerine geçer; boş satır onu kapatır. Burada React ve Next.js yoktur; formun kendisi
 * components/admin/GrantsEditor.tsx'tir. İzinlerin metni (`describeGrants`) arayüzün dilindedir.
 */
import type { ContentAction, Grants, MediaAccess } from "@perafly/site";
import { texts } from "../../i18n";
import { STORE_AREAS, storeGrantsFromForm, type StoreAreaValue, type StoreLevelValue } from "./store";

const T = texts({
    tr: {
        actions: { read: "oku", create: "ekle", update: "düzenle", delete: "sil", publish: "yayınla" } as Record<ContentAction, string>,
        media: { none: "yok", read: "görüntüle", write: "yükle" } as Record<MediaAccess, string>,
        everything: "her şey",
        nothing: "izin yok",
        all: (actions: string) => `Tüm içerikler: ${actions}`,
        mediaLine: (access: string) => `Medya: ${access}`,
        users: "Kullanıcıları ve rolleri yönetir",
        analytics: "Ölçümü görür",
        none: "Hiçbir izni yok",
        storeAreas: { products: "Ürünler", orders: "Siparişler", customers: "Müşteriler", discounts: "İndirimler" } as Record<StoreAreaValue, string>,
        storeLevels: { none: "yok", read: "görüntüle", write: "düzenle" } as Record<StoreLevelValue, string>,
        storeLine: (parts: string) => `Mağaza: ${parts}`,
        storeSettings: "Mağaza ayarlarını yönetir",
        refunds: "İade yapar",
    },
    en: {
        actions: { read: "read", create: "create", update: "edit", delete: "delete", publish: "publish" },
        media: { none: "none", read: "view", write: "upload" },
        everything: "everything",
        nothing: "no permissions",
        all: (actions: string) => `All content: ${actions}`,
        mediaLine: (access: string) => `Media: ${access}`,
        users: "Manages users and roles",
        analytics: "Views analytics",
        none: "No permissions",
        storeAreas: { products: "Products", orders: "Orders", customers: "Customers", discounts: "Discounts" },
        storeLevels: { none: "none", read: "view", write: "edit" },
        storeLine: (parts: string) => `Store: ${parts}`,
        storeSettings: "Manages store settings",
        refunds: "Issues refunds",
    },
});

export const ACTIONS: readonly ContentAction[] = ["read", "create", "update", "delete", "publish"];
export const MEDIA: readonly MediaAccess[] = ["none", "read", "write"];
/** Kendi satırı olmayan her koleksiyonun satırı */
export const ALL = "*";

const COLLECTION = /^[a-z][a-z0-9_-]{0,63}$/;

/** Formun girdi adları: `g.posts.publish` (bir kutu), `g.posts.mode` (`own` ya da `inherit`) */
export const grantInput = (row: string, part: string): string => `g.${row}.${part}`;

/** Formun saydığı koleksiyonlar: gizli `rows` girdisinden */
export const formRows = (form: FormData): string[] =>
    String(form.get("rows") ?? "").split(",").filter((name) => COLLECTION.test(name));

/**
 * Formu izinlere çevirir. Rolün, formun saymadığı bir satırı (bu oturumun göremediği bir koleksiyon) olduğu gibi kalır:
 * bir rolü kaydetmek, düzenleyenin göremediği hakları sessizce silmemelidir. Mağaza bölümü formun `store.*` girdilerinden
 * gelir (../components/GrantsEditor.tsx); form onları taşımıyorsa rolün kayıtlı bölümü korunur.
 */
export const grantsFromForm = (form: FormData, current: Grants | null | undefined): Grants => {
    const rows = formRows(form);
    const checked = (row: string): ContentAction[] => ACTIONS.filter((action) => form.get(grantInput(row, action)) === "on");
    const content: Record<string, ContentAction[]> = {};
    const everywhere = checked(ALL);
    if (everywhere.length) content[ALL] = everywhere;
    for (const [name, actions] of Object.entries(current?.content ?? {})) {
        if (name !== ALL && !rows.includes(name)) content[name] = actions;
    }
    for (const row of rows) {
        if (form.get(grantInput(row, "mode")) === "own") content[row] = checked(row);
    }
    const media = String(form.get("media") ?? "");
    const store = storeGrantsFromForm((name) => form.get(name)) ?? current?.store;
    return {
        content,
        media: (MEDIA as readonly string[]).includes(media) ? (media as MediaAccess) : "none",
        users: form.get("users") === "on",
        analytics: form.get("analytics") === "on",
        ...(store ? { store } : {}),
    };
};

/**
 * Listeler için, rolün yapabildiği her şeye bir satır: "Tüm içerikler: oku, düzenle", "Hizmetler: izin yok",
 * "Medya: yükle" (arayüzün dilinde). `labels` koleksiyon adlarının görünen karşılığıdır; listede olmayan koleksiyon
 * kendi adıyla yazılır.
 */
export const describeGrants = (grants: Grants, labels: Record<string, string> = {}): string[] => {
    const word = T.actions;
    const media = T.media;
    const lines: string[] = [];
    const say = (actions: readonly ContentAction[]): string => (actions.length === ACTIONS.length ? T.everything : actions.length ? actions.map((action) => word[action] ?? action).join(", ") : T.nothing);
    const content = grants.content ?? {};
    if (content[ALL]?.length) lines.push(T.all(say(content[ALL])));
    for (const [name, actions] of Object.entries(content)) if (name !== ALL) lines.push(`${labels[name] || name}: ${say(actions)}`);
    if (grants.media !== "none") lines.push(T.mediaLine(media[grants.media] ?? grants.media));
    if (grants.users) lines.push(T.users);
    if (grants.analytics) lines.push(T.analytics);
    const store = grants.store;
    if (store) {
        const parts = STORE_AREAS.filter((area) => store[area] === "read" || store[area] === "write").map((area) => `${T.storeAreas[area]} (${T.storeLevels[store[area]]})`);
        if (parts.length) lines.push(T.storeLine(parts.join(", ")));
        if (store.settings) lines.push(T.storeSettings);
        if (store.refunds) lines.push(T.refunds);
    }
    return lines.length ? lines : [T.none];
};
