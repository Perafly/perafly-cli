import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { canManageUsers, type StoreSettings } from "@perafly/site";
import { saveStoreSettings } from "../../actions/actions";
import { Notice } from "../../editor/shell/ui";
import { UI_LANG, UI_LOCALE, dateFormat, texts } from "../../i18n";
import { ActionForm, Input, Select, SubmitButton } from "../../panel/components/ActionForm";
import { readableCollections } from "../../panel/lib/load";
import { requireSession } from "../../panel/lib/session";
import { STORE_CURRENCIES, hasStore, majorFromMinor } from "../../panel/lib/store";
import { SETTINGS_HOME, SettingsColumn, SettingsHead, SettingsSection } from "../../panel/settings/parts";
import "../../panel/styles/store.css";

const T = texts({
    tr: {
        title: "Mağaza",
        description: "Para birimi, kargo, sipariş bildirimi ve ödeme alma durumu.",
        payments: "Ödeme alma",
        connected: "Bağlı",
        notConnected: "Bağlı değil",
        connectedText: "Müşteriler siparişlerini Efespay'in ödeme sayfasında öder; para doğrudan sitenin hesabına geçer.",
        notConnectedText: "Mağaza henüz ödeme alamıyor: siparişler ödeme sayfasına geçemez.",
        mode: "Mod",
        test: "Test",
        testText: "Test modunda gerçek para çekilmez.",
        live: "Canlı",
        key: "Anahtar",
        keyEnd: (last4: string) => `Son dört karakteri ${last4}`,
        connectedAt: "Bağlandı",
        keyNote: "Ödeme anahtarını sitenin takımı Perafly'dan bağlar; anahtar bu panelde girilmez ve hiçbir yerde gösterilmez. Bağlamak ya da değiştirmek için:",
        readOnly: "Bu ayarları yalnız kullanıcıları ve rolleri yönetebilen kişiler değiştirebilir.",
        prices: "Fiyatlar ve kargo",
        currency: "Para birimi",
        currencyHint: "Bütün ürün fiyatları bu para birimindedir. Değiştirmek kayıtlı fiyatları çevirmez.",
        flat: "Kargo ücreti",
        flatHint: "Her siparişe bir kez eklenir; 0 yazarsanız kargo ücretsizdir.",
        freeAbove: "Ücretsiz kargo sınırı",
        freeAboveHint: "İndirimden sonraki ara toplam bu tutara ulaşınca kargo ücretsizdir. Boş bırakırsanız sınır yoktur.",
        orders: "Siparişler",
        orderEmail: "Sipariş bildirimi",
        orderEmailHint: "Yeni siparişler bu adrese bildirilir. Boş bırakırsanız projenin Perafly'daki sahibine gider.",
        orderEmailPlaceholder: "siparis@ornek.com",
        successPath: "Ödemeden sonraki sayfa",
        successPathHint: "Müşteri ödemeden sonra sitenin bu sayfasına döner. / ile başlar (ör. /siparis).",
        cancelPath: "Vazgeçince dönülen sayfa",
        cancelPathHint: "Müşteri ödemeden vazgeçerse sitenin bu sayfasına döner (ör. /sepet).",
        save: "Kaydet",
    },
    en: {
        title: "Store",
        description: "Currency, shipping, order notifications and payment status.",
        payments: "Payments",
        connected: "Connected",
        notConnected: "Not connected",
        connectedText: "Customers pay for their orders on Efespay's payment page; the money goes straight to the site's account.",
        notConnectedText: "The store can't take payments yet: orders can't go on to payment.",
        mode: "Mode",
        test: "Test",
        testText: "In test mode no real money is charged.",
        live: "Live",
        key: "Key",
        keyEnd: (last4: string) => `Ends in ${last4}`,
        connectedAt: "Connected on",
        keyNote: "Your site's team connects the payment key from Perafly; the key is never entered in this panel or shown anywhere. To connect or change it:",
        readOnly: "Only people who can manage users and roles can change these settings.",
        prices: "Prices and shipping",
        currency: "Currency",
        currencyHint: "All product prices are in this currency. Changing it doesn't convert saved prices.",
        flat: "Shipping fee",
        flatHint: "Added once to every order; enter 0 for free shipping.",
        freeAbove: "Free shipping threshold",
        freeAboveHint: "When the subtotal after discounts reaches this amount, shipping is free. Leave empty for no threshold.",
        orders: "Orders",
        orderEmail: "Order notifications",
        orderEmailHint: "New orders are sent to this address. If it's empty, they go to the project's owner at Perafly.",
        orderEmailPlaceholder: "orders@example.com",
        successPath: "Page after payment",
        successPathHint: "After paying, the customer returns to this page on your site. It starts with / (e.g. /order).",
        cancelPath: "Page if payment is cancelled",
        cancelPathHint: "If the customer cancels payment, they return to this page on your site (e.g. /cart).",
        save: "Save",
    },
});

