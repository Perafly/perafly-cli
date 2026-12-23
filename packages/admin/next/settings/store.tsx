/*
 * Ayarlar → Mağaza (`/admin/settings/store`): mağaza ayarlarının dağıtım sayfası. Her ayar grubu kendi sayfasındadır
 * (../../panel/shell/model.ts `STORE_SETTINGS_PAGES`); bu sayfa onlara kart olarak götürür. Kartların sırası başvuru
 * panelin "Satış" listesidir, bu sürümün sözleşmesinde karşılığı olanlarla: işletme bilgileri, ödemeler, düşük stok
 * uyarıları, sepet, ödeme adımı, vergiler, gönderim, teslim alma (gönderim sayfasının bölümü); sonda ürün alanları.
 * Ödemeler ve teslim alma kartı durumunu da söyler.
 *
 * Mağazada herhangi bir izni olan rol görür (../../panel/lib/storeAccess.ts); ayarları değiştirmek mağaza ayarları
 * iznidir, buna API karar verir. Mağaza kurulu değilse kurulum mağazanın ana sayfasındadır.
 */
import type { Metadata } from "next";
import type { IconName } from "../../editor/icons";
import { UI_LANG, texts } from "../../i18n";
import { storeAccess, storeState } from "../../panel/lib/storeAccess";
import { STORE_HREF, storeSettingsPage, type StoreSettingsPage } from "../../panel/shell/model";
import { SETTINGS_HOME, SettingsCards, SettingsColumn, SettingsHead, SettingsSection, type CardEntry } from "../../panel/settings/parts";
import { StoreImporting, StoreNoAccess, StoreNotSetUp } from "../../panel/store/StoreStates";

const T = texts({
    tr: {
        title: "Mağaza",
        description: "Mağazanızın işletme bilgileri, ödemeleri, sepeti, ödeme adımı, vergileri ve gönderimi.",
        selling: "Satış",
        text: {
            general: "Ad, iletişim bilgileri, para birimi, siparişler ve sitedeki mağaza sayfaları.",
            payments: "Ödeme alma durumu ve modu.",
            "low-stock": "Stoku azalan ürünler için uyarı ve sınır.",
            cart: "Sepet sayfası, stok ayırma ve sepete ekleme onayı.",
            checkout: "En düşük tutar, müşteriden istenen ek alanlar ve mağaza politikaları.",
            taxes: "Fiyatlara dahil ya da eklenen vergi ve oranlar.",
            shipping: "Gönderim seçenekleri ve ücretleri.",
            "product-fields": "Bütün ürünlerde doldurulan ek alanlar.",
        },
        paymentsOn: (mode: string | null): string => (mode === "test" ? "Bağlı, deneme modunda: gerçek para çekilmez." : "Bağlı: mağaza ödeme alabiliyor."),
        paymentsOff: "Bağlı değil: siparişler ödemeye geçemez.",
        pickup: "Teslim alma",
        pickupOn: (name: string | null): string => (name ? `Açık: ${name}.` : "Açık: müşteri siparişini kendisi alabilir."),
        pickupOff: "Kapalı: siparişler yalnız gönderimle ulaşır.",
    },
    en: {
        title: "Store",
        description: "Your store's business details, payments, cart, checkout, taxes and shipping.",
        selling: "Selling",
        text: {
            general: "Name, contact details, currency, orders and the store's pages on your site.",
            payments: "Whether the store takes payments, and in which mode.",
            "low-stock": "Alerts and the threshold for products running low.",
            cart: "The cart page, holding stock and the add to cart confirmation.",
            checkout: "A minimum amount, extra fields customers fill in and store policies.",
            taxes: "Tax included in or added to prices, and rates.",
            shipping: "Shipping options and their rates.",
            "product-fields": "Extra fields filled in on every product.",
        },
        paymentsOn: (mode: string | null): string => (mode === "test" ? "Connected, in test mode: no real money is charged." : "Connected: the store can take payments."),
        paymentsOff: "Not connected: orders can't go on to payment.",
        pickup: "Pickup",
        pickupOn: (name: string | null): string => (name ? `On: ${name}.` : "On: customers can collect their order."),
        pickupOff: "Off: orders arrive by shipping only.",
    },
});

export const metadata: Metadata = { title: T.title };

const ICON: Record<StoreSettingsPage, IconName> = {
    general: "info",
    payments: "card",
    checkout: "list",
    shipping: "map",
    taxes: "hash",
    cart: "layers",
    "low-stock": "warn",
    "product-fields": "sliders",
};

const ORDER: readonly (StoreSettingsPage | "pickup")[] = ["general", "payments", "low-stock", "cart", "checkout", "taxes", "shipping", "pickup", "product-fields"];

export default async function StoreSettingsHub() {
    const access = await storeAccess();
    if (!access.any) return <StoreNoAccess area="settings" />;
    const state = await storeState();
    if (state.kind === "forbidden") return <StoreNoAccess area="settings" />;
    const head = <SettingsHead crumbs={[SETTINGS_HOME, { label: T.title }]} title={T.title} description={T.description} />;
    if (state.kind !== "ready") {
        return (
            <SettingsColumn>
                {head}
                {state.kind === "not_set_up" ? <StoreNotSetUp /> : <StoreImporting retryAfterSeconds={state.retryAfterSeconds} href={STORE_HREF.settings} />}
            </SettingsColumn>
        );
    }
    const { payments, pickup } = state.settings;
    const card = (page: StoreSettingsPage | "pickup"): CardEntry => {
        if (page === "pickup") {
            return { href: `${storeSettingsPage("shipping", UI_LANG).href}#pickup`, icon: "home", name: T.pickup, description: pickup.enabled ? T.pickupOn(pickup.name) : T.pickupOff };
        }
        const { label, href } = storeSettingsPage(page, UI_LANG);
        const description = page === "payments" ? (payments.connected ? T.paymentsOn(payments.mode) : T.paymentsOff) : T.text[page];
        return { href, icon: ICON[page], name: label, description };
    };
    return (
        <SettingsColumn>
            {head}
            <SettingsSection title={T.selling}>
                <SettingsCards cards={ORDER.map(card)} />
            </SettingsSection>
        </SettingsColumn>
    );
}
