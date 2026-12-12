import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { SeoPage } from "../../core/seo";
import { Icon } from "../../editor/icons";
import { Chip, InfoDot, LinkButton } from "../../editor/shell/ui";
import { loadPages, pageQuery } from "../../pages/admin";
import { builderEnabled } from "../../pages/enabled";
import { loadSeo } from "../../pages/seo";
import { requireSession } from "../../panel/lib/session";
import { PageHeader } from "../../panel/shell/PageHeader";
import { texts } from "../../i18n";
import "../../panel/styles/seo.css";

const T = texts({
    tr: {
        title: "SEO",
        yes: "Var",
        missing: "Eksik",
        none: "Yok",
        subtitle: "Sayfalarınızın arama motorlarında ve paylaşımlarda nasıl göründüğü.",
        pages: "Sayfalar",
        metaTitle: "Başlığı ve açıklaması olan sayfalar",
        ofPages: (total: number, done: number) => `${total} sayfadan ${done}`,
        missingCount: (count: number) => `${count} eksik`,
        ok: "Tamam",
        noIndexable: "Arama motorlarına açık sayfa yok.",
        seeMissing: "Eksikleri gör",
        altTitle: "Alternatif metni olan görseller",
        ofImages: (total: number, done: number) => `${total} görselden ${done}`,
        altMissing: (count: number) => `${count} görselin alternatif metni boş`,
        altNote: "Süs görselleri boş bırakılabilir; içerik taşıyan görsellere kısa bir açıklama yazın.",
        noImages: "Sayfalarda görsel yok.",
        page: "Sayfa",
        pageTitle: "Başlık",
        description: "Açıklama",
        share: "Paylaşım görseli",
        shareNote: "Boşsa sitenin varsayılan paylaşım görseli kullanılır; bu bir eksik değildir.",
        images: "Görseller",
        actions: "İşlemler",
        noindex: "Arama motorlarına kapalı",
        rowImages: (total: number, done: number) => `${total} görselden ${done} tanesinin alternatif metni var`,
        settings: "Ayarlar",
        settingsOf: (name: string) => `Ayarlar: ${name}`,
        edit: "Düzenle",
        editOf: (name: string) => `Düzenle: ${name}`,
        empty: "Henüz sayfa yok.",
        foot: "Başlık ve açıklama sayısına arama motorlarına açık sayfalar girer, alternatif metin sayısına bütün sayfalardaki görseller. Görseller sütunu alternatif metni dolu görselleri sayfanın bütün görselleriyle karşılaştırır. Sayılar sayfaların kaydedilmiş son hâlinden (taslaklar dahil) hesaplanır; yayındaki site her sayfanın yayınlanmış son hâlini gösterir.",
    },
    en: {
        title: "SEO",
        yes: "Yes",
        missing: "Missing",
        none: "None",
        subtitle: "How your pages appear in search engines and when shared.",
        pages: "Pages",
        metaTitle: "Pages with a title and description",
        ofPages: (total: number, done: number) => `${done} of ${total} ${total === 1 ? "page" : "pages"}`,
        missingCount: (count: number) => `${count} missing`,
        ok: "All set",
        noIndexable: "No pages are open to search engines.",
        seeMissing: "See what's missing",
        altTitle: "Images with alt text",
        ofImages: (total: number, done: number) => `${done} of ${total} ${total === 1 ? "image" : "images"}`,
        altMissing: (count: number) => (count === 1 ? "1 image has no alt text" : `${count} images have no alt text`),
        altNote: "Decorative images can be left empty; give images that carry content a short description.",
        noImages: "The pages have no images.",
        page: "Page",
        pageTitle: "Title",
        description: "Description",
        share: "Share image",
        shareNote: "If empty, the site's default share image is used; this isn't counted as missing.",
        images: "Images",
        actions: "Actions",
        noindex: "Hidden from search engines",
        rowImages: (total: number, done: number) => `${done} of ${total} ${total === 1 ? "image has" : "images have"} alt text`,
        settings: "Settings",
        settingsOf: (name: string) => `Settings: ${name}`,
        edit: "Edit",
        editOf: (name: string) => `Edit: ${name}`,
        empty: "No pages yet.",
        foot: "The title and description count covers pages open to search engines; the alt text count covers images on all pages. The Images column compares images that have alt text with all images on the page. Counts come from each page's last saved version (drafts included); the live site shows each page's last published version.",
    },
});

