import type { Metadata } from "next";
import { Link } from "../../editor/shell/Link";
import { refreshSite } from "../../actions/actions";
import { progress, type ChecklistGroup } from "../../core/checklist";
import { Icon } from "../../editor/icons";
import { LinkButton } from "../../editor/shell/ui";
import { ActionForm, SubmitButton } from "../../panel/components/ActionForm";
import { loadChecklist, loadPending, pendingText } from "../../panel/lib/home";
import { readableCollections } from "../../panel/lib/load";
import { requireSession } from "../../panel/lib/session";
import { adminNav } from "../../panel/lib/site";
import { accessOf, tolerate } from "../../panel/shell/data";
import { analyticsShortcut, inSidebarOrder, sectionShortcut, settingsShortcut, websiteTools, type Destination } from "../../panel/shell/model";
import { PageHeader } from "../../panel/shell/PageHeader";
import { SiteThumb } from "../../panel/shell/SiteThumb";
import { ADMIN } from "@site/config";
import { UI_LANG, texts } from "../../i18n";
import "../../panel/shell/cards.css";
import "../../panel/shell/home.css";

const T = texts({
    tr: {
        title: "Ana sayfa · Yönetim paneli",
        progress: (total: number, done: number) => `, ${total} maddeden ${done} tanesi tamam`,
        done: " (tamamlandı)",
        viewSite: "Siteyi görüntüle",
        newTab: " (yeni sekmede açılır)",
        welcome: "Hoş geldiniz",
        welcomeName: (name: string) => `Hoş geldiniz, ${name}`,
        editSite: "Siteyi düzenle",
        start: "Başlarken",
        thumb: "Sitenin ana sayfasının küçük resmi",
        editPages: "Sayfaları düzenle",
        refreshText: "Kaydedilen değişiklikler siteye birkaç saniyede yansır; yansımadıysa siteyi tazeleyin.",
        refresh: "Siteyi tazele",
        waiting: "Bekleyenler",
        shortcuts: "Kısa yollar",
    },
    en: {
        title: "Home · Admin panel",
        progress: (total: number, done: number) => `, ${done} of ${total} done`,
        done: " (done)",
        viewSite: "View site",
        newTab: " (opens in a new tab)",
        welcome: "Welcome",
        welcomeName: (name: string) => `Welcome, ${name}`,
        editSite: "Edit site",
        start: "Get started",
        thumb: "Thumbnail of the site's home page",
        editPages: "Edit pages",
        refreshText: "Saved changes reach the site within a few seconds; if they don't, refresh the site.",
        refresh: "Refresh site",
        waiting: "Pending",
        shortcuts: "Shortcuts",
    },
});

/* Düzenin başlık kalıbı yalnız alt bölümlere uygulanır; bu sayfa düzenle aynı bölümde, kalıbı kendisi yazar */
export const metadata: Metadata = { title: { absolute: T.title } };

/** "Başlarken" grubu: hepsi tamamsa kapalı başlar. Satırın tamamı işin yapıldığı ekrana gider */
function Checklist({ group }: { group: ChecklistGroup }) {
    const { done, total } = progress(group);
    return (
        <details className="pfa-check-group" open={done < total}>
            <summary className="pfa-check-head">
                <Icon name="chevron-down" size={16} />
                <span className="pfa-check-title">{group.label}</span>
                <span className="pfa-check-count" aria-hidden="true">
                    {done} / {total}
                </span>
                <span className="pfa-check-bar" aria-hidden="true">
                    <span style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
                </span>
                <span className="pfa-sr">{T.progress(total, done)}</span>
            </summary>
            <ul className="pfa-check-card">
                {group.items.map((item) => (
                    <li key={item.id}>
                        <Link href={item.href} className={item.done ? "pfa-check-item is-done" : "pfa-check-item"}>
                            <span className="pfa-check-mark" aria-hidden="true">
                                {item.done ? <Icon name="check" size={14} /> : null}
                            </span>
                            <span className="pfa-check-text">
                                <span className="pfa-check-label">
                                    {item.label}
                                    {item.done ? <span className="pfa-sr">{T.done}</span> : null}
                                </span>
                                {item.hint ? <span className="pfa-check-hint">{item.hint}</span> : null}
                            </span>
                            <Icon name="chevron-right" size={16} />
                        </Link>
                    </li>
                ))}
            </ul>
        </details>
    );
}

function Shortcut({ entry }: { entry: Destination }) {
    return (
        <li>
            <Link href={entry.href} className="pfa-card">
                <div className="pfa-card-body">
                    <h3 className="pfa-card-title">{entry.label}</h3>
                    <p className="pfa-card-text">{entry.description}</p>
                </div>
            </Link>
        </li>
    );
}

