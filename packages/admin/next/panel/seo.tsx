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
import "../../panel/styles/seo.css";

export const metadata: Metadata = { title: "SEO" };

/** Arama motorlarına açık sayfanın başlığı ya da açıklaması boş: tabloda başa gelir */
const missing = (page: SeoPage): boolean => !page.noindex && !(page.title && page.description);

/** Tablo hücresi: dolu (onay), eksik (kırmızı) ya da sayılmayan boşluk (çizgi) */
function Mark({ state }: { state: "ok" | "missing" | "none" }) {
    if (state === "ok") {
        return (
            <span className="pfq-mark is-ok">
                <Icon name="check" size={16} />
                <span className="pfs-vh">Var</span>
            </span>
        );
    }
    if (state === "missing") {
        return (
            <span className="pfq-mark is-missing">
                <span className="pfq-dot is-bad" aria-hidden="true" />
                Eksik
            </span>
        );
    }
    return (
        <span className="pfq-mark">
            <span aria-hidden="true">—</span>
            <span className="pfs-vh">Yok</span>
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
                title="SEO"
                subtitle="Sayfalarınızın arama motorlarında ve paylaşımlarda nasıl göründüğü."
                actions={
                    <LinkButton href="/admin/pages" variant="outline" icon="page">
                        Sayfalar
                    </LinkButton>
                }
            />

            <div className="pfq-cards">
                <section className="pfq-card" aria-labelledby="pfq-meta">
                    <div className="pfq-card-body">
                        <h2 id="pfq-meta" className="pfq-label">
                            Başlığı ve açıklaması olan sayfalar
                        </h2>
                        {meta.total ? (
                            <>
                                <p className="pfq-figure">
                                    <span aria-hidden="true">
                                        {meta.done}/{meta.total}
                                    </span>
                                    <span className="pfs-vh">
                                        {meta.total} sayfadan {meta.done}
                                    </span>
                                </p>
                                <p className="pfq-status">
                                    <span className={metaMissing ? "pfq-dot is-bad" : "pfq-dot is-ok"} aria-hidden="true" />
                                    {metaMissing ? `${metaMissing} eksik` : "Tamam"}
                                </p>
                            </>
                        ) : (
                            <>
                                <p className="pfq-figure">—</p>
                                <p className="pfq-line">Arama motorlarına açık sayfa yok.</p>
                            </>
                        )}
                    </div>
                    {metaMissing > 0 ? (
                        <LinkButton href="#sayfalar" variant="outline" upper>
                            Eksikleri gör
                        </LinkButton>
                    ) : null}
                </section>

                <section className="pfq-card" aria-labelledby="pfq-alt">
                    <div className="pfq-card-body">
                        <h2 id="pfq-alt" className="pfq-label">
                            Alternatif metni olan görseller
                        </h2>
                        {alt.total ? (
                            <>
                                <p className="pfq-figure">
                                    <span aria-hidden="true">
                                        {alt.done}/{alt.total}
                                    </span>
                                    <span className="pfs-vh">
                                        {alt.total} görselden {alt.done}
                                    </span>
                                </p>
                                <p className="pfq-status">
                                    <span className={altEmpty ? "pfq-dot" : "pfq-dot is-ok"} aria-hidden="true" />
                                    {altEmpty ? `${altEmpty} görselin alternatif metni boş` : "Tamam"}
                                </p>
                                <p className="pfq-line">Süs görselleri boş bırakılabilir; içerik taşıyan görsellere kısa bir açıklama yazın.</p>
                            </>
                        ) : (
                            <>
                                <p className="pfq-figure">—</p>
                                <p className="pfq-line">Sayfalarda görsel yok.</p>
                            </>
                        )}
                    </div>
                </section>
            </div>

            <section id="sayfalar" className="pfq-section" aria-labelledby="pfq-pages">
                <h2 id="pfq-pages" className="pfq-title">
                    Sayfalar
                </h2>
                {/* Dar ekranda tablo kendi kabının içinde yatay kayar; kap klavyeyle de kaydırılabilsin diye odaklanır */}
                <div className="pfq-scroll" role="region" aria-labelledby="pfq-pages" tabIndex={0}>
                    <table className="pfq-table">
                        <thead>
                            <tr>
                                <th scope="col">Sayfa</th>
                                <th scope="col">Başlık</th>
                                <th scope="col">Açıklama</th>
                                <th scope="col">
                                    <span className="pfq-th">
                                        Paylaşım görseli
                                        <InfoDot text="Boşsa sitenin varsayılan paylaşım görseli kullanılır; bu bir eksik değildir." />
                                    </span>
                                </th>
                                <th scope="col">Görseller</th>
                                <th scope="col">
                                    <span className="pfs-vh">İşlemler</span>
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
                                                    {row.noindex ? <Chip tone="light">Arama motorlarına kapalı</Chip> : null}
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
                                                        <span className="pfs-vh">
                                                            {row.images} görselden {row.images - row.emptyAlt} tanesinin alternatif metni var
                                                        </span>
                                                    </>
                                                ) : (
                                                    <Mark state="none" />
                                                )}
                                            </td>
                                            <td className="pfq-actions">
                                                {query ? (
                                                    <>
                                                        <LinkButton href={`/admin/pages?${query}&settings=seo`} variant="ghost" size="sm" upper aria-label={`Ayarlar: ${row.name}`}>
                                                            Ayarlar
                                                        </LinkButton>
                                                        <LinkButton href={`/admin/pages/edit?${query}`} variant="ghost" size="sm" upper aria-label={`Düzenle: ${row.name}`}>
                                                            Düzenle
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
                                        Henüz sayfa yok.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                <p className="pfq-foot">
                    Başlık ve açıklama sayısına arama motorlarına açık sayfalar girer, alternatif metin sayısına bütün sayfalardaki görseller.
                    Görseller sütunu alternatif metni dolu görselleri sayfanın bütün görselleriyle karşılaştırır. Sayılar sayfaların kaydedilmiş
                    son hâlinden (taslaklar dahil) hesaplanır; yayındaki site her sayfanın yayınlanmış son hâlini gösterir.
                </p>
            </section>
        </>
    );
}
