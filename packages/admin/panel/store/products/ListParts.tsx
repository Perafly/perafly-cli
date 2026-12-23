/*
 * Ürün listesinin parçaları (../../../next/store/products/list.tsx): satır menüsü (Düzenle · Önizle · Çoğalt ·
 * Gizle/Yayınla · Sil), sütun seçici ("Göster"), araç çubuğunun "Diğer" menüsü ve toplu işlem çubuğu. Hepsi sunucuda
 * çizilir; menüler `details` ögesidir, işlemler formdur: JavaScript'siz çalışır. Menülerin dışına tıklayınca ya da Escape
 * ile kapanmasını araç çubuğunun yardımcısı yapar (../../components/DropDismiss.tsx).
 */
import type { StoreCategory, StoreProduct, StoreTag } from "@perafly/site";
import { bulkProducts, deleteProduct, duplicateProduct, setProductColumns, setProductVisibility } from "../../../actions/storeProducts";
import { Icon } from "../../../editor/icons";
import { Link } from "../../../editor/shell/Link";
import { texts } from "../../../i18n";
import { ActionForm, Select, SubmitButton } from "../../components/ActionForm";
import { ConfirmSubmit } from "../../components/ConfirmSubmit";
import { TagInput } from "../../components/StoreInputs";
import { STORE_HREF, storeItemHref } from "../../shell/model";
import { categoryTree } from "./categoryTree";
import { PRODUCT_COLUMNS, type ProductColumn } from "./columns";
import "../../styles/kit.css";
import "./products.css";

const T = texts({
    tr: {
        actions: (name: string) => `İşlemler: ${name}`,
        edit: "Düzenle",
        preview: "Önizle",
        duplicate: "Çoğalt",
        hide: "Gizle",
        publish: "Yayınla",
        delete: "Sil",
        deleteQuestion: (name: string) => `"${name}" silinsin mi? Geçmiş siparişler satırlarını korur. Bu geri alınamaz.`,
        show: "Göster",
        columnsLabel: "Görünen sütunlar",
        apply: "Uygula",
        resetColumns: "Sütunları sıfırla",
        more: "Diğer",
        exportAll: "Listeyi dışa aktar (CSV)",
        categories: "Kategorileri yönet",
        exportSelected: "Dışa aktar",
        bulkMore: "Diğer işlemler",
        feature: "Öne çıkar",
        unfeature: "Öne çıkanlardan kaldır",
        tags: "Etiketler",
        addTags: "Etiket ekle",
        removeTags: "Etiket kaldır",
        category: "Kategori",
        chooseCategory: "Kategori seçin",
        addCategory: "Kategoriye ekle",
        removeCategory: "Kategoriden çıkar",
        bulkDelete: "Seçili ürünler silinsin mi? Geçmiş siparişler satırlarını korur. Bu geri alınamaz.",
    },
    en: {
        actions: (name: string) => `Actions: ${name}`,
        edit: "Edit",
        preview: "Preview",
        duplicate: "Duplicate",
        hide: "Hide",
        publish: "Publish",
        delete: "Delete",
        deleteQuestion: (name: string) => `Delete "${name}"? Past orders keep their lines. This can't be undone.`,
        show: "Show",
        columnsLabel: "Visible columns",
        apply: "Apply",
        resetColumns: "Reset columns",
        more: "More",
        exportAll: "Export this list (CSV)",
        categories: "Manage categories",
        exportSelected: "Export",
        bulkMore: "More actions",
        feature: "Feature",
        unfeature: "Remove from featured",
        tags: "Tags",
        addTags: "Add tags",
        removeTags: "Remove tags",
        category: "Category",
        chooseCategory: "Choose a category",
        addCategory: "Add to category",
        removeCategory: "Remove from category",
        bulkDelete: "Delete the selected products? Past orders keep their lines. This can't be undone.",
    },
});

