"use client";

/*
 * Ayarlar'ın sol sütunu: kategoriler. Hangisinin geçerli olduğunu adres söyler; düzen her gezinmede yeniden çizilmediği
 * için bu küçük istemci bileşeni adresi kendisi okur. Geçerli kategori siyah ve altı çizilidir; yardımcı teknolojiye
 * `aria-current` söyler: tam o sayfada "page", kategorinin bir alt sayfasında (Roller, bir rol) "true".
 *
 * Kategorinin görünüp görünmeyeceğine sunucu karar verir (`manages`, `store`: rolün mağazada izni var); erişimi her sayfa
 * kendisi denetler.
 *
 * Uzantılar alanındayken (katalog, bir uzantının sayfası, asistan) kategorinin altında alt gezinme açılır (başvuru
 * panelin sol sütunu): Tümü, Bağlı, her kategori ve yapay zekâ asistanı (../store/extensions/catalog.ts `extensionNav`).
 * Bağlantılar katalogdaki sekmelerin adresleridir; sekmeler sayılarıyla içerikte de durur (dar pencerede sol sütun
 * gizlenir). Geçerli sekmeyi adresin `view`'i söyler; okunamadığı an (Suspense) bağlantılar işaretsiz çizilir.
 */
import { Suspense } from "react";
import { Link } from "../../editor/shell/Link";
import { usePathname, useSearchParams } from "next/navigation";
import { UI_LANG, texts } from "../../i18n";
import { labelOf, storeLabels } from "../lib/storeLabels";
import { extensionNav, type ExtensionNavKey } from "../store/extensions/catalog";

const T = texts({
    tr: {
        site: "Web sitesi",
        store: "Mağaza",
        extensions: "Uzantılar",
        users: "Kullanıcılar ve izinler",
        account: "Hesabım",
        label: "Ayarlar kategorileri",
        extensionsNav: "Uzantı görünümleri",
        all: "Tümü",
        connected: "Bağlı",
        assistant: "Yapay zekâ asistanı",
    },
    en: {
        site: "Website",
        store: "Store",
        extensions: "Extensions",
        users: "Users and permissions",
        account: "My account",
        label: "Settings categories",
        extensionsNav: "Extension views",
        all: "All",
        connected: "Connected",
        assistant: "AI assistant",
    },
});

interface Category {
    href: string;
    label: string;
    /** Bu kategoriye ait adres önekleri */
    area: readonly string[];
    /** Yalnız kullanıcıları ve rolleri yönetebilenler görür */
    managers?: boolean;
    /** Yalnız rolü mağazada bir izni olana */
    store?: boolean;
}

const CATEGORIES: readonly Category[] = [
    { href: "/admin/settings/site", label: T.site, area: ["/admin/settings/site"] },
    { href: "/admin/settings/store", label: T.store, area: ["/admin/settings/store"], store: true },
    { href: "/admin/settings/extensions", label: T.extensions, area: ["/admin/settings/extensions", "/admin/settings/assistant"] },
    { href: "/admin/settings/users", label: T.users, area: ["/admin/settings/users", "/admin/settings/roles"], managers: true },
    { href: "/admin/settings/account", label: T.account, area: ["/admin/settings/account"] },
];

const within = (path: string, prefix: string): boolean => path === prefix || path.startsWith(`${prefix}/`);

const EXTENSIONS = CATEGORIES.find((category) => category.href === "/admin/settings/extensions");

const navLabel = (key: ExtensionNavKey): string => {
    if (key === "all") return T.all;
    if (key === "connected") return T.connected;
    if (key === "assistant") return T.assistant;
    return labelOf(storeLabels(UI_LANG).extensionCategory, key);
};

/** Uzantılar'ın alt gezinmesi; `view` okunamadıysa `null` (geçerli işaretlenmez) */
function ExtensionsList({ path, view }: { path: string; view: string | null | undefined }) {
    return (
        <ul className="pft-subcats" aria-label={T.extensionsNav}>
            {extensionNav(path, view ?? null).map((item) => (
                <li key={item.key}>
                    <Link href={item.href} aria-current={item.current && (view !== undefined || item.key === "assistant") ? "page" : undefined}>
                        {navLabel(item.key)}
                    </Link>
                </li>
            ))}
        </ul>
    );
}

function ExtensionsNav({ path }: { path: string }) {
    const search = useSearchParams();
    return <ExtensionsList path={path} view={search?.get("view") ?? null} />;
}

export function Categories({ manages, store }: { manages: boolean; store: boolean }) {
    const path = usePathname();
    return (
        <nav aria-label={T.label} className="pft-cats">
            <ul>
                {CATEGORIES.filter((category) => (manages || !category.managers) && (store || !category.store)).map((category) => {
                    const inside = category.area.some((prefix) => within(path, prefix));
                    const subnav = category === EXTENSIONS && inside;
                    // Alt gezinme açıkken "page" onun geçerli satırıdır; kategori yalnız "içindesiniz" der
                    return (
                        <li key={category.href}>
                            <Link href={category.href} aria-current={path === category.href && !subnav ? "page" : inside ? "true" : undefined}>
                                {category.label}
                            </Link>
                            {subnav ? (
                                <Suspense fallback={<ExtensionsList path={path} view={undefined} />}>
                                    <ExtensionsNav path={path} />
                                </Suspense>
                            ) : null}
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}
