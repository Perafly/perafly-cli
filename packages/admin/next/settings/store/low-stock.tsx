/*
 * Ayarlar → Mağaza → Düşük stok uyarıları (`/admin/settings/store/low-stock`): stoku sınırın altına inen ürün için
 * e-posta uyarısı, sınır ve uyarının gideceği adres. Sınır ürün listesinin "Stoku azalan" süzgecini ve mağazanın ana
 * sayfasındaki sayıyı da belirler. Tek form, tek PATCH (`lowStock` grubu, ../../../actions/storeSettings.ts).
 */
import type { Metadata } from "next";
import type { StoreSettings } from "@perafly/site";
import { saveStoreLowStock } from "../../../actions/storeSettings";
import { UI_LANG, texts } from "../../../i18n";
import { ActionForm, Input } from "../../../panel/components/ActionForm";
import { storeSettingsPage } from "../../../panel/shell/model";
import { SettingsSection } from "../../../panel/settings/parts";
import { Check } from "../../../panel/store/settings/Controls";
import { SaveFoot } from "../../../panel/store/settings/parts";
import { StoreSettingsFrame } from "../../../panel/store/settings/StoreSettingsFrame";

const T = texts({
    tr: {
        description: "Bir ürünün stoku azalınca haber alın.",
        alerts: "Uyarılar",
        enabled: "Uyarı gönder",
        enabledHint: "Bir ürünün ya da seçeneğin stoku sınıra inince e-posta gönderilir.",
        threshold: "Düşük stok sınırı",
        thresholdHint: "Stok bu sayıya ya da altına inince ürün \"stoku azalan\" sayılır.",
        email: "Uyarının gideceği adres",
        emailHint: "Boş bırakırsanız sipariş bildiriminin adresine gider.",
        emailPlaceholder: "stok@ornek.com",
    },
    en: {
        description: "Hear about it when a product is running low.",
        alerts: "Alerts",
        enabled: "Send alerts",
        enabledHint: "An email is sent when a product's or option's stock falls to the threshold.",
        threshold: "Low stock threshold",
        thresholdHint: "A product counts as low on stock when it falls to this number or below.",
        email: "Send alerts to",
        emailHint: "Leave empty to use the order notification address.",
        emailPlaceholder: "stock@example.com",
    },
});

export const metadata: Metadata = { title: storeSettingsPage("low-stock", UI_LANG).label };

const FORM = "store-low-stock";

function LowStockForm({ lowStock, mayEdit }: { lowStock: StoreSettings["lowStock"]; mayEdit: boolean }) {
    const disabled = !mayEdit;
    return (
        <ActionForm id={FORM} action={saveStoreLowStock} className="pft-store-form" track={mayEdit ? JSON.stringify(lowStock) : undefined}>
            <SettingsSection title={T.alerts} id="alerts">
                <div className="pft-form">
                    <Check name="enabled" label={T.enabled} hint={T.enabledHint} defaultChecked={lowStock.enabled} disabled={disabled} toggle />
                    <Input label={T.threshold} name="threshold" type="number" inputMode="numeric" min={1} max={1_000_000} step={1} required defaultValue={String(lowStock.threshold)} hint={T.thresholdHint} disabled={disabled} />
                    <Input label={T.email} name="email" type="email" maxLength={320} autoComplete="off" placeholder={T.emailPlaceholder} defaultValue={lowStock.email ?? ""} hint={T.emailHint} disabled={disabled} />
                </div>
            </SettingsSection>
            <SaveFoot mayEdit={mayEdit} />
        </ActionForm>
    );
}

export default function StoreLowStockSettings() {
    return (
        <StoreSettingsFrame page="low-stock" description={T.description}>
            {(settings, mayEdit) => <LowStockForm lowStock={settings.lowStock} mayEdit={mayEdit} />}
        </StoreSettingsFrame>
    );
}
