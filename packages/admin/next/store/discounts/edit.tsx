/*
 * Bir indirimin düzenleyicisi (`/admin/store/discounts/[discount]`): ../../../panel/store/discounts/DiscountEditor.tsx
 * kartları, baş satırda sil ve kaydet. Rol yalnız okuyabiliyorsa form kapalıdır, düğmeler görünmez ("Kapat").
 * Yeni kaydedilen indirim buraya `?created=1` ile gelir: üstte kaydedildiği söylenir.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isPeraflyError, type StoreDiscount } from "@perafly/site";
import { deleteDiscount } from "../../../actions/storeDiscounts";
import { Notice } from "../../../editor/shell/ui";
import { UI_LANG, texts } from "../../../i18n";
import { ActionForm, SubmitButton } from "../../../panel/components/ActionForm";
import { ConfirmIconSubmit } from "../../../panel/components/ConfirmSubmit";
import { EditorSheet } from "../../../panel/components/EditorSheet";
import { AnchorNav } from "../../../panel/content/AnchorNav";
import { requireSession } from "../../../panel/lib/session";
import { storeAllows } from "../../../panel/lib/store";
import { storeAccess } from "../../../panel/lib/storeAccess";
import { labelOf, storeLabels } from "../../../panel/lib/storeLabels";
import { STORE_HREF } from "../../../panel/shell/model";
import { DiscountEditor, discountAnchors, discountValueText } from "../../../panel/store/discounts/DiscountEditor";
import { loadCategories, loadProducts, storeCurrency } from "../../../panel/store/discounts/load";
import { StoreNoAccess, storeErrorState } from "../../../panel/store/StoreStates";

const T = texts({
    tr: {
        discount: "İndirim",
        delete: "İndirimi sil",
        deleteQuestion: (name: string) => `"${name}" silinsin mi? Bu indirimi kullanan siparişlerin tutarları değişmez. Bu geri alınamaz.`,
        save: "Kaydet",
        cards: "İndirimin bölümleri",
        created: "İndirim oluşturuldu.",
        unknownProduct: "Bulunamayan ürün",
    },
    en: {
        discount: "Discount",
        delete: "Delete discount",
        deleteQuestion: (name: string) => `Delete "${name}"? Orders that used it keep their totals. This can't be undone.`,
        save: "Save",
        cards: "Discount sections",
        created: "Discount created.",
        unknownProduct: "Product not found",
    },
});

type Props = { params: Promise<{ discount: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const FORM = "discount-form";
const DELETE_FORM = "delete-discount";

const load = async (id: string): Promise<StoreDiscount> => {
    const { perafly } = await requireSession();
    try {
        return await perafly.store.admin.discounts.get(id);
    } catch (error) {
        if (isPeraflyError(error) && (error.status === 404 || error.status === 400)) notFound();
        throw error;
    }
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    if (!storeAllows(await storeAccess(), "discounts")) return { title: T.discount };
    try {
        return { title: (await load((await params).discount)).name };
    } catch (error) {
        if (isPeraflyError(error)) return { title: T.discount };
        throw error;
    }
}

export default async function DiscountEditorPage({ params, searchParams }: Props) {
    const access = await storeAccess();
    if (!storeAllows(access, "discounts")) return <StoreNoAccess area="discounts" />;
    const { perafly } = await requireSession();
    const currency = await storeCurrency();
    let discount: StoreDiscount;
    let categories: Awaited<ReturnType<typeof loadCategories>>;
    let products: Awaited<ReturnType<typeof loadProducts>>;
    try {
        discount = await load((await params).discount);
        [categories, products] = await Promise.all([loadCategories(perafly), loadProducts(perafly, discount.scope.productIds ?? [], currency, T.unknownProduct)]);
    } catch (error) {
        const shown = storeErrorState(error, STORE_HREF.discounts, "discounts");
        if (shown) return shown;
        throw error;
    }
    const labels = storeLabels(UI_LANG);
    const mayWrite = storeAllows(access, "discounts", "write");
    const created = (await searchParams).created === "1";
    const subtitle = `${discount.automatic ? labels.automatic : (discount.code ?? "")} · ${labelOf(labels.discountKind, discount.kind)}${discount.kind === "free_shipping" ? "" : ` ${discountValueText(discount, currency)}`}`;
    return (
        <EditorSheet
            label={`${T.discount}: ${discount.name}`}
            title={discount.name}
            subtitle={subtitle}
            closeHref={STORE_HREF.discounts}
            readOnly={!mayWrite}
            aside={<AnchorNav anchors={discountAnchors()} label={T.cards} />}
            actions={
                mayWrite ? (
                    <>
                        <ConfirmIconSubmit form={DELETE_FORM} icon="trash" label={T.delete} message={T.deleteQuestion(discount.name)} />
                        <SubmitButton form={FORM} whenChanged>
                            {T.save}
                        </SubmitButton>
                    </>
                ) : null
            }
        >
            {mayWrite ? (
                <ActionForm id={DELETE_FORM} action={deleteDiscount}>
                    <input type="hidden" name="discount" value={discount.id} />
                    <input type="hidden" name="then" value="list" />
                </ActionForm>
            ) : null}
            {created ? (
                <div className="pfc-form-msg">
                    <Notice kind="ok">{T.created}</Notice>
                </div>
            ) : null}
            <DiscountEditor formId={FORM} discount={discount} currency={currency} products={products} categories={categories} readOnly={!mayWrite} />
        </EditorSheet>
    );
}
