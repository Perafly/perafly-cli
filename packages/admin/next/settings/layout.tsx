import type { Metadata } from "next";
import type { ReactNode } from "react";
import { canManageUsers } from "@perafly/site";
import { IconLink } from "../../editor/shell/ui";
import { Categories } from "../../panel/settings/Categories";
import { CloseOnEscape } from "../../panel/settings/CloseOnEscape";
import { requireSession } from "../../panel/lib/session";
import { Sheet } from "../../panel/shell/Sheet";
import "../../panel/styles/settings.css";

export const metadata: Metadata = { title: { default: "Ayarlar", template: "%s · Ayarlar" } };

/*
 * Ayarlar: panelin üstüne açılan tam ekran sayfa (../../panel/shell/Sheet.tsx, `settings` yerleşimi). Başta "Ayarlar" ve
 * kapat (Escape de kapatır), solda kategoriler, ortada sayfanın kendisi. Kategoriler başvuru panelin kategorileridir,
 * bizde üç tane: Web sitesi, Kullanıcılar ve izinler (yalnız kullanıcıları ve rolleri yönetebilene), Hesabım.
 *
 * Düzen her gezinmede yeniden çizilmez: neyin gösterileceğine burada, neye erişileceğine her sayfa kendisi karar verir
 * (her biri `requireSession()` çağırır, "Kullanıcılar ve izinler"in sayfaları yetkiyi ayrıca denetler).
 */
export default async function SettingsLayout({ children }: { children: ReactNode }) {
    const { session } = await requireSession();
    return (
        <Sheet
            label="Ayarlar"
            layout="settings"
            head={
                <div className="pft-head">
                    <p className="pft-head-title">Ayarlar</p>
                    <IconLink href="/admin" icon="close" label="Ayarları kapat" />
                    <CloseOnEscape href="/admin" />
                </div>
            }
            aside={<Categories manages={canManageUsers(session.grants)} />}
        >
            {children}
        </Sheet>
    );
}
