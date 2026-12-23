/*
 * Ürünün sayfasındaki stok paneli (`?stock=<varyant>`, ../../../next/store/products/edit.tsx): bir varyantın stoku
 * eklenir ya da çıkarılır, yeni değer yazılır ya da takip kapatılıp açılır. İşlem
 * ../../../actions/storeProducts.ts `adjustProductStock`'tur; yeni değer sayfanın çizildiği andaki değer beklenerek
 * yazılır (`expected`): arada bir sipariş stoku değiştirdiyse API reddeder, panel yeni değerle yeniden çizilir.
 * Ekleme ve çıkarma (`delta`) beklenen değer istemez: siparişlerle yarışmaz.
 */
import type { StoreProduct, StoreVariant } from "@perafly/site";
import { adjustProductStock } from "../../../actions/storeProducts";
import { formatNumber, texts } from "../../../i18n";
import { ActionForm, Input, SubmitButton } from "../../components/ActionForm";
import { SideSheet } from "../../components/EditorSheet";
import { storeItemHref } from "../../shell/model";
import "./products.css";

const T = texts({
    tr: {
        title: "Stoku düzenle",
        current: "Şimdiki stok",
        unlimited: "Sınırsız (takip edilmiyor)",
        mode: "Ne yapılsın?",
        delta: "Ekle ya da çıkar",
        deltaHelp: "Örneğin 5 ya da -2. Bu arada gelen siparişlerle çakışmaz.",
        deltaInput: "Adet",
        set: "Yeni değer yaz",
        setInput: "Yeni stok",
        untrack: "Stok takibini kapat (sınırsız)",
        track: "Stok takibini aç",
        trackInput: "Başlangıç stoku",
        reason: "Not (isteğe bağlı)",
        reasonHelp: "Stok geçmişinde görünür: sayım, iade, hasar…",
        save: "Stoku kaydet",
    },
    en: {
        title: "Edit stock",
        current: "Current stock",
        unlimited: "Unlimited (not tracked)",
        mode: "What should change?",
        delta: "Add or remove",
        deltaHelp: "For example 5 or -2. Doesn't clash with orders that come in meanwhile.",
        deltaInput: "Quantity",
        set: "Set a new value",
        setInput: "New stock",
        untrack: "Stop tracking stock (unlimited)",
        track: "Track stock",
        trackInput: "Starting stock",
        reason: "Note (optional)",
        reasonHelp: "Shown in the stock history: count, return, damage…",
        save: "Save stock",
    },
});

const FORM = "product-stock";

export const variantLabel = (product: Pick<StoreProduct, "name" | "optionNames">, variant: StoreVariant): string =>
    product.optionNames.length ? `${product.name}: ${product.optionNames.map((name) => variant.options[name] ?? "").join(" / ")}` : product.name;

export function StockSheet({ product, variant }: { product: StoreProduct; variant: StoreVariant }) {
    const href = storeItemHref("product", product.id);
    const tracked = variant.stock !== null;
    return (
        <SideSheet
            title={`${T.title}: ${variantLabel(product, variant)}`}
            closeHref={href}
            footer={
                <SubmitButton form={FORM} upper={false}>
                    {T.save}
                </SubmitButton>
            }
        >
            <ActionForm id={FORM} action={adjustProductStock} className="pfp-stack pfp-stock-form">
                <input type="hidden" name="product" value={product.id} />
                <input type="hidden" name="variant" value={variant.id} />
                <input type="hidden" name="expected" value={tracked ? String(variant.stock) : ""} />
                <p className="pfp-cell">
                    <span className="pfc-label">{T.current}</span>
                    <strong>{tracked ? formatNumber(variant.stock as number) : T.unlimited}</strong>
                </p>
                {tracked ? (
                    <fieldset className="pfp-stack">
                        <legend className="pfc-label">{T.mode}</legend>
                        <label className="pfk-option">
                            <input type="radio" name="mode" value="delta" defaultChecked />
                            <span>{T.delta}</span>
                        </label>
                        <div className="pfp-mode-delta">
                            <Input label={T.deltaInput} name="delta" type="number" step={1} inputMode="numeric" hint={T.deltaHelp} />
                        </div>
                        <label className="pfk-option">
                            <input type="radio" name="mode" value="set" />
                            <span>{T.set}</span>
                        </label>
                        <div className="pfp-mode-set">
                            <Input label={T.setInput} name="set" type="number" min={0} step={1} inputMode="numeric" defaultValue={String(variant.stock)} />
                        </div>
                        <label className="pfk-option">
                            <input type="radio" name="mode" value="untrack" />
                            <span>{T.untrack}</span>
                        </label>
                    </fieldset>
                ) : (
                    <>
                        <input type="hidden" name="mode" value="track" />
                        <p className="pfc-label">{T.track}</p>
                        <Input label={T.trackInput} name="set" type="number" min={0} step={1} inputMode="numeric" defaultValue="0" required />
                    </>
                )}
                <Input label={T.reason} name="reason" maxLength={200} hint={T.reasonHelp} />
            </ActionForm>
        </SideSheet>
    );
}
