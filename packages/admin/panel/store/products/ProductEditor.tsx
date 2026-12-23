/*
 * Ürün düzenleyicisi: yeni ürün (../../../next/store/products/new.tsx) ve var olan ürün (…/edit.tsx) aynı yüzeydir.
 * Kartlar: Ayrıntılar · Görseller · Fiyat ve envanter (seçenekler ve varyantlar) · Gönderim · Düzen (görünürlük,
 * kategoriler, etiketler) · Vergi · Satış araçları (öne çıkarma, adet sınırı, ilgili ürünler) · Pazarlama (arama
 * önizlemesi) · Özel alanlar (mağazanın ayarlarındaki `productFields`).
 *
 * Tek form (`product-form`) ../../../actions/storeProducts.ts `saveProduct`'a gider; girdilerin adları
 * ./productForm.ts'tedir. Silme ve çoğaltma ayrı formlardır, düğmeleri başlıkta `form` özelliğiyle bağlanır (form iç içe
 * girmez). Kaydetme stok yazmaz: var olan ürünün stoku stok panelindedir (./StockSheet.tsx, `?stock=<varyant>`).
 *
 * Koşullu alanlar (indirimli fiyat, adet sınırı, yayın tarihi, fiziksel ürünün ağırlığı, seçeneksiz ürünün fiyatı)
 * JavaScript'siz CSS ile açılıp kapanır (./products.css `.pfp-form:has(…)`).
 */
import type { ReactNode } from "react";
import type { StoreCategory, StoreProduct, StoreSettings } from "@perafly/site";
import { deleteProduct, duplicateProduct, saveProduct } from "../../../actions/storeProducts";
import { Link } from "../../../editor/shell/Link";
import { UI_LANG, formatNumber, texts } from "../../../i18n";
import { AnchorNav } from "../../content/AnchorNav";
import { ActionForm, Input, Select, SubmitButton } from "../../components/ActionForm";
import { ConfirmIconSubmit } from "../../components/ConfirmSubmit";
import { EditorCard, EditorSheet } from "../../components/EditorSheet";
import { FieldInput } from "../../components/FieldInput";
import { RichTextEditor } from "../../components/RichTextEditor";
import { StoreChip } from "../../components/StoreChip";
import { MoneyInput, TagInput } from "../../components/StoreInputs";
import { formValues } from "../../lib/fields";
import { localInputFromIso, percentFromBps } from "../../lib/store";
import { STORE_TIME_ZONE } from "../../lib/storeFormat";
import { labelOf, storeLabels } from "../../lib/storeLabels";
import { STORE_HREF, storeItemHref, storeSettingsPage } from "../../shell/model";
import { categoryTree } from "./categoryTree";
import { DoneNotice } from "./DoneNotice";
import { ImagesEditor } from "./ImagesEditor";
import { MAX_QUANTITY, P, PRODUCT_LIMITS, cmFromMm } from "./productForm";
import { RelatedPicker, type RelatedItem } from "./RelatedPicker";
import { SeoCard } from "./SeoCard";
import { VariantsEditor } from "./VariantsEditor";
import { optionsOfProduct, rowOfVariant } from "./variants";
import "../../styles/kit.css";
import "./products.css";