/*
 * Panelin ana sayfası: hoş geldiniz başlığı, "Başlarken" listeleri (yapılan işle tamamlanır: ../../core/checklist.ts),
 * sitenin kartı (canlı küçük resim, adres, siteyi görüntüle ve düzenle, siteyi tazele), bekleyen kayıtlar ve panelin
 * kısa yolları. Her liste rolün görebildiğiyle sınırlıdır; okunamayan bir liste boş kalır, sayfa yine açılır.
 */
export default async function AdminHome() {
    const { session } = await requireSession();
    const [nav, waiting, groups, collections] = await Promise.all([
        tolerate(adminNav(), null),
        tolerate(loadPending(), []),
        tolerate(loadChecklist(), []),
        tolerate(readableCollections(), []),
    ]);
    const access = accessOf(session.grants, collections);
    const first = session.user?.name.trim().split(/\s+/)[0] ?? "";
    const url = /^https?:\/\//i.test(session.project.url) ? session.project.url : null;
    const analytics = analyticsShortcut(access, UI_LANG);
    const shortcuts = [
        ...websiteTools(access, UI_LANG),
        ...inSidebarOrder(nav?.sections ?? []).map(sectionShortcut),
        ...(analytics ? [analytics] : []),
        settingsShortcut(UI_LANG),
    ];
    const viewSite = (
        <>
            {T.viewSite}
            <span className="pfa-sr">{T.newTab}</span>
        </>
    );
    return (
        <>
            <PageHeader
                title={first ? T.welcomeName(first) : T.welcome}
                actions={
                    <>
                        <LinkButton href="/" target="_blank" variant="outline" upper>
                            {viewSite}
                        </LinkButton>
                        {access.builder ? (
                            <LinkButton href="/admin/pages" upper>
                                {T.editSite}
                            </LinkButton>
                        ) : null}
                    </>
                }
            />
            <div className="pfa-home-cols">
                {groups.length ? (
                    <section className="pfa-home-start" aria-labelledby="pfa-start">
                        <h2 id="pfa-start" className="pfa-home-h2">
                            {T.start}
                        </h2>
                        <div className="pfa-check">
                            {groups.map((group) => (
                                <Checklist key={group.id} group={group} />
                            ))}
                        </div>
                    </section>
                ) : null}
                <section className="pfa-site" aria-labelledby="pfa-site-name">
                    <SiteThumb src="/" title={T.thumb} />
                    <div className="pfa-site-body">
                        <h2 id="pfa-site-name" className="pfa-site-name">
                            {ADMIN.name}
                        </h2>
                        {url ? (
                            <a className="pfa-site-url" href={url} target="_blank" rel="noopener noreferrer">
                                {url.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}
                                <span className="pfa-sr">{T.newTab}</span>
                            </a>
                        ) : null}
                        <div className="pfa-site-actions">
                            <LinkButton href="/" target="_blank" variant="outline" size="lg" icon="eye" block upper>
                                {viewSite}
                            </LinkButton>
                            {access.builder ? (
                                <LinkButton href="/admin/pages" variant="outline" size="lg" icon="pencil" block upper>
                                    {T.editPages}
                                </LinkButton>
                            ) : null}
                        </div>
                        <ActionForm action={refreshSite} className="pfa-site-refresh">
                            <div className="pfa-site-refresh-row">
                                <p className="pfa-site-refresh-text">{T.refreshText}</p>
                                <SubmitButton className="pfs-btn pfs-btn-ghost pfs-btn-sm">{T.refresh}</SubmitButton>
                            </div>
                        </ActionForm>
                    </div>
                </section>
            </div>
            {waiting.length ? (
                <section className="pfa-home-block" aria-labelledby="pfa-waiting">
                    <h2 id="pfa-waiting" className="pfa-home-h2">
                        {T.waiting}
                    </h2>
                    <ul className="pfa-waiting">
                        {waiting.map((entry) => (
                            <li key={entry.collection}>
                                <Link href={entry.href} className="pfa-waiting-row">
                                    <span className="pfa-waiting-label">{entry.label}</span>
                                    <span className="pfa-waiting-text">{pendingText(entry)}</span>
                                    <Icon name="chevron-right" size={16} />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            ) : null}
            <section className="pfa-home-block" aria-labelledby="pfa-shortcuts">
                <h2 id="pfa-shortcuts" className="pfa-home-h2">
                    {T.shortcuts}
                </h2>
                <ul className="pfa-cards">
                    {shortcuts.map((entry) => (
                        <Shortcut key={entry.key} entry={entry} />
                    ))}
                </ul>
            </section>
        </>
    );
}
