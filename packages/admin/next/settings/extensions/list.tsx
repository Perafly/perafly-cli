/*
 * Ayarlar → Uzantılar (`/admin/settings/extensions`): Perafly'ın kendi uzantılarının kataloğu. Başta sekmeler (Tümü,
 * Bağlı, kategoriler) ve arama; "Tümü"nde her kategori başlığı, "Tümünü görüntüle" bağlantısı ve kart sırası; "Bağlı"da
 * bağlı uzantılar ya da boş durum ve altında katalog. Kart uzantının sayfasını açar; bağlamak orada yapılır.
 *
 * Katalog API'den bütün gelir (`listExtensions` sayfalamaz ve aramaz); sekme ve arama adreste durur (`view`, `q`) ve o tam
 * listenin üstünde sunucuda uygulanır (../../../panel/store/extensions/catalog.ts). Listeyi her oturum okur; bağlamak,
 * ayırmak ve uzantının işlemleri uzantıya göre değişen izinler ister (uzantının `manageable` alanı; API denetler).
 */
import type { Metadata } from "next";
import type { Extension } from "@perafly/site";
import { LinkButton } from "../../../editor/shell/ui";
import { Link } from "../../../editor/shell/Link";
import { UI_LANG, formatNumber, texts } from "../../../i18n";
import { CountTabs, ListToolbar } from "../../../panel/components/ListChrome";
import { listHref, parseList } from "../../../panel/lib/listState";
import { labelOf, storeLabels } from "../../../panel/lib/storeLabels";
import { requireSession } from "../../../panel/lib/session";
import { STORE_HREF } from "../../../panel/shell/model";
import { SETTINGS_HOME, SettingsHead } from "../../../panel/settings/parts";
import { EXTENSION_CATEGORIES, EXTENSION_LIST, byCategory, inView, viewCounts, viewOf } from "../../../panel/store/extensions/catalog";
import { ExtensionGrid } from "../../../panel/store/extensions/parts";
import "../../../panel/store/extensions/extensions.css";

const T = texts({
    tr: {
        title: "Uzantılar",
        description: "Sitenize satış, pazarlama, otomasyon ve raporlama araçları ekleyin.",
        assistant: "Yapay zekâ asistanı",
        introTitle: "Sitenizi işinize göre genişletin",
        intro: ["Ürünlerinizi başka satış kanallarına taşıyın.", "Siparişleri kendi sistemlerinize anında iletin.", "Satışlarınızın özetini düzenli olarak alın."],
        tabs: "Uzantı görünümleri",
        all: "Tümü",
        connected: "Bağlı",
        search: "Uzantı ara",
        viewAll: "Tümünü görüntüle",
        results: (count: number) => `${formatNumber(count)} uzantı`,
        noneConnected: "Bağlı uzantı yok",
        noneConnectedText: "Bir uzantıyı bağladığınızda burada görünür. Aşağıdaki katalogdan başlayabilirsiniz.",
        browse: "Uzantılara göz atın",
        noMatch: (q: string) => `“${q}” için uzantı bulunamadı`,
        noMatchText: "Başka bir sözcük deneyin ya da bütün uzantılara göz atın.",
        clear: "Aramayı temizle",
        empty: "Şu an eklenebilecek bir uzantı yok",
        emptyText: "Yeni uzantılar eklendikçe burada görünür.",
        other: "Diğer",
    },
    en: {
        title: "Extensions",
        description: "Add sales, marketing, automation and reporting tools to your site.",
        assistant: "AI assistant",
        introTitle: "Grow your site the way your business works",
        intro: ["Take your products to other sales channels.", "Pass orders to your own systems as they happen.", "Get a regular summary of your sales."],
        tabs: "Extension views",
        all: "All",
        connected: "Connected",
        search: "Search extensions",
        viewAll: "View all",
        results: (count: number) => `${formatNumber(count)} ${count === 1 ? "extension" : "extensions"}`,
        noneConnected: "No connected extensions",
        noneConnectedText: "Extensions you connect show up here. Start from the catalogue below.",
        browse: "Browse extensions",
        noMatch: (q: string) => `No extensions match “${q}”`,
        noMatchText: "Try another word, or browse every extension.",
        clear: "Clear search",
        empty: "There are no extensions to add right now",
        emptyText: "New extensions show up here as they're added.",
        other: "Other",
    },
});

export const metadata: Metadata = { title: T.title };