/** Satırın "⋯" menüsü. `back`: işlemden sonra dönülecek liste adresi (arama, süzgeç ve sayfa korunur) */
export function RowMenu({ product, back, mayWrite }: { product: StoreProduct; back: string; mayWrite: boolean }) {
    const hidden = product.visibility === "hidden";
    return (
        <details className="pfk-drop pfp-row-menu">
            <summary className="pfs-ibtn" aria-label={T.actions(product.name)}>
                <Icon name="more" size={18} />
            </summary>
            <div className="pfk-drop-menu pfc-pop">
                <ul>
                    <li>
                        <Link className="pfs-menu-item" href={storeItemHref("product", product.id)}>
                            <span className="pfs-menu-label">{T.edit}</span>
                        </Link>
                    </li>
                    {product.url ? (
                        <li>
                            <a className="pfs-menu-item" href={product.url} target="_blank" rel="noreferrer">
                                <span className="pfs-menu-label">{T.preview}</span>
                            </a>
                        </li>
                    ) : null}
                    {mayWrite ? (
                        <>
                            <li>
                                <ActionForm action={duplicateProduct}>
                                    <input type="hidden" name="product" value={product.id} />
                                    <SubmitButton className="pfs-menu-item">{T.duplicate}</SubmitButton>
                                </ActionForm>
                            </li>
                            <li>
                                <ActionForm action={setProductVisibility}>
                                    <input type="hidden" name="product" value={product.id} />
                                    <input type="hidden" name="visibility" value={hidden ? "public" : "hidden"} />
                                    <input type="hidden" name="back" value={back} />
                                    <SubmitButton className="pfs-menu-item">{hidden ? T.publish : T.hide}</SubmitButton>
                                </ActionForm>
                            </li>
                            <li className="pfk-drop-sep" aria-hidden="true" />
                            <li>
                                <ActionForm action={deleteProduct}>
                                    <input type="hidden" name="product" value={product.id} />
                                    <input type="hidden" name="back" value={back} />
                                    <ConfirmSubmit className="pfs-menu-item is-danger" message={T.deleteQuestion(product.name)}>
                                        {T.delete}
                                    </ConfirmSubmit>
                                </ActionForm>
                            </li>
                        </>
                    ) : null}
                </ul>
            </div>
        </details>
    );
}

/** "Göster": sütun seçici. Seçim bu tarayıcıda saklanır; ad sütunu hep görünür */
export function ColumnMenu({ columns, labels, back }: { columns: readonly ProductColumn[]; labels: Readonly<Record<ProductColumn, string>>; back: string }) {
    return (
        <details className="pfk-drop">
            <summary className="pfs-btn pfs-btn-ghost pfs-btn-lg" aria-label={T.columnsLabel}>
                <Icon name="columns" size={20} />
                <span className="pfs-btn-text">{T.show}</span>
            </summary>
            <div className="pfk-drop-menu pfc-pop pfp-columns">
                <form action={setProductColumns}>
                    <input type="hidden" name="back" value={back} />
                    <fieldset>
                        <legend className="pfs-vh">{T.columnsLabel}</legend>
                        {PRODUCT_COLUMNS.map((column) => (
                            <label key={column} className="pfk-option">
                                <input type="checkbox" name="col" value={column} defaultChecked={columns.includes(column)} />
                                <span>{labels[column]}</span>
                            </label>
                        ))}
                    </fieldset>
                    <div className="pfp-columns-foot">
                        <button type="submit" className="pfs-btn pfs-btn-dark pfs-btn-sm">
                            <span className="pfs-btn-text">{T.apply}</span>
                        </button>
                        <button type="submit" name="reset" value="1" className="pfs-btn pfs-btn-ghost pfs-btn-sm">
                            <span className="pfs-btn-text">{T.resetColumns}</span>
                        </button>
                    </div>
                </form>
            </div>
        </details>
    );
}

/** Araç çubuğunun "⋯" menüsü: listeyi (arama ve süzgeçlerle) dışa aktarma, kategoriler */
export function MoreMenu({ exportHref }: { exportHref: string }) {
    return (
        <details className="pfk-drop pfp-more">
            <summary className="pfs-btn pfs-btn-ghost pfs-btn-lg pfs-btn-square" aria-label={T.more}>
                <Icon name="more" size={20} />
            </summary>
            <div className="pfk-drop-menu pfc-pop">
                <ul>
                    <li>
                        {/* İndirme bir rota işleyicisidir: sayfa geçişi değil, düz bağlantı */}
                        <a className="pfs-menu-item" href={exportHref} download>
                            <span className="pfs-menu-label">{T.exportAll}</span>
                        </a>
                    </li>
                    <li>
                        <Link className="pfs-menu-item" href={STORE_HREF.categories}>
                            <span className="pfs-menu-label">{T.categories}</span>
                        </Link>
                    </li>
                </ul>
            </div>
        </details>
    );
}

