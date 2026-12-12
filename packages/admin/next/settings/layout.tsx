import type { Metadata } from "next";
import type { ReactNode } from "react";
import { canManageUsers } from "@perafly/site";
import { IconLink } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import { Categories } from "../../panel/settings/Categories";
import { CloseOnEscape } from "../../panel/settings/CloseOnEscape";
import { readableCollections } from "../../panel/lib/load";
import { requireSession } from "../../panel/lib/session";
import { hasStore } from "../../panel/lib/store";
import { tolerate } from "../../panel/shell/data";
import { Sheet } from "../../panel/shell/Sheet";
import "../../panel/styles/settings.css";

const T = texts({
    tr: { settings: "Ayarlar", close: "Ayarları kapat" },
    en: { settings: "Settings", close: "Close settings" },
});

export const metadata: Metadata = { title: { default: T.settings, template: `%s · ${T.settings}` } };

/*
 * Ayarlar: panelin üstüne açılan tam ekran sayfa (../../panel/shell/Sheet.tsx, `settings` yerleşimi). Başta "Ayarlar" ve
 * kapat (Escape de kapatır), solda kategoriler, ortada sayfanın kendisi. Kategoriler başvuru panelin kategorileridir,
 * bizde dört tane: Web sitesi, Mağaza (yalnız mağazası kurulu projede), Kullanıcılar ve izinler (yalnız kullanıcıları ve
 * rolleri yönetebilene), Hesabım.
 *
 * Düzen her gezinmede yeniden çizilmez: neyin gösterileceğine burada, neye erişileceğine her sayfa kendisi karar verir
 * (her biri `requireSession()` çağırır, "Kullanıcılar ve izinler"in sayfaları yetkiyi ayrıca denetler).
 */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
    const { session } = await requireSession();
    const store = hasStore(await tolerate(readableCollections(), []));
    return (
        <Sheet
            label={T.settings}
            layout="settings"
            head={
                <div className="pft-head">
                    <p className="pft-head-title">{T.settings}</p>
                    <IconLink href="/admin" icon="close" label={T.close} />
                    <CloseOnEscape href="/admin" />
                </div>
            }
            aside={<Categories manages={canManageUsers(session.grants)} store={store} />}
        >
            {children}
        </Sheet>
    );
}
