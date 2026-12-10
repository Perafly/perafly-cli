import type { Metadata } from "next";
import { canManageUsers } from "@perafly/site";
import { requireSession } from "../../panel/lib/session";
import { adminNav } from "../../panel/lib/site";
import { SettingsCards, SettingsColumn, SettingsHead, SettingsSection, singleCards } from "../../panel/settings/parts";

export const metadata: Metadata = { title: "Ayarlar" };

/*
 * Ayarlar'ın ana sayfası: her kategori, küçük bir etiket ve kartlarıyla. Geniş pencerede kategoriler solda da durur; dar
 * pencerede sol sütun gizlenir ve kategoriler arasında bu sayfadan gezilir (öbür sayfaların konum satırı buraya döner).
 */
export default async function SettingsHome() {
    const { session } = await requireSession();
    const nav = await adminNav();
    return (
        <SettingsColumn>
            <SettingsHead title="Ayarlar" />
            <SettingsSection title="Web sitesi">
                <SettingsCards
                    cards={[
                        ...singleCards(nav.settings),
                        { href: "/admin/settings/site", icon: "globe", name: "Site durumu", description: "Sitenin adresi, sayfa düzenleyicisi ve tazeleme." },
                    ]}
                />
            </SettingsSection>
            {canManageUsers(session.grants) ? (
                <SettingsSection title="Kullanıcılar ve izinler">
                    <SettingsCards
                        cards={[
                            { href: "/admin/settings/users", icon: "users", name: "Kullanıcılar", description: "Panele girebilen kişiler ve rolleri." },
                            { href: "/admin/settings/roles", icon: "lock", name: "Roller", description: "Her rolün hangi içerikte neler yapabileceği." },
                        ]}
                    />
                </SettingsSection>
            ) : null}
            <SettingsSection title="Hesabım">
                <SettingsCards cards={[{ href: "/admin/settings/account", icon: "user", name: "Profil ve parola", description: "Adınız ve parolanız." }]} />
            </SettingsSection>
        </SettingsColumn>
    );
}
