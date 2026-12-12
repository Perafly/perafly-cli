"use client";

/*
 * Ayarlar'ın sol sütunu: kategoriler. Hangisinin geçerli olduğunu adres söyler; düzen her gezinmede yeniden çizilmediği
 * için bu küçük istemci bileşeni adresi kendisi okur. Geçerli kategori siyah ve altı çizilidir; yardımcı teknolojiye
 * `aria-current` söyler: tam o sayfada "page", kategorinin bir alt sayfasında (Roller, bir rol) "true".
 *
 * Kategorinin görünüp görünmeyeceğine sunucu karar verir (`manages`, `store`); erişimi her sayfa kendisi denetler.
 */
import { Link } from "../../editor/shell/Link";
import { usePathname } from "next/navigation";
import { texts } from "../../i18n";

const T = texts({
    tr: { site: "Web sitesi", store: "Mağaza", users: "Kullanıcılar ve izinler", account: "Hesabım", label: "Ayarlar kategorileri" },
    en: { site: "Website", store: "Store", users: "Users and permissions", account: "My account", label: "Settings categories" },
});

interface Category {
    href: string;
    label: string;
    /** Bu kategoriye ait adres önekleri */
    area: readonly string[];
    /** Yalnız kullanıcıları ve rolleri yönetebilenler görür */
    managers?: boolean;
    /** Yalnız mağazası kurulu projede */
    store?: boolean;
}

const CATEGORIES: readonly Category[] = [
    { href: "/admin/settings/site", label: T.site, area: ["/admin/settings/site"] },
    { href: "/admin/settings/store", label: T.store, area: ["/admin/settings/store"], store: true },
    { href: "/admin/settings/users", label: T.users, area: ["/admin/settings/users", "/admin/settings/roles"], managers: true },
    { href: "/admin/settings/account", label: T.account, area: ["/admin/settings/account"] },
];

const within = (path: string, prefix: string): boolean => path === prefix || path.startsWith(`${prefix}/`);

export function Categories({ manages, store }: { manages: boolean; store: boolean }) {
    const path = usePathname();
    return (
        <nav aria-label={T.label} className="pft-cats">
            <ul>
                {CATEGORIES.filter((category) => (manages || !category.managers) && (store || !category.store)).map((category) => (
                    <li key={category.href}>
                        <Link href={category.href} aria-current={path === category.href ? "page" : category.area.some((prefix) => within(path, prefix)) ? "true" : undefined}>
                            {category.label}
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
    );
}
