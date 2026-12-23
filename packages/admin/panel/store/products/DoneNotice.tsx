/*
 * Ürün ekranlarının işlemden sonraki bildirimi: işlem yönlendirince adres `?done=<anahtar>` taşır (./list.ts
 * `withParam`), sayfa cümleyi gösterir. Bağlantılar bu parametreyi taşımaz: bir sonraki sayfada bildirim kalmaz.
 */
import { Notice } from "../../../editor/shell/ui";
import { texts } from "../../../i18n";
import { doneOf, type DoneKey } from "./list";
import "../../styles/kit.css";

const T = texts<{ messages: Record<DoneKey, string> }>({
    tr: {
        messages: {
            created: "Ürün eklendi.",
            saved: "Kaydedildi.",
            duplicated: "Ürün çoğaltıldı: bu gizli bir kopya. Adını ve kodlarını düzenleyip yayınlayın.",
            deleted: "Silindi.",
            updated: "Ürünler güncellendi.",
            stock: "Stok güncellendi.",
            imported: "Ürünler aktarıldı.",
            category: "Kategori kaydedildi.",
            categoryDeleted: "Kategori silindi.",
            columns: "Sütunlar kaydedildi.",
        },
    },
    en: {
        messages: {
            created: "Product added.",
            saved: "Saved.",
            duplicated: "Product duplicated: this is a hidden copy. Edit its name and codes, then publish it.",
            deleted: "Deleted.",
            updated: "Products updated.",
            stock: "Stock updated.",
            imported: "Products imported.",
            category: "Category saved.",
            categoryDeleted: "Category deleted.",
            columns: "Columns saved.",
        },
    },
});

export function DoneNotice({ search }: { search: Readonly<Record<string, string | string[] | undefined>> }) {
    const done = doneOf(search);
    if (!done) return null;
    return (
        <div className="pfk-list-error pfk-done">
            <Notice kind="ok">{T.messages[done]}</Notice>
        </div>
    );
}
