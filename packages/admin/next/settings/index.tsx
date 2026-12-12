import type { Metadata } from "next";
import { canManageUsers } from "@perafly/site";
import { texts } from "../../i18n";
import { readableCollections } from "../../panel/lib/load";
import { requireSession } from "../../panel/lib/session";
import { adminNav } from "../../panel/lib/site";
import { hasStore } from "../../panel/lib/store";
import { SettingsCards, SettingsColumn, SettingsHead, SettingsSection, singleCards } from "../../panel/settings/parts";

const T = texts({
    tr: {
        title: "Ayarlar",
        site: "Web sitesi",
        status: "Site durumu",
        statusText: "Sitenin adresi, sayfa düzenleyicisi ve tazeleme.",
        store: "Mağaza",
        storeSettings: "Mağaza ayarları",
        storeText: "Para birimi, kargo, sipariş bildirimi ve ödeme alma durumu.",
        people: "Kullanıcılar ve izinler",
        users: "Kullanıcılar",
        usersText: "Panele girebilen kişiler ve rolleri.",
        roles: "Roller",
        rolesText: "Her rolün hangi içerikte neler yapabileceği.",
        account: "Hesabım",
        profile: "Profil ve parola",
        profileText: "Adınız ve parolanız.",
    },
    en: {
        title: "Settings",
        site: "Website",
        status: "Site status",
        statusText: "The site's address, the page editor and refreshing.",
        store: "Store",
        storeSettings: "Store settings",
        storeText: "Currency, shipping, order notifications and payment status.",
        people: "Users and permissions",
        users: "Users",
        usersText: "The people who can sign in to the panel, and their roles.",
        roles: "Roles",
        rolesText: "What each role can do in each type of content.",
        account: "My account",
        profile: "Profile and password",
        profileText: "Your name and password.",
    },
});

export const metadata: Metadata = { title: T.title };

/*
 * Ayarlar'ın ana sayfası: her kategori, küçük bir etiket ve kartlarıyla. Geniş pencerede kategoriler solda da durur; dar
 * pencerede sol sütun gizlenir ve kategoriler arasında bu sayfadan gezilir (öbür sayfaların konum satırı buraya döner).
 */
export default async function SettingsHome() {
    const { session } = await requireSession();
    const [nav, collections] = await Promise.all([adminNav(), readableCollections()]);
    return (
        <SettingsColumn>
            <SettingsHead title={T.title} />
            <SettingsSection title={T.site}>
                <SettingsCards cards={[...singleCards(nav.settings), { href: "/admin/settings/site", icon: "globe", name: T.status, description: T.statusText }]} />
            </SettingsSection>
            {hasStore(collections) ? (
                <SettingsSection title={T.store}>
                    <SettingsCards cards={[{ href: "/admin/settings/store", icon: "card", name: T.storeSettings, description: T.storeText }]} />
                </SettingsSection>
            ) : null}
            {canManageUsers(session.grants) ? (
                <SettingsSection title={T.people}>
                    <SettingsCards
                        cards={[
                            { href: "/admin/settings/users", icon: "users", name: T.users, description: T.usersText },
                            { href: "/admin/settings/roles", icon: "lock", name: T.roles, description: T.rolesText },
                        ]}
                    />
                </SettingsSection>
            ) : null}
            <SettingsSection title={T.account}>
                <SettingsCards cards={[{ href: "/admin/settings/account", icon: "user", name: T.profile, description: T.profileText }]} />
            </SettingsSection>
        </SettingsColumn>
    );
}
