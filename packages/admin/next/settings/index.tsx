import type { Metadata } from "next";
import { canManageUsers } from "@perafly/site";
import { texts } from "../../i18n";
import { requireSession } from "../../panel/lib/session";
import { adminNav } from "../../panel/lib/site";
import { storeAccessFromGrants } from "../../panel/lib/storeAccess";
import { STORE_HREF } from "../../panel/shell/model";
import { SettingsCards, SettingsColumn, SettingsHead, SettingsSection, singleCards } from "../../panel/settings/parts";

const T = texts({
    tr: {
        title: "Ayarlar",
        site: "Web sitesi",
        status: "Site durumu",
        statusText: "Sitenin adresi, sayfa düzenleyicisi ve tazeleme.",
        store: "Mağaza",
        storeSettings: "Mağaza ayarları",
        storeText: "İşletme bilgileri, ödemeler, ödeme adımı, gönderim, vergiler, sepet ve stok uyarıları.",
        extensions: "Uzantılar",
        extensionsName: "Uzantılar",
        extensionsText: "Mağazaya ve siteye bağlanan araçlar: ürün akışı, olay bildirimleri, sipariş raporu.",
        assistant: "Yapay zekâ asistanı",
        assistantText: "Kendi yapay zekâ asistanınızı siteye bağlayın; bağlı asistanları görün ve kaldırın.",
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
        storeText: "Business details, payments, checkout, shipping, taxes, cart and stock alerts.",
        extensions: "Extensions",
        extensionsName: "Extensions",
        extensionsText: "Tools that connect to your store and site: product feed, event notifications, order report.",
        assistant: "AI assistant",
        assistantText: "Connect your own AI assistant to the site; see and remove connected assistants.",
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
    const nav = await adminNav();
    return (
        <SettingsColumn>
            <SettingsHead title={T.title} />
            <SettingsSection title={T.site}>
                <SettingsCards cards={[...singleCards(nav.settings), { href: "/admin/settings/site", icon: "globe", name: T.status, description: T.statusText }]} />
            </SettingsSection>
            {storeAccessFromGrants(session.grants).any ? (
                <SettingsSection title={T.store}>
                    <SettingsCards cards={[{ href: STORE_HREF.settings, icon: "card", name: T.storeSettings, description: T.storeText }]} />
                </SettingsSection>
            ) : null}
            <SettingsSection title={T.extensions}>
                <SettingsCards
                    cards={[
                        { href: STORE_HREF.extensions, icon: "layers", name: T.extensionsName, description: T.extensionsText },
                        { href: STORE_HREF.assistant, icon: "sparkle", name: T.assistant, description: T.assistantText },
                    ]}
                />
            </SettingsSection>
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
