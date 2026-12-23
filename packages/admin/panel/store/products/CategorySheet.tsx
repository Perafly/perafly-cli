/*
 * Kategoriyi ekleme ve düzenleme paneli (../../../next/store/products/categories.tsx; `?edit=<kategori>`,
 * `?new=1&parent=<kategori>`): ad, bağlantı adı, üst kategori (ağaç en çok üç düzey: ./categoryTree.ts
 * `parentChoices`), açıklama, görsel, SEO. İşlem ../../../actions/storeProducts.ts `saveCategory`'dir. Çok satırlı alanlar
 * paylaşılan `TextArea`'dır (../../components/TextArea.tsx): hatadan sonra yazılan kalır.
 */
import type { Field, StoreCategory } from "@perafly/site";
import { saveCategory } from "../../../actions/storeProducts";
import { texts } from "../../../i18n";
import { ActionForm, Input, Select, SubmitButton } from "../../components/ActionForm";
import { SideSheet } from "../../components/EditorSheet";
import { ImageInput } from "../../components/ImageInput";
import { TextArea } from "../../components/TextArea";
import { STORE_HREF } from "../../shell/model";
import { parentChoices } from "./categoryTree";
import "./products.css";

const T = texts({
    tr: {
        add: "Kategori ekle",
        edit: (name: string) => `Kategoriyi düzenle: ${name}`,
        name: "Ad",
        slug: "Bağlantı adı",
        slugHelp: "Küçük harf, rakam ve tire; boşsa addan üretilir.",
        parent: "Üst kategori",
        noParent: "Yok (en üst düzey)",
        parentHelp: "Kategoriler en çok üç düzey iç içe olabilir.",
        description: "Açıklama",
        image: "Görsel",
        seoTitle: "SEO başlığı",
        seoDescription: "SEO açıklaması",
        save: "Kaydet",
    },
    en: {
        add: "Add category",
        edit: (name: string) => `Edit category: ${name}`,
        name: "Name",
        slug: "URL handle",
        slugHelp: "Lowercase letters, digits and hyphens; made from the name when empty.",
        parent: "Parent category",
        noParent: "None (top level)",
        parentHelp: "Categories can be nested at most three levels deep.",
        description: "Description",
        image: "Image",
        seoTitle: "SEO title",
        seoDescription: "SEO description",
        save: "Save",
    },
});

const FORM = "category-form";

export function CategorySheet({ all, category, parentId, mayUpload }: { all: StoreCategory[]; category: StoreCategory | null; parentId: string | null; mayUpload: boolean }) {
    const choices = parentChoices(all, category?.id ?? null);
    const parent = category ? category.parentId ?? "" : parentId && choices.some((choice) => choice.category.id === parentId) ? parentId : "";
    const imageField = { name: "image", type: "image", label: T.image } as Field;
    return (
        <SideSheet
            title={category ? T.edit(category.name) : T.add}
            closeHref={STORE_HREF.categories}
            footer={
                <SubmitButton form={FORM} upper={false}>
                    {T.save}
                </SubmitButton>
            }
        >
            <ActionForm id={FORM} action={saveCategory} className="pfp-stack">
                {category ? <input type="hidden" name="category" value={category.id} /> : null}
                <Input label={T.name} name="name" defaultValue={category?.name ?? ""} required maxLength={120} autoFocus />
                <Input label={T.slug} name="slug" defaultValue={category?.slug ?? ""} hint={T.slugHelp} pattern="[a-z0-9]+(-[a-z0-9]+)*" autoComplete="off" />
                <Select label={T.parent} name="parentId" defaultValue={parent} hint={T.parentHelp}>
                    <option value="">{T.noParent}</option>
                    {choices.map(({ category: choice, depth }) => (
                        <option key={choice.id} value={choice.id}>
                            {`${"— ".repeat(depth)}${choice.name}`}
                        </option>
                    ))}
                </Select>
                <TextArea label={T.description} name="description" rows={4} fieldClassName="pfs-field-sm" defaultValue={category?.description ?? ""} />
                <div className="pfc-field">
                    <span className="pfc-label" id="category-image-label">
                        {T.image}
                    </span>
                    <ImageInput id="category-image" field={imageField} src={category?.image?.src ?? ""} alt={category?.image?.alt ?? ""} disabled={false} required={false} invalid={false} describedBy="category-image-label" mayUpload={mayUpload} />
                </div>
                <Input label={T.seoTitle} name="seoTitle" defaultValue={category?.seo.title ?? ""} />
                <TextArea label={T.seoDescription} name="seoDescription" rows={3} fieldClassName="pfs-field-sm" defaultValue={category?.seo.description ?? ""} />
            </ActionForm>
        </SideSheet>
    );
}