const T = texts({
    tr: {
        newTitle: "Yeni ürün",
        product: "Ürün",
        sections: "Ürünün bölümleri",
        save: "Kaydet",
        add: "Ürünü ekle",
        delete: "Ürünü sil",
        deleteQuestion: (name: string) => `"${name}" silinsin mi? Geçmiş siparişler satırlarını korur. Bu geri alınamaz.`,
        duplicate: "Çoğalt",
        preview: "Sitede gör",
        details: "Ayrıntılar",
        name: "Ad",
        type: "Ürün türü",
        physical: "Fiziksel ürün",
        physicalText: "Gönderilen bir ürün: ağırlığı ve stoku vardır.",
        service: "Hizmet",
        serviceText: "Gönderilmeyen bir iş ya da randevu.",
        typeLater: "Tür ürün eklendikten sonra değişmez.",
        description: "Açıklama",
        buttonLabel: "Satın alma düğmesinin yazısı",
        buttonHelp: (max: number) => `Boşsa temanın varsayılanı ("Sepete ekle") kullanılır. En çok ${formatNumber(max)} karakter.`,
        images: "Görseller",
        pricing: "Fiyat ve envanter",
        price: "Fiyat",
        onSale: "İndirimde",
        sale: "İndirimli fiyat",
        saleHelp: "Fiyattan düşük olmalı; sitede eski fiyat üstü çizili görünür.",
        stock: "Stok",
        unlimited: "Stok takibi yok (sınırsız)",
        unlimitedShort: "Sınırsız",
        stockNow: "Şimdiki stok",
        editStock: "Stoku düzenle",
        stockHelp: "Stok, siparişlerle yarışmasın diye kaydetmekten ayrı değişir.",
        sku: "SKU",
        gtin: "Barkod (GTIN)",
        mpn: "Üretici kodu (MPN)",
        shipping: "Gönderim",
        weight: "Ağırlık (gram)",
        weightHelp: "Ağırlığa göre gönderim ücreti bununla hesaplanır.",
        weightVariants: "Seçenekli üründe ağırlık her varyantın satırındadır.",
        dimensions: "Ölçüler",
        dimensionsHelp: "Paketin uzunluğu, genişliği ve yüksekliği; üçünü birlikte yazın ya da üçünü de boş bırakın.",
        length: "Uzunluk (cm)",
        width: "Genişlik (cm)",
        height: "Yükseklik (cm)",
        organization: "Düzen",
        visibility: "Görünürlük",
        publishAt: "Yayın zamanı",
        publishHelp: "Mağazanın saat dilimiyle.",
        categories: "Kategoriler",
        manageCategories: "Kategorileri yönet",
        noCategories: "Henüz kategori yok.",
        tags: "Etiketler",
        tax: "Vergi",
        taxRate: "Vergi oranı (%)",
        taxDefault: (rate: string) => `Boş bırakılırsa mağazanın varsayılanı: %${rate}.`,
        taxDefaultUnknown: "Boş bırakılırsa mağazanın varsayılan oranı uygulanır.",
        taxSettings: "Vergi ayarları",
        selling: "Satış araçları",
        featured: "Öne çıkan ürün",
        featuredHelp: "Temanın öne çıkanlar bölümünde gösterilir.",
        quantityLimit: "Sipariş başına adet sınırı",
        quantityMin: "En az",
        quantityMax: "En çok",
        related: "İlgili ürünler",
        marketing: "Pazarlama",
        custom: "Özel alanlar",
        readOnly: "Bu ürünü yalnız görüntüleyebilirsiniz.",
    },
    en: {
        newTitle: "New product",
        product: "Product",
        sections: "Product sections",
        save: "Save",
        add: "Add product",
        delete: "Delete product",
        deleteQuestion: (name: string) => `Delete "${name}"? Past orders keep their lines. This can't be undone.`,
        duplicate: "Duplicate",
        preview: "View on site",
        details: "Details",
        name: "Name",
        type: "Product type",
        physical: "Physical product",
        physicalText: "Something you ship: it has a weight and stock.",
        service: "Service",
        serviceText: "Work or an appointment that isn't shipped.",
        typeLater: "The type can't change after the product is added.",
        description: "Description",
        buttonLabel: "Buy button text",
        buttonHelp: (max: number) => `The theme's default ("Add to cart") is used when empty. Up to ${formatNumber(max)} characters.`,
        images: "Images",
        pricing: "Pricing and inventory",
        price: "Price",
        onSale: "On sale",
        sale: "Sale price",
        saleHelp: "Must be lower than the price; the site shows the old price struck through.",
        stock: "Stock",
        unlimited: "Don't track stock (unlimited)",
        unlimitedShort: "Unlimited",
        stockNow: "Current stock",
        editStock: "Edit stock",
        stockHelp: "Stock changes apart from saving so it doesn't race with orders.",
        sku: "SKU",
        gtin: "Barcode (GTIN)",
        mpn: "Manufacturer code (MPN)",
        shipping: "Shipping",
        weight: "Weight (grams)",
        weightHelp: "Weight-based shipping rates use this.",
        weightVariants: "With options, each variant's row has its weight.",
        dimensions: "Dimensions",
        dimensionsHelp: "The package's length, width and height: fill in all three or leave all three empty.",
        length: "Length (cm)",
        width: "Width (cm)",
        height: "Height (cm)",
        organization: "Organization",
        visibility: "Visibility",
        publishAt: "Publish at",
        publishHelp: "In the store's time zone.",
        categories: "Categories",
        manageCategories: "Manage categories",
        noCategories: "No categories yet.",
        tags: "Tags",
        tax: "Tax",
        taxRate: "Tax rate (%)",
        taxDefault: (rate: string) => `The store default applies when empty: ${rate}%.`,
        taxDefaultUnknown: "The store's default rate applies when empty.",
        taxSettings: "Tax settings",
        selling: "Selling tools",
        featured: "Featured product",
        featuredHelp: "Shown in the theme's featured section.",
        quantityLimit: "Quantity limit per order",
        quantityMin: "At least",
        quantityMax: "At most",
        related: "Related products",
        marketing: "Marketing",
        custom: "Custom fields",
        readOnly: "You can only view this product.",
    },
});

