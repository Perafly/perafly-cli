import type { Metadata } from "next";
import { refreshSite } from "../../actions/actions";
import { LinkButton } from "../../editor/shell/ui";
import { builderEnabled } from "../../pages/enabled";
import { ActionForm, SubmitButton } from "../../panel/components/ActionForm";
import { requireSession } from "../../panel/lib/session";
import { adminNav } from "../../panel/lib/site";
import { studioUrl } from "../../panel/lib/studio";
import { SETTINGS_HOME, SettingsCards, SettingsColumn, SettingsHead, SettingsSection, singleCards } from "../../panel/settings/parts";

export const metadata: Metadata = { title: "Site durumu" };

/*
 * Sitenin kendisi: adı ve adresi, sayfa düzenleyicisinin açık olup olmadığı, önbelleği tazeleme ve Stüdyo. Altında
 * Ayarlar'da duran tekil koleksiyonların kartları (Ayarlar'ın ana sayfasındakilerin aynısı).
 *
 * Bunların hiçbiri rol istemez: tazeleme yalnız oturum ister (`refreshSite`), Stüdyo kendi oturumunu açar.
 */
export default async function SiteStatusPage() {
    const { session } = await requireSession();
    const nav = await adminNav();
    const singles = singleCards(nav.settings);
    const enabled = builderEnabled();
    return (
        <SettingsColumn>
            <SettingsHead crumbs={[SETTINGS_HOME, { label: "Site durumu" }]} title="Site durumu" description="Sitenin adresi ve panelin onunla nasıl çalıştığı." />
            <SettingsSection title="Site">
                <ul className="pft-rows">
                    <li className="pft-row">
                        <div className="pft-row-main">
                            <p className="pft-row-title">Ad</p>
                        </div>
                        <div className="pft-row-side">{session.project.name}</div>
                    </li>
                    <li className="pft-row">
                        <div className="pft-row-main">
                            <p className="pft-row-title">Adres</p>
                        </div>
                        <div className="pft-row-side">
                            <a href={session.project.url} target="_blank" rel="noopener noreferrer">
                                {session.project.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                                <span className="pfa-sr"> (yeni sekmede açılır)</span>
                            </a>
                        </div>
                    </li>
                    <li className="pft-row">
                        <div className="pft-row-main">
                            <p className="pft-row-title">Sayfa düzenleyicisi</p>
                            <p className="pft-row-text">Sayfa düzenleyicisini sitenin kodu açar ya da kapatır; buradan değiştirilmez.</p>
                        </div>
                        <div className="pft-row-side">{enabled ? "Açık" : "Kapalı"}</div>
                    </li>
                </ul>
            </SettingsSection>
            <SettingsSection title="Araçlar">
                <ul className="pft-rows">
                    <li>
                        <ActionForm action={refreshSite} className="pft-row pft-row-form">
                            <div className="pft-row-main">
                                <p className="pft-row-title">Site güncel görünmüyor mu?</p>
                                <p className="pft-row-text">Kaydettiğiniz değişiklikler siteye birkaç saniye içinde yansır. Yansımadıysa siteyi buradan tazeleyin.</p>
                            </div>
                            <div className="pft-row-side">
                                <SubmitButton className="pfs-btn pfs-btn-outline pfs-btn-upper">Siteyi tazele</SubmitButton>
                            </div>
                        </ActionForm>
                    </li>
                    <li className="pft-row">
                        <div className="pft-row-main">
                            <p className="pft-row-title">Perafly Stüdyo</p>
                            <p className="pft-row-text">Sitenin içeriği ve kullanıcıları Stüdyo&apos;da da yönetilir. Aynı e-posta ve parolayla girersiniz.</p>
                        </div>
                        <div className="pft-row-side">
                            <LinkButton href={studioUrl(session.project.id)} target="_blank" variant="outline" upper trailing="external">
                                Stüdyo&apos;da aç<span className="pfa-sr"> (yeni sekmede açılır)</span>
                            </LinkButton>
                        </div>
                    </li>
                </ul>
            </SettingsSection>
            {singles.length ? (
                <SettingsSection title="Sitenin bilgileri">
                    <SettingsCards cards={singles} />
                </SettingsSection>
            ) : null}
        </SettingsColumn>
    );
}