export const metadata: Metadata = { title: T.title };

const FORM = "store-settings";

/** Para biriminin adı arayüzün dilinde: "Türk Lirası (TRY)", "US Dollar (USD)" */
const CURRENCY_NAMES = new Intl.DisplayNames([UI_LOCALE], { type: "currency" });
const currencyName = (code: string): string => `${CURRENCY_NAMES.of(code) ?? code} (${code})`;

const DAY = dateFormat({ dateStyle: "medium" });

/** Ödeme bağlantısının durumu: yalnız okunur. Anahtar hiçbir yanıtta yoktur; son dört karakteri ve modu vardır */
function Payments({ payments }: { payments: StoreSettings["payments"] }) {
    const since = payments.connectedAt ? new Date(payments.connectedAt) : null;
    return (
        <>
            <ul className="pft-rows">
                <li className="pft-row">
                    <div className="pft-row-main">
                        <p className="pft-row-title">Efespay</p>
                        <p className="pft-row-text">{payments.connected ? T.connectedText : T.notConnectedText}</p>
                    </div>
                    <div className="pft-row-side">
                        <span className="pft-pay-state">
                            <span className={payments.connected ? "pft-pay-dot is-on" : "pft-pay-dot"} aria-hidden="true" />
                            {payments.connected ? T.connected : T.notConnected}
                        </span>
                    </div>
                </li>
                {payments.connected && payments.mode ? (
                    <li className="pft-row">
                        <div className="pft-row-main">
                            <p className="pft-row-title">{T.mode}</p>
                            {payments.mode === "test" ? <p className="pft-row-text">{T.testText}</p> : null}
                        </div>
                        <div className="pft-row-side">{payments.mode === "live" ? T.live : T.test}</div>
                    </li>
                ) : null}
                {payments.connected && payments.keyLast4 ? (
                    <li className="pft-row">
                        <div className="pft-row-main">
                            <p className="pft-row-title">{T.key}</p>
                        </div>
                        <div className="pft-row-side">{T.keyEnd(payments.keyLast4)}</div>
                    </li>
                ) : null}
                {payments.connected && since && !Number.isNaN(since.getTime()) ? (
                    <li className="pft-row">
                        <div className="pft-row-main">
                            <p className="pft-row-title">{T.connectedAt}</p>
                        </div>
                        <div className="pft-row-side">
                            <time dateTime={payments.connectedAt ?? undefined}>{DAY.format(since)}</time>
                        </div>
                    </li>
                ) : null}
            </ul>
            <p className="pft-desc">
                {T.keyNote} <code className="pft-code">perafly store payments connect</code>
            </p>
        </>
    );
}

