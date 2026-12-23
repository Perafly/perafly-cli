/*
 * Ayarlar → Mağaza'nın alt sayfalarının çerçevesi (../../../next/settings/store/*): konum satırı (Ayarlar › Mağaza ›
 * sayfa), başlık, açıklama ve mağazanın durumu. Mağaza kurulu değilse, eski mağaza aktarılıyorsa ya da rol ayarları
 * okuyamıyorsa o durum gösterilir; kuruluysa `children` ayarlarla çağrılır. `mayEdit`: rolün mağaza ayarları izni
 * (yoksa sayfa salt okunur gösterilir; API zaten reddeder).
 *
 *   <StoreSettingsFrame page="shipping" description={T.description}>
 *       {(settings, mayEdit) => <ShippingForm settings={settings} disabled={!mayEdit} />}
 *   </StoreSettingsFrame>
 */
import type { ReactNode } from "react";
import type { StoreSettings } from "@perafly/site";
import { UI_LANG, texts } from "../../../i18n";
import { storeAccess, storeState } from "../../lib/storeAccess";
import { STORE_HREF, storeSettingsPage, type StoreSettingsPage } from "../../shell/model";
import { SETTINGS_HOME, SettingsColumn, SettingsHead } from "../../settings/parts";
import { StoreImporting, StoreNoAccess, StoreNotSetUp } from "../StoreStates";

const T = texts({
    tr: { store: "Mağaza", readOnly: "Bu ayarları yalnız mağaza ayarları izni olan kişiler değiştirebilir." },
    en: { store: "Store", readOnly: "Only people with the store settings permission can change these settings." },
});

/** Mağaza ayarları hubının konum halkası */
export const STORE_SETTINGS_CRUMB = { label: T.store, href: STORE_HREF.settings };

export async function StoreSettingsFrame({ page, description, children }: { page: StoreSettingsPage; description?: ReactNode; children: (settings: StoreSettings, mayEdit: boolean) => ReactNode }) {
    const access = await storeAccess();
    if (!access.any) return <StoreNoAccess area="settings" />;
    const { label, href } = storeSettingsPage(page, UI_LANG);
    const head = <SettingsHead title={label} crumbs={[SETTINGS_HOME, STORE_SETTINGS_CRUMB, { label }]} description={description} />;
    const state = await storeState();
    let body: ReactNode;
    if (state.kind === "ready") body = children(state.settings, access.settings);
    else if (state.kind === "not_set_up") body = <StoreNotSetUp />;
    else if (state.kind === "importing") body = <StoreImporting retryAfterSeconds={state.retryAfterSeconds} href={href} />;
    else return <StoreNoAccess area="settings" />;
    return (
        <SettingsColumn>
            {head}
            {state.kind === "ready" && !access.settings ? <p className="pft-desc">{T.readOnly}</p> : null}
            {body}
        </SettingsColumn>
    );
}