export const metadata: Metadata = { title: T.title };

/** Arama motorlarına açık sayfanın başlığı ya da açıklaması boş: tabloda başa gelir */
const missing = (page: SeoPage): boolean => !page.noindex && !(page.title && page.description);

/** Tablo hücresi: dolu (onay), eksik (kırmızı) ya da sayılmayan boşluk (çizgi) */
function Mark({ state }: { state: "ok" | "missing" | "none" }) {
    if (state === "ok") {
        return (
            <span className="pfq-mark is-ok">
                <Icon name="check" size={16} />
                <span className="pfs-vh">{T.yes}</span>
            </span>
        );
    }
    if (state === "missing") {
        return (
            <span className="pfq-mark is-missing">
                <span className="pfq-dot is-bad" aria-hidden="true" />
                {T.missing}
            </span>
        );
    }
    return (
        <span className="pfq-mark">
            <span aria-hidden="true">—</span>
            <span className="pfs-vh">{T.none}</span>
        </span>
    );
}

/*
 * Sitenin sayfalarının arama ve paylaşım görünümü: iki puan kartı (başlığı ve açıklaması olan sayfalar, alternatif
 * metni olan görseller) ve sayfa tablosu. Hesap `loadSeo()`'dadır (../../core/seo.ts); bu sayfa yalnız çizer.
 *
 * Tablodaki bağlantılar düzeltmenin yapıldığı yere gider: başlık, açıklama ve paylaşım görseli sayfanın ayarlar
 * penceresinde (Sayfalar ekranı `?settings=seo` ile açar), alternatif metin düzenleyicide görselin üstünde. Sayfa
 * sorgusu `pageQuery` iledir: düzenleyicinin `queryOf`'uyla aynı metni üretir, ama o bir istemci modülündedir.
 */
