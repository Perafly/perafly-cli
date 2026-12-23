/*
 * Ayarlar → Mağaza → İşletme bilgileri (`/admin/settings/store/general`): işletmenin adı ve iletişim bilgileri, para
 * birimi, sipariş bildirimi ve sonraki sipariş numarası, ürün ve kategori sayfalarının yolları, ödemeden dönülen
 * sayfalar. Tek form, tek PATCH: `business`, `currency`, `orderEmail`, `nextOrderNumber` (yalnız değiştiyse), `paths`,
 * `successPath`, `cancelPath` (../../../actions/storeSettings.ts `saveStoreGeneral`).
 *
 * Mağaza ayarları izni olmayan rol alanları kapalı görür; API zaten reddeder.
 */
import type { Metadata } from "next";
import type { StoreSettings } from "@perafly/site";
import { saveStoreGeneral } from "../../../actions/storeSettings";
import { UI_LANG, UI_LOCALE, formatNumber, texts } from "../../../i18n";
import { ActionForm, Input, Select } from "../../../panel/components/ActionForm";
import { STORE_CURRENCIES } from "../../../panel/lib/store";
import { storeSettingsPage } from "../../../panel/shell/model";
import { SettingsSection } from "../../../panel/settings/parts";
import { TextArea } from "../../../panel/store/settings/Controls";
import { SaveFoot } from "../../../panel/store/settings/parts";
import { StoreSettingsFrame } from "../../../panel/store/settings/StoreSettingsFrame";

const T = texts({
    tr: {
        description: "Müşterilerin ve e-postaların gördüğü işletme bilgileri, para birimi, siparişler ve sitedeki mağaza sayfaları.",
        business: "İşletme",
        name: "İşletmenin adı",
        nameHint: "Sipariş e-postalarında ve ödeme sayfasında görünür.",
        email: "İletişim e-postası",
        phone: "Telefon",
        address: "Adres",
        taxId: "Vergi numarası",
        currencyTitle: "Para birimi",
        currency: "Mağazanın para birimi",
        currencyHint: "Bütün fiyatlar bu para birimindedir. Değiştirmek kayıtlı fiyatları çevirmez.",
        orders: "Siparişler",
        orderEmail: "Sipariş bildirimi",
        orderEmailHint: "Yeni siparişler bu adrese bildirilir. Boş bırakırsanız projenin Perafly'daki sahibine gider.",
        orderEmailPlaceholder: "siparis@ornek.com",
        nextNumber: "Sonraki sipariş numarası",
        nextNumberHint: (current: number) => `Şimdi ${formatNumber(current)}. Yalnız artırılabilir: verilmiş bir numara yeniden verilmez.`,
        paths: "Sitedeki sayfalar",
        pathsText: "Mağazanın sayfaları sitenin kodundadır; panel ve e-postalar bağlantıları bu yollarla kurar.",
        product: "Ürün sayfası",
        productHint: "{slug} ürünün kısa adıyla değişir (ör. /urun/{slug}).",
        category: "Kategori sayfası",
        categoryHint: "{slug} kategorinin kısa adıyla değişir (ör. /kategori/{slug}).",
        success: "Ödemeden sonraki sayfa",
        successHint: "Müşteri ödemeden sonra bu sayfaya döner (ör. /siparis).",
        cancel: "Vazgeçince dönülen sayfa",
        cancelHint: "Müşteri ödemeden vazgeçerse bu sayfaya döner (ör. /sepet).",
    },
    en: {
        description: "The business details customers and emails see, the currency, orders and the store's pages on your site.",
        business: "Business",
        name: "Business name",
        nameHint: "Shown in order emails and on the checkout page.",
        email: "Contact email",
        phone: "Phone",
        address: "Address",
        taxId: "Tax number",
        currencyTitle: "Currency",
        currency: "Store currency",
        currencyHint: "All prices are in this currency. Changing it doesn't convert saved prices.",
        orders: "Orders",
        orderEmail: "Order notifications",
        orderEmailHint: "New orders are sent to this address. If it's empty, they go to the project's owner at Perafly.",
        orderEmailPlaceholder: "orders@example.com",
        nextNumber: "Next order number",
        nextNumberHint: (current: number) => `Now ${formatNumber(current)}. It can only go up: a number is never given twice.`,
        paths: "Pages on your site",
        pathsText: "The store's pages live in your site's code; the panel and emails build links with these paths.",
        product: "Product page",
        productHint: "{slug} is replaced with the product's slug (e.g. /product/{slug}).",
        category: "Category page",
        categoryHint: "{slug} is replaced with the category's slug (e.g. /category/{slug}).",
        success: "Page after payment",
        successHint: "After paying, the customer returns to this page (e.g. /order).",
        cancel: "Page if payment is cancelled",
        cancelHint: "If the customer cancels payment, they return to this page (e.g. /cart).",
    },
});

