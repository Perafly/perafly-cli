"use client";

/*
 * Ayarlar'ın sol sütunu: kategoriler. Hangisinin geçerli olduğunu adres söyler; düzen her gezinmede yeniden çizilmediği
 * için bu küçük istemci bileşeni adresi kendisi okur. Geçerli kategori siyah ve altı çizilidir; yardımcı teknolojiye
 * `aria-current` söyler: tam o sayfada "page", kategorinin bir alt sayfasında (Roller, bir rol) "true".
 *
 * Kategorinin görünüp görünmeyeceğine sunucu karar verir (`manages`); erişimi her sayfa kendisi denetler.
 */
import { Link } from "../../editor/shell/Link";
import { usePathname } from "next/navigation";

interface Category {
    href: string;
    label: string;
    /** Bu kategoriye ait adres önekleri */
    area: readonly string[];
    /** Yalnız kullanıcıları ve rolleri yönetebilenler görür */
    managers?: boolean;
}

const CATEGORIES: readonly Category[] = [
    { href: "/admin/settings/site", label: "Web sitesi", area: ["/admin/settings/site"] },
    { href: "/admin/settings/users", label: "Kullanıcılar ve izinler", area: ["/admin/settings/users", "/admin/settings/roles"], managers: true },
    { href: "/admin/settings/account", label: "Hesabım", area: ["/admin/settings/account"] },
];

const within = (path: string, prefix: string): boolean => path === prefix || path.startsWith(`${prefix}/`);

export function Categories({ manages }: { manages: boolean }) {
    const path = usePathname();
    return (
        <nav aria-label="Ayarlar kategorileri" className="pft-cats">
            <ul>
                {CATEGORIES.filter((category) => manages || !category.managers).map((category) => (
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