export default async function SeoScreen() {
    if (!builderEnabled()) notFound();
    await requireSession();
    const [report, all] = await Promise.all([loadSeo(), loadPages()]);
    const byPath = new Map(all.pages.map((page) => [page.path, page]));
    const rows = [...report.pages.filter(missing), ...report.pages.filter((page) => !missing(page))];
    const meta = report.metadata;
    const alt = report.alt;
    const metaMissing = meta.total - meta.done;
    const altEmpty = alt.total - alt.done;

    return (
        <>
            <PageHeader
                title={T.title}
                subtitle={T.subtitle}
                actions={
                    <LinkButton href="/admin/pages" variant="outline" icon="page">
                        {T.pages}
                    </LinkButton>
                }
            />

            <div className="pfq-cards">
                <section className="pfq-card" aria-labelledby="pfq-meta">
                    <div className="pfq-card-body">
                        <h2 id="pfq-meta" className="pfq-label">
                            {T.metaTitle}
                        </h2>
                        {meta.total ? (
                            <>
                                <p className="pfq-figure">
                                    <span aria-hidden="true">
                                        {meta.done}/{meta.total}
                                    </span>
                                    <span className="pfs-vh">{T.ofPages(meta.total, meta.done)}</span>
                                </p>
                                <p className="pfq-status">
                                    <span className={metaMissing ? "pfq-dot is-bad" : "pfq-dot is-ok"} aria-hidden="true" />
                                    {metaMissing ? T.missingCount(metaMissing) : T.ok}
                                </p>
                            </>
                        ) : (
                            <>
                                <p className="pfq-figure">—</p>
                                <p className="pfq-line">{T.noIndexable}</p>
                            </>
                        )}
                    </div>
                    {metaMissing > 0 ? (
                        <LinkButton href="#sayfalar" variant="outline" upper>
                            {T.seeMissing}
                        </LinkButton>
                    ) : null}
                </section>

                <section className="pfq-card" aria-labelledby="pfq-alt">
                    <div className="pfq-card-body">
                        <h2 id="pfq-alt" className="pfq-label">
                            {T.altTitle}
                        </h2>
                        {alt.total ? (
                            <>
                                <p className="pfq-figure">
                                    <span aria-hidden="true">
                                        {alt.done}/{alt.total}
                                    </span>
                                    <span className="pfs-vh">{T.ofImages(alt.total, alt.done)}</span>
                                </p>
                                <p className="pfq-status">
                                    <span className={altEmpty ? "pfq-dot" : "pfq-dot is-ok"} aria-hidden="true" />
                                    {altEmpty ? T.altMissing(altEmpty) : T.ok}
                                </p>
                                <p className="pfq-line">{T.altNote}</p>
                            </>
                        ) : (
                            <>
                                <p className="pfq-figure">—</p>
                                <p className="pfq-line">{T.noImages}</p>
                            </>
                        )}
                    </div>
                </section>
            </div>

            <section id="sayfalar" className="pfq-section" aria-labelledby="pfq-pages">
                <h2 id="pfq-pages" className="pfq-title">
                    {T.pages}
                </h2>
                {/* Dar ekranda tablo kendi kabının içinde yatay kayar; kap klavyeyle de kaydırılabilsin diye odaklanır */}
                <div className="pfq-scroll" role="region" aria-labelledby="pfq-pages" tabIndex={0}>
                    <table className="pfq-table">
                        <thead>
                            <tr>
                                <th scope="col">{T.page}</th>
                                <th scope="col">{T.pageTitle}</th>
                                <th scope="col">{T.description}</th>
                                <th scope="col">
                                    <span className="pfq-th">
                                        {T.share}
                                        <InfoDot text={T.shareNote} />
                                    </span>
                                </th>
                                <th scope="col">{T.images}</th>
                                <th scope="col">
                                    <span className="pfs-vh">{T.actions}</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.length ? (
                                rows.map((row) => {
                                    const page = byPath.get(row.path);
                                    const query = page ? pageQuery(page) : null;
                                    return (
                                        <tr key={row.path}>
                                            <td>
                                                <span className="pfq-page">
                                                    <span className="pfq-name">{row.name}</span>
                                                    {row.noindex ? <Chip tone="light">{T.noindex}</Chip> : null}
                                                </span>
                                                <span className="pfq-path">{row.path}</span>
                                            </td>
                                            <td>
                                                <Mark state={row.title ? "ok" : row.noindex ? "none" : "missing"} />
                                            </td>
                                            <td>
                                                <Mark state={row.description ? "ok" : row.noindex ? "none" : "missing"} />
                                            </td>
                                            <td>
                                                <Mark state={row.image ? "ok" : "none"} />
                                            </td>
                                            <td className="pfq-count">
                                                {row.images ? (
                                                    <>
                                                        <span aria-hidden="true">
                                                            {row.images - row.emptyAlt}/{row.images}
                                                        </span>
                                                        <span className="pfs-vh">{T.rowImages(row.images, row.images - row.emptyAlt)}</span>
                                                    </>
                                                ) : (
                                                    <Mark state="none" />
                                                )}
                                            </td>
                                            <td className="pfq-actions">
                                                {query ? (
                                                    <>
                                                        <LinkButton href={`/admin/pages?${query}&settings=seo`} variant="ghost" size="sm" upper aria-label={T.settingsOf(row.name)}>
                                                            {T.settings}
                                                        </LinkButton>
                                                        <LinkButton href={`/admin/pages/edit?${query}`} variant="ghost" size="sm" upper aria-label={T.editOf(row.name)}>
                                                            {T.edit}
                                                        </LinkButton>
                                                    </>
                                                ) : null}
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan={6} className="pfq-none">
                                        {T.empty}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                <p className="pfq-foot">{T.foot}</p>
            </section>
        </>
    );
}
