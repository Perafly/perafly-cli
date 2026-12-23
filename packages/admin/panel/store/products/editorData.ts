/*
 * Ürün düzenleyicisinin (./ProductEditor.tsx) yanında okunanlar: mağazanın ayarları (özel alanlar, ürün yolu, vergi
 * varsayılanı), kategoriler, etiketler ve ilgili ürünlerin adları. Her biri ayrı okunur; rol birini okuyamıyorsa (ya da
 * okunamazsa) o parça boş kalır, düzenleyici yine açılır. Sitenin adresi ve dosya yükleme izni de buradadır.
 */
import { ADMIN } from "@site/config";
import { canMedia, isPeraflyError, type StoreCategory, type StoreProduct, type StoreSettings } from "@perafly/site";
import { requireSession } from "../../lib/session";
import type { RelatedItem } from "./RelatedPicker";

const soft = async <T>(read: () => Promise<T>, fallback: T): Promise<T> => {
    try {
        return await read();
    } catch (error) {
        if (isPeraflyError(error)) return fallback;
        throw error;
    }
};

export interface EditorData {
    settings: StoreSettings | null;
    categories: StoreCategory[];
    tags: string[];
    related: RelatedItem[];
    mayUpload: boolean;
    origin: string;
}

export const editorData = async (product: StoreProduct | null): Promise<EditorData> => {
    const { perafly, session } = await requireSession();
    const relatedIds = product?.relatedIds ?? [];
    const [settings, categories, tags, related] = await Promise.all([
        soft<StoreSettings | null>(() => perafly.store.settings(), null),
        soft<StoreCategory[]>(() => perafly.store.admin.categories.list(), []),
        soft(async () => (await perafly.store.admin.tags()).map((tag) => tag.tag), [] as string[]),
        relatedIds.length
            ? soft(async () => {
                  const page = await perafly.store.admin.products.list({ ids: relatedIds, limit: 100 });
                  const byId = new Map(page.data.map((item) => [item.id, item]));
                  // Seçim sırası korunur; silinmiş ürün düşer
                  return relatedIds.flatMap((id) => {
                      const item = byId.get(id);
                      return item ? [{ id: item.id, name: item.name, image: item.images[0]?.src ?? null }] : [];
                  });
              }, [] as RelatedItem[])
            : Promise.resolve([] as RelatedItem[]),
    ]);
    return { settings, categories, tags, related, mayUpload: canMedia(session.grants, true), origin: ADMIN.url.replace(/\/+$/, "") };
};
