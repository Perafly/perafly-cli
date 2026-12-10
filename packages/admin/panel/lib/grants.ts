/*
 * Bir rolün izinleri: formdan veriye, veriden metne.
 *
 * İzinler veridir: koleksiyon başına (ya da `*`: kendi satırı olmayan her koleksiyon) bir eylem kümesi, ayrıca medya
 * erişimi ve rolün kullanıcıları yönetip yönetmediği. Bir koleksiyonun kendi satırı o koleksiyon için `*` satırının
 * yerine geçer; boş satır onu kapatır. Burada React ve Next.js yoktur; formun kendisi
 * components/admin/GrantsEditor.tsx'tir.
 */
import type { ContentAction, Grants, MediaAccess } from "@perafly/site";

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
 * bir rolü kaydetmek, düzenleyenin göremediği hakları sessizce silmemelidir.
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
    return { content, media: (MEDIA as readonly string[]).includes(media) ? (media as MediaAccess) : "none", users: form.get("users") === "on" };
};

/**
 * Listeler için, rolün yapabildiği her şeye bir satır: "Tüm içerikler: oku, düzenle", "Hizmetler: izin yok",
 * "Medya: yükle". `labels` koleksiyon adlarının görünen karşılığıdır; listede olmayan koleksiyon kendi adıyla yazılır.
 */
export const describeGrants = (grants: Grants, labels: Record<string, string> = {}): string[] => {
    const word: Record<ContentAction, string> = { read: "oku", create: "ekle", update: "düzenle", delete: "sil", publish: "yayınla" };
    const media: Record<MediaAccess, string> = { none: "yok", read: "görüntüle", write: "yükle" };
    const lines: string[] = [];
    const say = (actions: readonly ContentAction[]): string => (actions.length === ACTIONS.length ? "her şey" : actions.length ? actions.map((action) => word[action] ?? action).join(", ") : "izin yok");
    const content = grants.content ?? {};
    if (content[ALL]?.length) lines.push(`Tüm içerikler: ${say(content[ALL])}`);
    for (const [name, actions] of Object.entries(content)) if (name !== ALL) lines.push(`${labels[name] || name}: ${say(actions)}`);
    if (grants.media !== "none") lines.push(`Medya: ${media[grants.media] ?? grants.media}`);
    if (grants.users) lines.push("Kullanıcıları ve rolleri yönetir");
    return lines.length ? lines : ["Hiçbir izni yok"];
};
