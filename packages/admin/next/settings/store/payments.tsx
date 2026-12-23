/*
 * Ayarlar → Mağaza → Ödemeler (`/admin/settings/store/payments`): mağazanın ödeme alıp alamadığı, modu, anahtarın son
 * dört karakteri ve bağlandığı gün. Yalnız okunur: ödeme anahtarını yalnız takım kimliği bağlar (`connectStoreEfespay`
 * Perafly hesabıyla oturum açmış takım üyesinin işidir, site oturumu çağıramaz): Perafly panelinde projenin sayfasındaki
 * "Mağaza" sekmesinden ya da `perafly store payments connect` komutuyla (anahtar standart girdiden okunur). Anahtar bu
 * panelde hiçbir zaman istenmez ve hiçbir yanıtta yoktur (`StoreSettings.payments`).
 */
import type { Metadata } from "next";
import type { StoreSettings } from "@perafly/site";
import { UI_LANG, dateFormat, texts } from "../../../i18n";
import { storeLabels } from "../../../panel/lib/storeLabels";
import { storeSettingsPage } from "../../../panel/shell/model";
import { SettingsSection } from "../../../panel/settings/parts";
import { InfoRow } from "../../../panel/store/settings/parts";
import { StoreSettingsFrame } from "../../../panel/store/settings/StoreSettingsFrame";
import { Link } from "../../../editor/shell/Link";

const T = texts({
    tr: {
        description: "Müşterilerin siparişlerini nasıl ödediği ve paranın nereye geçtiği.",
        provider: "Ödeme sağlayıcısı",
        providerName: "Efespay",
        connected: "Bağlı",
        notConnected: "Bağlı değil",
        connectedText: "Müşteriler siparişlerini güvenli ödeme sayfasında öder; para doğrudan işletmenin ödeme hesabına geçer.",
        notConnectedText: "Mağaza henüz ödeme alamıyor: müşteriler sepeti doldurabilir ama ödemeye geçemez.",
        mode: "Mod",
        testText: "Deneme modunda gerçek para çekilmez; deneme kartlarıyla sipariş verilebilir.",
        liveText: "Canlı modda müşterilerin kartından gerçek ödeme alınır.",
        key: "Anahtar",
        keyEnd: (last4: string) => `•••• ${last4}`,
        connectedAt: "Bağlandığı gün",
        connect: "Bağlamak ya da değiştirmek",
        connectText:
            "Ödeme anahtarı bir sırdır: bu panelde istenmez ve hiçbir yerde gösterilmez. Anahtarı yalnız Perafly hesabıyla oturum açmış bir takım üyesi bağlar; bu yönetim panelinin oturumu bağlayamaz. İki yolu vardır:",
        stepDashboard: "Perafly panelinde projenin sayfasını açın ve \"Mağaza\" sekmesinde ödeme anahtarını bağlayın;",
        stepCli: "ya da komut satırında şu komutu çalıştırın (anahtar standart girdiden okunur):",
        stepAfter: "Bağlandıktan sonra bu sayfa durumu, modu ve anahtarın son dört karakterini gösterir.",
        currency: "Fiyatların para birimi İşletme bilgileri sayfasındadır.",
        currencyLink: "İşletme bilgilerine git",
    },
    en: {
        description: "How customers pay for their orders and where the money goes.",
        provider: "Payment provider",
        providerName: "Efespay",
        connected: "Connected",
        notConnected: "Not connected",
        connectedText: "Customers pay for their orders on a secure payment page; the money goes straight to the business's payment account.",
        notConnectedText: "The store can't take payments yet: customers can fill their cart but can't go on to payment.",
        mode: "Mode",
        testText: "In test mode no real money is charged; orders can be placed with test cards.",
        liveText: "In live mode real payments are taken from customers' cards.",
        key: "Key",
        keyEnd: (last4: string) => `•••• ${last4}`,
        connectedAt: "Connected on",
        connect: "Connecting or changing it",
        connectText:
            "The payment key is a secret: it's never asked for in this panel or shown anywhere. Only a team member signed in with their Perafly account can connect it; this admin panel's session can't. There are two ways:",
        stepDashboard: "open the project's page in the Perafly dashboard and connect the payment key on the \"Store\" tab;",
        stepCli: "or run this command from the command line (the key is read from standard input):",
        stepAfter: "Once it's connected, this page shows the status, the mode and the key's last four characters.",
        currency: "The currency of your prices is on the Business information page.",
        currencyLink: "Go to business information",
    },
});

export const metadata: Metadata = { title: storeSettingsPage("payments", UI_LANG).label };

const DAY = dateFormat({ dateStyle: "medium" });

function PaymentsView({ payments }: { payments: StoreSettings["payments"] }) {
    const labels = storeLabels(UI_LANG);
    const since = payments.connectedAt ? new Date(payments.connectedAt) : null;
    const state = (
        <span className="pfss-state">
            <span className={payments.connected ? "pfss-dot is-on" : "pfss-dot"} aria-hidden="true" />
            {payments.connected ? T.connected : T.notConnected}
        </span>
    );
    return (
        <>
            <SettingsSection title={T.provider} id="provider">
                <ul className="pft-rows">
                    <InfoRow title={T.providerName} text={payments.connected ? T.connectedText : T.notConnectedText} side={state} />
                    {payments.connected && payments.mode ? <InfoRow title={T.mode} text={payments.mode === "test" ? T.testText : T.liveText} side={labels.paymentMode[payments.mode]} /> : null}
                    {payments.connected && payments.keyLast4 ? <InfoRow title={T.key} side={<span className="pft-code">{T.keyEnd(payments.keyLast4)}</span>} /> : null}
                    {payments.connected && since && !Number.isNaN(since.getTime()) ? (
                        <InfoRow title={T.connectedAt} side={<time dateTime={payments.connectedAt ?? undefined}>{DAY.format(since)}</time>} />
                    ) : null}
                </ul>
            </SettingsSection>
            <SettingsSection title={T.connect} id="connect">
                <p className="pft-desc">{T.connectText}</p>
                <ol className="pfss-steps">
                    <li>{T.stepDashboard}</li>
                    <li>
                        {T.stepCli} <code className="pft-code">perafly store payments connect</code>
                    </li>
                </ol>
                <p className="pft-desc">{T.stepAfter}</p>
            </SettingsSection>
            <p className="pft-desc">
                {T.currency} <Link href={`${storeSettingsPage("general", UI_LANG).href}#currency`}>{T.currencyLink}</Link>
            </p>
        </>
    );
}

export default function StorePaymentsSettings() {
    return (
        <StoreSettingsFrame page="payments" description={T.description}>
            {(settings) => <PaymentsView payments={settings.payments} />}
        </StoreSettingsFrame>
    );
}