const FORM = "product-form";
const DELETE_FORM = "product-delete";
const DUPLICATE_FORM = "product-duplicate";

export interface ProductEditorProps {
    /** Düzenlenen ürün; yeni üründe `null` */
    product: StoreProduct | null;
    /** Yeni ürünün başlangıç türü (`?type=`) */
    initialType?: "physical" | "service";
    currency: string;
    /** Mağazanın ayarları; rol okuyamıyorsa `null` (özel alan, ürün yolu, vergi varsayılanı yok) */
    settings: StoreSettings | null;
    categories: StoreCategory[];
    tags: string[];
    related: RelatedItem[];
    mayWrite: boolean;
    mayUpload: boolean;
    maySettings: boolean;
    /** Sitenin adresi (`https://…`, sonda `/` yok) */
    origin: string;
    search: Readonly<Record<string, string | string[] | undefined>>;
    /** Panel (stok paneli) */
    children?: ReactNode;
}

/** HTML'in düz metni (arama önizlemesinin yedek açıklaması) */
const plain = (html: string): string =>
    html
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 160);

export function ProductEditor({ product, initialType = "physical", currency, settings, categories, tags, related, mayWrite, mayUpload, maySettings, origin, search, children }: ProductEditorProps) {
    const create = product === null;
    const labels = storeLabels(UI_LANG);
    const disabled = !mayWrite;
    const simple = product && !product.optionNames.length ? product.variants[0] : undefined;
    const schema = (settings?.productFields ?? []).filter((field) => field.name);
    const initialFields = formValues(schema, product?.fields ?? null);
    const chosenCategories = new Set(product?.categories.map((category) => category.id) ?? []);
    const tree = categoryTree(categories);
    const productHref = product ? storeItemHref("product", product.id) : undefined;
    const name = product?.name ?? "";
    const type = product?.type ?? initialType;

    const anchors = [
        { id: "p-details", label: T.details },
        { id: "p-images", label: T.images },
        { id: "p-pricing", label: T.pricing },
        { id: "p-shipping", label: T.shipping },
        { id: "p-organization", label: T.organization },
        { id: "p-tax", label: T.tax },
        { id: "p-selling", label: T.selling },
        { id: "p-marketing", label: T.marketing },
        ...(schema.length ? [{ id: "p-custom", label: T.custom }] : []),
    ];

    const actions = mayWrite ? (
        <>
            {product ? (
                <>
                    {product.url ? (
                        <a className="pfs-btn pfs-btn-ghost" href={product.url} target="_blank" rel="noreferrer">
                            {T.preview}
                        </a>
                    ) : null}
                    <SubmitButton form={DUPLICATE_FORM} variant="outline" upper={false}>
                        {T.duplicate}
                    </SubmitButton>
                    <ConfirmIconSubmit form={DELETE_FORM} icon="trash" label={T.delete} message={T.deleteQuestion(product.name)} />
                </>
            ) : null}
            <SubmitButton form={FORM} whenChanged={!create}>
                {create ? T.add : T.save}
            </SubmitButton>
        </>
    ) : null;

    return (
        <EditorSheet
            label={product ? `${T.product}: ${product.name}` : T.newTitle}
            title={product ? product.name : T.newTitle}
            subtitle={product ? <StoreChip kind="visibility" value={product.visibility} /> : labelOf(labels.productType, type)}
            closeHref={STORE_HREF.products}
            readOnly={!mayWrite}
            actions={actions}
            aside={<AnchorNav anchors={anchors} label={T.sections} />}
        >
            <DoneNotice search={search} />
            {product && mayWrite ? (
                <>
                    <ActionForm id={DELETE_FORM} action={deleteProduct}>
                        <input type="hidden" name="product" value={product.id} />
                        <input type="hidden" name="then" value="list" />
                    </ActionForm>
                    <ActionForm id={DUPLICATE_FORM} action={duplicateProduct}>
                        <input type="hidden" name="product" value={product.id} />
                    </ActionForm>
                </>
            ) : null}
            {!mayWrite ? <p className="pfc-help">{T.readOnly}</p> : null}
            <ActionForm id={FORM} action={saveProduct} className="pfp-form" track={product && mayWrite ? product.updatedAt : undefined}>
                {product ? <input type="hidden" name={P.product} value={product.id} /> : null}
                <div className="pfc-cards">
                    <EditorCard id="p-details" title={T.details}>
                        <div className="pfp-stack">
                            <Input label={T.name} name={P.name} defaultValue={name} required maxLength={PRODUCT_LIMITS.name} disabled={disabled} />
                            {create ? (
                                <fieldset className="pfp-type-set">
                                    <legend className="pfc-label">{T.type}</legend>
                                    <div className="pfp-types">
                                        {(["physical", "service"] as const).map((value) => (
                                            <label key={value} className="pfp-type">
                                                <input type="radio" name={P.type} value={value} defaultChecked={type === value} />
                                                <span className="pfp-type-text">
                                                    <span className="pfp-type-title">{value === "physical" ? T.physical : T.service}</span>
                                                    <span className="pfp-sub">{value === "physical" ? T.physicalText : T.serviceText}</span>
                                                </span>
                                            </label>
                                        ))}
                                    </div>
                                    <p className="pfc-help">{T.typeLater}</p>
                                </fieldset>
                            ) : (
                                <input type="hidden" name={P.type} value={product.type} />
                            )}
                            <div className="pfc-field">
                                <span className="pfc-label" id="p-description-label">
                                    {T.description}
                                </span>
                                <RichTextEditor id="p-description" name={P.description} value={product?.description ?? ""} disabled={disabled} invalid={false} labelledBy="p-description-label" />
                            </div>
                            <Input label={T.buttonLabel} name={P.buttonLabel} defaultValue={product?.buttonLabel ?? ""} hint={T.buttonHelp(PRODUCT_LIMITS.buttonLabel)} maxLength={PRODUCT_LIMITS.buttonLabel} disabled={disabled} />
                        </div>
                    </EditorCard>

                    <EditorCard id="p-images" title={T.images}>
                        <ImagesEditor key={product?.updatedAt ?? "new"} images={(product?.images ?? []).map((image) => ({ src: image.src, alt: image.alt ?? "" }))} mayUpload={mayUpload} disabled={disabled} />
                    </EditorCard>

                    <EditorCard id="p-pricing" title={T.pricing}>
                        <div className="pfp-stack">
                            <div className="pfp-simple pfp-stack">
                                <div className="pfp-pair">
                                    <div className="pfp-grid-2">
                                        <MoneyInput name={P.price} currency={currency} label={T.price} defaultMinor={simple?.priceMinor ?? null} disabled={disabled} />
                                        <div className="pfp-sale">
                                            <MoneyInput name={P.sale} currency={currency} label={T.sale} hint={T.saleHelp} defaultMinor={simple?.salePriceMinor ?? null} disabled={disabled} />
                                        </div>
                                    </div>
                                    <label className="pfk-option">
                                        <input type="checkbox" name={P.onSale} defaultChecked={typeof simple?.salePriceMinor === "number"} disabled={disabled} />
                                        <span>{T.onSale}</span>
                                    </label>
                                </div>
                                {create ? (
                                    <div className="pfp-pair">
                                        <div className="pfp-grid-2 pfp-stock-count">
                                            <Input label={T.stock} name={P.stock} type="number" min={0} step={1} inputMode="numeric" defaultValue="0" disabled={disabled} />
                                        </div>
                                        <label className="pfk-option">
                                            <input type="checkbox" name={P.unlimited} disabled={disabled} />
                                            <span>{T.unlimited}</span>
                                        </label>
                                    </div>
                                ) : simple ? (
                                    <div className="pfc-field">
                                        <span className="pfc-label">{T.stockNow}</span>
                                        <span className="pfp-stock-now">
                                            <span className="pfp-stock-value">{simple.stock === null ? T.unlimitedShort : formatNumber(simple.stock)}</span>
                                            {mayWrite ? (
                                                <Link className="pfs-link" href={`${productHref}?stock=${encodeURIComponent(simple.id)}`}>
                                                    {T.editStock}
                                                </Link>
                                            ) : null}
                                        </span>
                                        <span className="pfc-help">{T.stockHelp}</span>
                                    </div>
                                ) : null}
                                <div className="pfp-grid">
                                    <Input label={T.sku} name={P.sku} defaultValue={simple?.sku ?? ""} maxLength={PRODUCT_LIMITS.code} autoComplete="off" disabled={disabled} />
                                    <Input label={T.gtin} name={P.gtin} defaultValue={simple?.gtin ?? ""} inputMode="numeric" autoComplete="off" disabled={disabled} />
                                    <Input label={T.mpn} name={P.mpn} defaultValue={simple?.mpn ?? ""} maxLength={PRODUCT_LIMITS.code} autoComplete="off" disabled={disabled} />
                                </div>
                            </div>
                            <VariantsEditor
                                key={product?.updatedAt ?? "new"}
                                currency={currency}
                                create={create}
                                options={product ? optionsOfProduct(product.optionNames, product.variants) : []}
                                rows={product && product.optionNames.length ? product.variants.map((variant) => rowOfVariant(variant, product.optionNames, UI_LANG)) : []}
                                images={(product?.images ?? []).map((image) => image.src)}
                                productHref={mayWrite ? productHref : undefined}
                                single={simple ? { id: simple.id, stock: simple.stock } : undefined}
                                disabled={disabled}
                            />
                        </div>
                    </EditorCard>

                    <div className="pfp-physical">
                        <EditorCard id="p-shipping" title={T.shipping}>
                            <div className="pfp-simple">
                                <Input label={T.weight} name={P.weight} type="number" min={0} step={1} inputMode="numeric" defaultValue={simple?.weightGrams === null || simple === undefined ? "" : String(simple.weightGrams)} hint={T.weightHelp} disabled={disabled} />
                                <fieldset className="pfp-dimensions" aria-describedby="p-dimensions-help">
                                    <legend className="pfc-label">{T.dimensions}</legend>
                                    <div className="pfp-grid">
                                        {(
                                            [
                                                [P.length, T.length, simple?.dimensions?.lengthMm],
                                                [P.width, T.width, simple?.dimensions?.widthMm],
                                                [P.height, T.height, simple?.dimensions?.heightMm],
                                            ] as const
                                        ).map(([field, label, mm]) => (
                                            <Input key={field} label={label} name={field} inputMode="decimal" autoComplete="off" defaultValue={typeof mm === "number" ? cmFromMm(mm, UI_LANG) : ""} disabled={disabled} />
                                        ))}
                                    </div>
                                    <p className="pfc-help" id="p-dimensions-help">
                                        {T.dimensionsHelp}
                                    </p>
                                </fieldset>
                            </div>
                            <p className="pfc-help pfp-variants-only">{T.weightVariants}</p>
                        </EditorCard>
                    </div>

                    <EditorCard id="p-organization" title={T.organization}>
                        <div className="pfp-stack">
                            <Select label={T.visibility} name={P.visibility} defaultValue={product?.visibility ?? "public"} disabled={disabled}>
                                {(["public", "hidden", "scheduled"] as const).map((value) => (
                                    <option key={value} value={value}>
                                        {labelOf(labels.visibility, value)}
                                    </option>
                                ))}
                            </Select>
                            <div className="pfp-publish">
                                <Input label={T.publishAt} name={P.publishAt} type="datetime-local" defaultValue={localInputFromIso(product?.publishAt ?? null, STORE_TIME_ZONE)} hint={T.publishHelp} disabled={disabled} />
                            </div>
                            <fieldset className="pfp-cats">
                                <legend className="pfc-label">{T.categories}</legend>
                                {tree.length ? (
                                    tree.map(({ category, depth }) => (
                                        <label key={category.id} className="pfk-option" style={{ paddingInlineStart: depth * 20 }}>
                                            <input type="checkbox" name={P.category} value={category.id} defaultChecked={chosenCategories.has(category.id)} disabled={disabled} />
                                            <span>{category.name}</span>
                                        </label>
                                    ))
                                ) : (
                                    <p className="pfp-hint">{T.noCategories}</p>
                                )}
                                <Link className="pfs-link" href={STORE_HREF.categories}>
                                    {T.manageCategories}
                                </Link>
                            </fieldset>
                            <TagInput name={P.tags} label={T.tags} defaultTags={product?.tags ?? []} suggestions={tags} disabled={disabled} />
                        </div>
                    </EditorCard>

                    <EditorCard id="p-tax" title={T.tax}>
                        <div className="pfp-stack">
                            <Input
                                label={T.taxRate}
                                name={P.tax}
                                defaultValue={product?.taxRateBps === null || product === null ? "" : percentFromBps(product.taxRateBps, UI_LANG)}
                                inputMode="decimal"
                                autoComplete="off"
                                hint={settings ? T.taxDefault(percentFromBps(settings.tax.defaultRateBps, UI_LANG)) : T.taxDefaultUnknown}
                                disabled={disabled}
                            />
                            {maySettings ? (
                                <Link className="pfs-link" href={storeSettingsPage("taxes", UI_LANG).href}>
                                    {T.taxSettings}
                                </Link>
                            ) : null}
                        </div>
                    </EditorCard>

                    <EditorCard id="p-selling" title={T.selling}>
                        <div className="pfp-stack">
                            <div className="pfp-option-help">
                                <label className="pfk-option">
                                    <input type="checkbox" name={P.featured} defaultChecked={product?.featured ?? false} disabled={disabled} />
                                    <span>{T.featured}</span>
                                </label>
                                <p className="pfc-help">{T.featuredHelp}</p>
                            </div>
                            <label className="pfk-option">
                                <input type="checkbox" name={P.quantityLimit} defaultChecked={Boolean(product?.quantityLimit)} disabled={disabled} />
                                <span>{T.quantityLimit}</span>
                            </label>
                            <div className="pfp-qlimit pfp-grid">
                                <Input label={T.quantityMin} name={P.quantityMin} type="number" min={1} max={MAX_QUANTITY} step={1} inputMode="numeric" defaultValue={product?.quantityLimit?.min == null ? "" : String(product.quantityLimit.min)} disabled={disabled} />
                                <Input label={T.quantityMax} name={P.quantityMax} type="number" min={1} max={MAX_QUANTITY} step={1} inputMode="numeric" defaultValue={product?.quantityLimit?.max == null ? "" : String(product.quantityLimit.max)} disabled={disabled} />
                            </div>
                            <div className="pfc-field">
                                <h3 className="pfc-label">{T.related}</h3>
                                <RelatedPicker key={product?.updatedAt ?? "new"} selected={related} exclude={product?.id ?? ""} disabled={disabled} />
                            </div>
                        </div>
                    </EditorCard>

                    <EditorCard id="p-marketing" title={T.marketing}>
                        <SeoCard
                            origin={origin}
                            pattern={settings?.paths.product ?? null}
                            url={product?.url ?? null}
                            name={name}
                            slug={product?.slug ?? ""}
                            seoTitle={product?.seo.title ?? ""}
                            seoDescription={product?.seo.description ?? ""}
                            summary={plain(product?.description ?? "")}
                            disabled={disabled}
                        />
                    </EditorCard>

                    {schema.length ? (
                        <EditorCard id="p-custom" title={T.custom}>
                            <div className="pfp-stack">
                                {schema.map((field) => (
                                    <FieldInput key={field.name} field={field} initial={initialFields} enforceRequired disabled={disabled} mayUpload={mayUpload} />
                                ))}
                            </div>
                        </EditorCard>
                    ) : null}
                </div>
            </ActionForm>
            {children}
        </EditorSheet>
    );
}