export const metadata: Metadata = { title: storeSettingsPage("general", UI_LANG).label };

const FORM = "store-general";

/** "Türk Lirası (TRY)", "US Dollar (USD)" */
const CURRENCY_NAMES = new Intl.DisplayNames([UI_LOCALE], { type: "currency" });
const currencyName = (code: string): string => `${CURRENCY_NAMES.of(code) ?? code} (${code})`;

function GeneralForm({ settings, mayEdit }: { settings: StoreSettings; mayEdit: boolean }) {
    const values = {
        currency: settings.currency,
        "business.name": settings.business.name ?? "",
        "business.email": settings.business.email ?? "",
        "business.phone": settings.business.phone ?? "",
        "business.address": settings.business.address ?? "",
        "business.taxId": settings.business.taxId ?? "",
        orderEmail: settings.orderEmail ?? "",
        nextOrderNumber: String(settings.nextOrderNumber),
        "paths.product": settings.paths.product,
        "paths.category": settings.paths.category,
        successPath: settings.successPath,
        cancelPath: settings.cancelPath,
    };
    const disabled = !mayEdit;
    const path = { type: "text", autoComplete: "off", spellCheck: false, maxLength: 512, required: true, disabled } as const;
    return (
        <ActionForm id={FORM} action={saveStoreGeneral} className="pft-store-form" track={mayEdit ? JSON.stringify(values) : undefined}>
            <input type="hidden" name="$current" value={settings.nextOrderNumber} />
            <SettingsSection title={T.business} id="business">
                <div className="pft-form">
                    <Input label={T.name} name="business.name" maxLength={200} autoComplete="organization" defaultValue={values["business.name"]} hint={T.nameHint} disabled={disabled} />
                    <div className="pft-form-grid">
                        <Input label={T.email} name="business.email" type="email" maxLength={320} autoComplete="email" defaultValue={values["business.email"]} disabled={disabled} />
                        <Input label={T.phone} name="business.phone" type="tel" maxLength={40} autoComplete="tel" defaultValue={values["business.phone"]} disabled={disabled} />
                    </div>
                    <TextArea label={T.address} name="business.address" maxLength={500} rows={3} autoComplete="street-address" defaultValue={values["business.address"]} disabled={disabled} />
                    <Input label={T.taxId} name="business.taxId" maxLength={40} autoComplete="off" defaultValue={values["business.taxId"]} disabled={disabled} />
                </div>
            </SettingsSection>
            <SettingsSection title={T.currencyTitle} id="currency">
                <div className="pft-form">
                    <Select label={T.currency} name="currency" defaultValue={values.currency} hint={T.currencyHint} disabled={disabled}>
                        {STORE_CURRENCIES.map((code) => (
                            <option key={code} value={code}>
                                {currencyName(code)}
                            </option>
                        ))}
                    </Select>
                </div>
            </SettingsSection>
            <SettingsSection title={T.orders} id="orders">
                <div className="pft-form">
                    <Input label={T.orderEmail} name="orderEmail" type="email" maxLength={320} autoComplete="off" placeholder={T.orderEmailPlaceholder} defaultValue={values.orderEmail} hint={T.orderEmailHint} disabled={disabled} />
                    <Input
                        label={T.nextNumber}
                        name="nextOrderNumber"
                        type="number"
                        inputMode="numeric"
                        min={settings.nextOrderNumber}
                        max={2_000_000_000}
                        step={1}
                        defaultValue={values.nextOrderNumber}
                        hint={T.nextNumberHint(settings.nextOrderNumber)}
                        disabled={disabled}
                    />
                </div>
            </SettingsSection>
            <SettingsSection title={T.paths} id="paths">
                <p className="pft-desc">{T.pathsText}</p>
                <div className="pft-form">
                    <div className="pft-form-grid">
                        <Input label={T.product} name="paths.product" defaultValue={values["paths.product"]} hint={T.productHint} {...path} />
                        <Input label={T.category} name="paths.category" defaultValue={values["paths.category"]} hint={T.categoryHint} {...path} />
                        <Input label={T.success} name="successPath" defaultValue={values.successPath} hint={T.successHint} {...path} />
                        <Input label={T.cancel} name="cancelPath" defaultValue={values.cancelPath} hint={T.cancelHint} {...path} />
                    </div>
                </div>
            </SettingsSection>
            <SaveFoot mayEdit={mayEdit} />
        </ActionForm>
    );
}

export default function StoreGeneralSettings() {
    return (
        <StoreSettingsFrame page="general" description={T.description}>
            {(settings, mayEdit) => <GeneralForm settings={settings} mayEdit={mayEdit} />}
        </StoreSettingsFrame>
    );
}
