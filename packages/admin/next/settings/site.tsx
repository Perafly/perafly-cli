import type { Metadata } from "next";
import { refreshSite } from "../../actions/actions";
import { texts } from "../../i18n";
import { builderEnabled } from "../../pages/enabled";
import { ActionForm, SubmitButton } from "../../panel/components/ActionForm";
import { requireSession } from "../../panel/lib/session";
import { adminNav } from "../../panel/lib/site";
import { SETTINGS_HOME, SettingsCards, SettingsColumn, SettingsHead, SettingsSection, singleCards } from "../../panel/settings/parts";

const T = texts({
    tr: {
        title: "Site durumu",
        description: "Sitenin adresi ve panelin onunla nasıl çalıştığı.",
        site: "Site",
        name: "Ad",
        address: "Adres",
        newTab: " (yeni sekmede açılır)",
        editor: "Sayfa düzenleyicisi",
        editorText: "Sayfa düzenleyicisini sitenin kodu açar ya da kapatır; buradan değiştirilmez.",
        on: "Açık",
        off: "Kapalı",
        tools: "Araçlar",
        stale: "Site güncel görünmüyor mu?",
        staleText: "Kaydettiğiniz değişiklikler siteye birkaç saniye içinde yansır. Yansımadıysa siteyi buradan tazeleyin.",
        refresh: "Siteyi tazele",
        details: "Sitenin bilgileri",
    },
    en: {
        title: "Site status",
        description: "The site's address and how the panel works with it.",
        site: "Site",
        name: "Name",
        address: "Address",
        newTab: " (opens in a new tab)",
        editor: "Page editor",
        editorText: "The site's code turns the page editor on or off; it can't be changed here.",
        on: "On",
        off: "Off",
        tools: "Tools",
        stale: "Site not showing the latest changes?",
        staleText: "Changes you save reach the site within a few seconds. If they don't, refresh the site here.",
        refresh: "Refresh site",
        details: "Site details",
    },
});

export const metadata: Metadata = { title: T.title };

/*
 * Sitenin kendisi: adı ve adresi, sayfa düzenleyicisinin açık olup olmadığı ve önbelleği tazeleme. Altında
 * Ayarlar'da duran tekil koleksiyonların kartları (Ayarlar'ın ana sayfasındakilerin aynısı).
 *
 * Bunların hiçbiri rol istemez: tazeleme yalnız oturum ister (`refreshSite`).
 */
export default async function SiteStatusPage() {
    const { session } = await requireSession();
    const nav = await adminNav();
    const singles = singleCards(nav.settings);
    const enabled = builderEnabled();
    return (
        <SettingsColumn>
            <SettingsHead crumbs={[SETTINGS_HOME, { label: T.title }]} title={T.title} description={T.description} />
            <SettingsSection title={T.site}>
                <ul className="pft-rows">
                    <li className="pft-row">
                        <div className="pft-row-main">
                            <p className="pft-row-title">{T.name}</p>
                        </div>
                        <div className="pft-row-side">{session.project.name}</div>
                    </li>
                    <li className="pft-row">
                        <div className="pft-row-main">
                            <p className="pft-row-title">{T.address}</p>
                        </div>
                        <div className="pft-row-side">
                            <a href={session.project.url} target="_blank" rel="noopener noreferrer">
                                {session.project.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                                <span className="pfa-sr">{T.newTab}</span>
                            </a>
                        </div>
                    </li>
                    <li className="pft-row">
                        <div className="pft-row-main">
                            <p className="pft-row-title">{T.editor}</p>
                            <p className="pft-row-text">{T.editorText}</p>
                        </div>
                        <div className="pft-row-side">{enabled ? T.on : T.off}</div>
                    </li>
                </ul>
            </SettingsSection>
            <SettingsSection title={T.tools}>
                <ul className="pft-rows">
                    <li>
                        <ActionForm action={refreshSite} className="pft-row pft-row-form">
                            <div className="pft-row-main">
                                <p className="pft-row-title">{T.stale}</p>
                                <p className="pft-row-text">{T.staleText}</p>
                            </div>
                            <div className="pft-row-side">
                                <SubmitButton className="pfs-btn pfs-btn-outline pfs-btn-upper">{T.refresh}</SubmitButton>
                            </div>
                        </ActionForm>
                    </li>
                </ul>
            </SettingsSection>
            {singles.length ? (
                <SettingsSection title={T.details}>
                    <SettingsCards cards={singles} />
                </SettingsSection>
            ) : null}
        </SettingsColumn>
    );
}