/*
 * Ayarlar'daki Mağaza (backend docs/API.md §24.2): yalnız mağazası kurulu projede (koleksiyonları şemada; ../../panel/lib
 * /store.ts `hasStore`). Ödeme alma durumu (yalnız okunur: anahtarı takım Perafly'dan bağlar, panelde anahtar girdisi
 * yoktur), para birimi, kargo (ana birimle yazılır, API'ye kuruş gider), sipariş bildirimi ve ödeme dönüş yolları.
 *
 * Ayarları her oturum okur; kaydetmek kullanıcıları ve rolleri yönetebilen rolündür (API de öyle denetler). Öteki
 * rollerde alanlar kapalıdır ve kaydet düğmesi yoktur. Yazabilen rolde form değişiklikleri izler: "Kaydet" yalnız fark
 * varken açıktır, fark varken çıkmak sorulur.
 */
export default async function StoreSettingsPage() {
    const { perafly, session } = await requireSession();
    if (!hasStore(await readableCollections())) notFound();
    const settings = await perafly.store.settings();
    const manages = canManageUsers(session.grants);
    const values = {
        currency: settings.currency,
        shippingFlat: majorFromMinor(settings.shipping.flatMinor, UI_LANG),
        shippingFreeAbove: settings.shipping.freeAboveMinor === null ? "" : majorFromMinor(settings.shipping.freeAboveMinor, UI_LANG),
        orderEmail: settings.orderEmail ?? "",
        successPath: settings.successPath,
        cancelPath: settings.cancelPath,
    };
    const disabled = !manages;

    return (
        <SettingsColumn>
            <SettingsHead crumbs={[SETTINGS_HOME, { label: T.title }]} title={T.title} description={T.description} />
            <SettingsSection title={T.payments}>
                <Payments payments={settings.payments} />
            </SettingsSection>
            <ActionForm id={FORM} action={saveStoreSettings} className="pft-store-form" track={manages ? JSON.stringify(values) : undefined}>
                {disabled ? (
                    <div className="pft-section">
                        <Notice kind="info">{T.readOnly}</Notice>
                    </div>
                ) : null}
                <SettingsSection title={T.prices}>
                    <div className="pft-form">
                        <Select label={T.currency} name="currency" defaultValue={values.currency} hint={T.currencyHint} disabled={disabled}>
                            {STORE_CURRENCIES.map((code) => (
                                <option key={code} value={code}>
                                    {currencyName(code)}
                                </option>
                            ))}
                        </Select>
                        <div className="pft-amount">
                            <Input label={T.flat} name="shippingFlat" type="text" inputMode="decimal" autoComplete="off" placeholder="0" defaultValue={values.shippingFlat} hint={T.flatHint} disabled={disabled} />
                            <Input
                                label={T.freeAbove}
                                name="shippingFreeAbove"
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                defaultValue={values.shippingFreeAbove}
                                hint={T.freeAboveHint}
                                disabled={disabled}
                            />
                        </div>
                    </div>
                </SettingsSection>
                <SettingsSection title={T.orders}>
                    <div className="pft-form">
                        <Input
                            label={T.orderEmail}
                            name="orderEmail"
                            type="email"
                            autoComplete="off"
                            maxLength={320}
                            placeholder={T.orderEmailPlaceholder}
                            defaultValue={values.orderEmail}
                            hint={T.orderEmailHint}
                            disabled={disabled}
                        />
                        <Input label={T.successPath} name="successPath" type="text" autoComplete="off" spellCheck={false} maxLength={512} required defaultValue={values.successPath} hint={T.successPathHint} disabled={disabled} />
                        <Input label={T.cancelPath} name="cancelPath" type="text" autoComplete="off" spellCheck={false} maxLength={512} required defaultValue={values.cancelPath} hint={T.cancelPathHint} disabled={disabled} />
                    </div>
                </SettingsSection>
                {manages ? (
                    <div className="pft-section pft-form-foot">
                        <SubmitButton whenChanged>{T.save}</SubmitButton>
                    </div>
                ) : null}
            </ActionForm>
        </SettingsColumn>
    );
}