const BASE = STORE_HREF.extensions;

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ExtensionsPage({ searchParams }: Props) {
    const { perafly } = await requireSession();
    const state = parseList(await searchParams, EXTENSION_LIST);
    const view = viewOf(state);
    const extensions: Extension[] = await perafly.extensions.list();
    const labels = storeLabels(UI_LANG);
    const counts = viewCounts(extensions, state.q);
    const total = viewCounts(extensions);
    const categoryName = (category: string) => (category === "other" ? T.other : labelOf(labels.extensionCategory, category));

    const tabs = [
        { value: "", label: T.all, count: counts.all },
        { value: "connected", label: T.connected, count: counts.connected },
        // Kataloğunda uzantısı olmayan kategori sekme olmaz
        ...EXTENSION_CATEGORIES.filter((category) => total[category] > 0 || view === category).map((category) => ({ value: category, label: categoryName(category), count: counts[category] })),
    ];

    const shown = inView(extensions, view, state.q);
    const clearHref = listHref(BASE, state, EXTENSION_LIST, { q: "" });

    let body;
    if (extensions.length === 0) {
        body = (
            <div className="pfc-empty">
                <p className="pfc-empty-title">{T.empty}</p>
                <p className="pfc-empty-text">{T.emptyText}</p>
            </div>
        );
    } else if (view === "connected" && shown.length === 0 && !state.q) {
        // Başvurudaki gibi: boş durum ve altında katalog
        body = (
            <>
                <div className="pfc-empty pfd-empty">
                    <p className="pfc-empty-title">{T.noneConnected}</p>
                    <p className="pfc-empty-text">{T.noneConnectedText}</p>
                </div>
                <section className="pfd-group" aria-labelledby="pfd-browse">
                    <div className="pfd-group-head">
                        <h2 className="pfd-group-title" id="pfd-browse">
                            {T.browse}
                        </h2>
                    </div>
                    <ExtensionGrid extensions={extensions} />
                </section>
            </>
        );
    } else if (shown.length === 0) {
        body = (
            <div className="pfc-empty">
                <p className="pfc-empty-title">{T.noMatch(state.q)}</p>
                <p className="pfc-empty-text">{T.noMatchText}</p>
                <div className="pfc-empty-action">
                    <LinkButton href={clearHref} variant="outline" upper>
                        {T.clear}
                    </LinkButton>
                </div>
            </div>
        );
    } else if (view === null && !state.q) {
        body = byCategory(shown).map((group) => {
            const headingId = `pfd-cat-${group.category}`;
            return (
                <section key={group.category} className="pfd-group" aria-labelledby={headingId}>
                    <div className="pfd-group-head">
                        <h2 className="pfd-group-title" id={headingId}>
                            {categoryName(group.category)}
                        </h2>
                        {group.category !== "other" ? (
                            <Link className="pfd-view-all" href={listHref(BASE, state, EXTENSION_LIST, { filters: { view: [group.category] } })}>
                                {T.viewAll}
                                <span aria-hidden="true"> →</span>
                                <span className="pfs-vh">: {categoryName(group.category)}</span>
                            </Link>
                        ) : null}
                    </div>
                    <ExtensionGrid extensions={group.items} />
                </section>
            );
        });
    } else {
        body = (
            <section className="pfd-group" aria-label={view ? (view === "connected" ? T.connected : categoryName(view)) : T.results(shown.length)}>
                <p className="pfd-count" aria-live="polite">
                    {T.results(shown.length)}
                </p>
                <ExtensionGrid extensions={shown} />
            </section>
        );
    }

    return (
        <div className="pfa-sheet-col pft-col pfd-wide">
            <SettingsHead
                crumbs={[SETTINGS_HOME, { label: T.title }]}
                title={T.title}
                description={T.description}
                actions={
                    <LinkButton href={STORE_HREF.assistant} variant="outline" upper icon="sparkle">
                        {T.assistant}
                    </LinkButton>
                }
            />
            <div className="pfd-intro">
                <p className="pfd-intro-title">{T.introTitle}</p>
                <ul className="pfd-intro-lines">
                    {T.intro.map((line) => (
                        <li key={line}>{line}</li>
                    ))}
                </ul>
            </div>
            {extensions.length ? (
                <>
                    <CountTabs base={BASE} state={state} spec={EXTENSION_LIST} name="view" tabs={tabs} label={T.tabs} />
                    <ListToolbar base={BASE} state={state} spec={EXTENSION_LIST} placeholder={T.search} />
                </>
            ) : null}
            <div className="pfd-results">{body}</div>
        </div>
    );
}