/**
 * Toplu işlem çubuğunun formu: satırların onay kutuları buna `form=` ile bağlıdır (../../components/DataTable.tsx).
 * "Dışa aktar" aynı seçimi indirme rotasına GET ile gönderir (`formAction`); öteki düğmeler `op` ile işlemi söyler.
 */
export function BulkBar({ id, back, mayWrite, tags, categories }: { id: string; back: string; mayWrite: boolean; tags: readonly StoreTag[]; categories: readonly StoreCategory[] }) {
    return (
        <ActionForm id={id} action={bulkProducts} className="pfp-bulk">
            {/* Enter bir düğmeyi seçmeden göndermesin: ilk gönder düğmesi kapalıdır */}
            <button type="submit" disabled hidden aria-hidden="true" tabIndex={-1} />
            <input type="hidden" name="back" value={back} />
            <button type="submit" formAction={STORE_HREF.exportProducts} formMethod="get" className="pfs-btn pfs-btn-outline pfs-btn-sm">
                <span className="pfs-btn-text">{T.exportSelected}</span>
            </button>
            {mayWrite ? (
                <>
                    <SubmitButton name="op" value="public" variant="outline" size="sm" upper={false}>
                        {T.publish}
                    </SubmitButton>
                    <SubmitButton name="op" value="hidden" variant="outline" size="sm" upper={false}>
                        {T.hide}
                    </SubmitButton>
                    <details className="pfk-drop">
                        <summary className="pfs-btn pfs-btn-outline pfs-btn-sm">
                            <span className="pfs-btn-text">{T.bulkMore}</span>
                            <Icon name="chevronDown" size={14} />
                        </summary>
                        <div className="pfk-drop-menu pfc-pop pfp-bulk-panel">
                            <SubmitButton name="op" value="feature" className="pfs-menu-item">
                                {T.feature}
                            </SubmitButton>
                            <SubmitButton name="op" value="unfeature" className="pfs-menu-item">
                                {T.unfeature}
                            </SubmitButton>
                            <div className="pfk-drop-sep" aria-hidden="true" />
                            <TagInput name="bulkTags" label={T.tags} suggestions={tags.map((entry) => entry.tag)} />
                            <div className="pfp-actions-row">
                                <SubmitButton name="op" value="add_tags" variant="outline" size="sm" upper={false}>
                                    {T.addTags}
                                </SubmitButton>
                                <SubmitButton name="op" value="remove_tags" variant="outline" size="sm" upper={false}>
                                    {T.removeTags}
                                </SubmitButton>
                            </div>
                            {categories.length ? (
                                <>
                                    <div className="pfk-drop-sep" aria-hidden="true" />
                                    <Select name="bulkCategory" label={T.category}>
                                        <option value="">{T.chooseCategory}</option>
                                        {categoryTree(categories).map(({ category, depth }) => (
                                            <option key={category.id} value={category.id}>
                                                {`${"— ".repeat(depth)}${category.name}`}
                                            </option>
                                        ))}
                                    </Select>
                                    <div className="pfp-actions-row">
                                        <SubmitButton name="op" value="add_categories" variant="outline" size="sm" upper={false}>
                                            {T.addCategory}
                                        </SubmitButton>
                                        <SubmitButton name="op" value="remove_categories" variant="outline" size="sm" upper={false}>
                                            {T.removeCategory}
                                        </SubmitButton>
                                    </div>
                                </>
                            ) : null}
                        </div>
                    </details>
                    <ConfirmSubmit name="op" value="delete" size="sm" upper={false} message={T.bulkDelete}>
                        {T.delete}
                    </ConfirmSubmit>
                </>
            ) : null}
        </ActionForm>
    );
}
