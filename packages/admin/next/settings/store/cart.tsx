/*
 * Ayarlar → Mağaza → Sepet (`/admin/settings/store/cart`): sepet sayfasının atlanması, ödeme adımının stoku ne kadar
 * tuttuğu, "sepete ekle"nin ne gösterdiği ve "alışverişe devam"ın götürdüğü sayfa. Sitenin vitrini bunları
 * `getStorefront`'tan okur. Tek form, tek PATCH (`cart` grubu, ../../../actions/storeSettings.ts `saveStoreCart`).
 */
import type { Metadata } from "next";
import type { StoreSettings } from "@perafly/site";
import { saveStoreCart } from "../../../actions/storeSettings";
import { UI_LANG, texts } from "../../../i18n";
import { ActionForm, Input } from "../../../panel/components/ActionForm";
import { storeLabels } from "../../../panel/lib/storeLabels";
import { storeSettingsPage } from "../../../panel/shell/model";
import { SettingsSection } from "../../../panel/settings/parts";
import { Check, Choice } from "../../../panel/store/settings/Controls";
import { RESERVE_MAX, RESERVE_MIN } from "../../../panel/store/settings/forms";
import { SaveFoot } from "../../../panel/store/settings/parts";
import { StoreSettingsFrame } from "../../../panel/store/settings/StoreSettingsFrame";

const T = texts({
    tr: {
        description: "Müşterinin ürünü sepete eklemesinden ödeme adımına kadar olanlar.",
        page: "Sepet sayfası",
        skipCart: "Sepet sayfasını atla",
        skipCartHint: "Açıksa \"sepete ekle\" müşteriyi doğrudan ödeme adımına götürür.",
        reserve: "Stoku ayırma",
        reserveMinutes: "Ödeme adımında stok ayırma süresi (dakika)",
        reserveHint: "Müşteri ödeme adımına geçince sepetindeki ürünler bu süre boyunca başkasına satılmaz; süre dolunca stok geri döner. 10–120 dakika.",
        confirmation: "Sepete ekleme onayı",
        confirmationLegend: "\"Sepete ekle\"den sonra",
        miniHint: "Eklenen ürünle birlikte küçük bir sepet açılır.",
        buttonHint: "Yalnız sepete giden bir düğme görünür.",
        continue: "Alışverişe devam",
        continuePath: "\"Alışverişe devam\" bağlantısı",
        continueHint: "Sepet ve ödeme adımındaki bağlantının götürdüğü sayfa (ör. /urunler). Boş bırakırsanız ana sayfa.",
    },
    en: {
        description: "What happens from adding a product to the cart until checkout.",
        page: "Cart page",
        skipCart: "Skip the cart page",
        skipCartHint: "When on, \"add to cart\" takes the customer straight to checkout.",
        reserve: "Holding stock",
        reserveMinutes: "Stock hold time at checkout (minutes)",
        reserveHint: "Once the customer reaches checkout, the products in their cart aren't sold to anyone else for this long; then the stock returns. 10–120 minutes.",
        confirmation: "Add to cart confirmation",
        confirmationLegend: "After \"add to cart\"",
        miniHint: "A small cart opens with the added product.",
        buttonHint: "Only a button to the cart appears.",
        continue: "Continue shopping",
        continuePath: "\"Continue shopping\" link",
        continueHint: "The page the link in the cart and at checkout goes to (e.g. /products). Leave empty for the home page.",
    },
});

export const metadata: Metadata = { title: storeSettingsPage("cart", UI_LANG).label };

const FORM = "store-cart";

function CartForm({ cart, mayEdit }: { cart: StoreSettings["cart"]; mayEdit: boolean }) {
    const labels = storeLabels(UI_LANG);
    const disabled = !mayEdit;
    return (
        <ActionForm id={FORM} action={saveStoreCart} className="pft-store-form" track={mayEdit ? JSON.stringify(cart) : undefined}>
            <SettingsSection title={T.page} id="page">
                <Check name="skipCart" label={T.skipCart} hint={T.skipCartHint} defaultChecked={cart.skipCart} disabled={disabled} toggle />
            </SettingsSection>
            <SettingsSection title={T.reserve} id="reserve">
                <div className="pft-form">
                    <Input
                        label={T.reserveMinutes}
                        name="reserveMinutes"
                        type="number"
                        inputMode="numeric"
                        min={RESERVE_MIN}
                        max={RESERVE_MAX}
                        step={1}
                        required
                        defaultValue={String(cart.reserveMinutes)}
                        hint={T.reserveHint}
                        disabled={disabled}
                    />
                </div>
            </SettingsSection>
            <SettingsSection title={T.confirmation} id="confirmation">
                <Choice
                    name="confirmation"
                    legend={T.confirmationLegend}
                    defaultValue={cart.confirmation}
                    disabled={disabled}
                    options={[
                        { value: "mini", label: labels.cartConfirmation.mini, hint: T.miniHint },
                        { value: "button", label: labels.cartConfirmation.button, hint: T.buttonHint },
                    ]}
                />
            </SettingsSection>
            <SettingsSection title={T.continue} id="continue">
                <div className="pft-form">
                    <Input label={T.continuePath} name="continuePath" type="text" autoComplete="off" spellCheck={false} maxLength={512} placeholder="/" defaultValue={cart.continuePath} hint={T.continueHint} disabled={disabled} />
                </div>
            </SettingsSection>
            <SaveFoot mayEdit={mayEdit} />
        </ActionForm>
    );
}

export default function StoreCartSettings() {
    return (
        <StoreSettingsFrame page="cart" description={T.description}>
            {(settings, mayEdit) => <CartForm cart={settings.cart} mayEdit={mayEdit} />}
        </StoreSettingsFrame>
    );
}
