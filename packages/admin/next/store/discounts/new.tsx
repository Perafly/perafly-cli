/*
 * Yeni indirim (`/admin/store/discounts/new`): indirim düzenleyicisinin boş hâli (../../../panel/store/discounts/
 * DiscountEditor.tsx). Varsayılanlar: kodla, yüzde, bütün sipariş, açık. Kaydedilince indirimin düzenleyicisi açılır.
 */
import type { Metadata } from "next";
import { texts } from "../../../i18n";
import { SubmitButton } from "../../../panel/components/ActionForm";
import { EditorSheet } from "../../../panel/components/EditorSheet";
import { AnchorNav } from "../../../panel/content/AnchorNav";
import { requireSession } from "../../../panel/lib/session";
import { storeAllows } from "../../../panel/lib/store";
import { storeAccess, storeSummary } from "../../../panel/lib/storeAccess";
import { STORE_HREF } from "../../../panel/shell/model";
import { DiscountEditor, discountAnchors } from "../../../panel/store/discounts/DiscountEditor";
import { loadCategories, storeCurrency } from "../../../panel/store/discounts/load";
import { StoreNoAccess, StoreNotSetUp, storeErrorState } from "../../../panel/store/StoreStates";

const T = texts({
    tr: { title: "Yeni indirim", save: "Kaydet", cards: "İndirimin bölümleri" },
    en: { title: "New discount", save: "Save", cards: "Discount sections" },
});

export const metadata: Metadata = { title: T.title };

const FORM = "discount-form";

export default async function NewDiscount() {
    const access = await storeAccess();
    if (!storeAllows(access, "discounts", "write")) return <StoreNoAccess area="discounts" />;
    const summary = await storeSummary();
    if (summary && !summary.setUp) return <StoreNotSetUp />;
    const { perafly } = await requireSession();
    let categories: Awaited<ReturnType<typeof loadCategories>>;
    try {
        categories = await loadCategories(perafly);
    } catch (error) {
        const shown = storeErrorState(error, STORE_HREF.newDiscount, "discounts");
        if (shown) return shown;
        throw error;
    }
    const currency = await storeCurrency();
    return (
        <EditorSheet
            label={T.title}
            title={T.title}
            closeHref={STORE_HREF.discounts}
            aside={<AnchorNav anchors={discountAnchors()} label={T.cards} />}
            actions={
                <SubmitButton form={FORM} whenChanged>
                    {T.save}
                </SubmitButton>
            }
        >
            <DiscountEditor formId={FORM} discount={null} currency={currency} products={[]} categories={categories} readOnly={false} />
        </EditorSheet>
    );
}
