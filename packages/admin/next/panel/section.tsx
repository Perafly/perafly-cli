import type { Metadata } from "next";
import { Link } from "../../editor/shell/Link";
import { notFound, redirect } from "next/navigation";
import { can } from "@perafly/site";
import { Chip, LinkButton } from "../../editor/shell/ui";
import { loadPending, pendingText } from "../../panel/lib/home";
import { readableCollections } from "../../panel/lib/load";
import { requireSession } from "../../panel/lib/session";
import { adminNav, viewOf } from "../../panel/lib/site";
import { CreateMenu } from "../../panel/shell/CreateMenu";
import { tolerate } from "../../panel/shell/data";
import { PageHeader } from "../../panel/shell/PageHeader";
import { texts } from "../../i18n";
import "../../panel/shell/cards.css";

const T = texts({
    tr: {
        create: (label: string) => `Yeni kayıt: ${label}`,
        question: "Neyi yönetmek istersiniz?",
        single: "Tek sayfa",
        count: (count: number) => `${count} kayıt`,
        drafts: "Taslaklı",
    },
    en: {
        create: (label: string) => `New record: ${label}`,
        question: "What would you like to manage?",
        single: "Single page",
        count: (count: number) => (count === 1 ? "1 record" : `${count} records`),
        drafts: "Drafts",
    },
});

type Props = { params: Promise<{ section: string }> };

/** Adresteki bölüm, rolün gördüğü kenar çubuğundan; yoksa (ya da rol onun hiçbir koleksiyonunu okuyamıyorsa) "bulunamadı" */
const openSection = async (params: Props["params"]) => {
    const [{ section: id }, nav] = await Promise.all([params, adminNav()]);
    return nav.sections.find((section) => section.id === id) ?? notFound();
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    return { title: (await openSection(params)).label };
}

/*
 * Bir bölümün açılış sayfası (`/admin/sections/<bölüm>`): başlık ve açıklama, sağ üstte "Oluştur" ve bölümün her
 * koleksiyonu için bir seçenek kartı (kayıt sayısı, taslak, bekleyenler). Tek ögeli bölümün açılış sayfası yoktur: adres
 * doğrudan o koleksiyona gider. "Oluştur" yalnız rolün kayıt ekleyebildiği listeleri sayar; gelen kutularının kayıtlarını
 * site oluşturur, onlar sayılmaz.
 */
export default async function SectionPage({ params }: Props) {
    const { session } = await requireSession();
    const section = await openSection(params);
    if (section.items.length === 1) redirect(section.items[0].href);
    const [collections, waiting] = await Promise.all([readableCollections(), tolerate(loadPending(), [])]);
    const byName = new Map(collections.map((collection) => [collection.name, collection]));
    const create = section.items
        .filter((item) => !item.single && !viewOf(item.collection).inbox && can(session.grants, item.collection, "create"))
        .map((item) => ({ label: viewOf(item.collection).createLabel || T.create(item.label), href: `/admin/content/${item.collection}/new` }));
    return (
        <>
            <PageHeader
                title={section.label}
                subtitle={section.description || undefined}
                actions={
                    create.length > 1 ? (
                        <CreateMenu entries={create} />
                    ) : create.length === 1 ? (
                        <LinkButton href={create[0].href}>{create[0].label}</LinkButton>
                    ) : undefined
                }
            />
            <h2 className="pfa-section-q">{T.question}</h2>
            <ul className="pfa-cards">
                {section.items.map((item) => {
                    const collection = byName.get(item.collection);
                    const pending = waiting.find((entry) => entry.collection === item.collection);
                    const description = viewOf(item.collection).description;
                    return (
                        <li key={item.collection}>
                            <Link href={item.href} className="pfa-card">
                                <div className="pfa-card-body">
                                    <h3 className="pfa-card-title">{item.label}</h3>
                                    {description ? <p className="pfa-card-text">{description}</p> : null}
                                </div>
                                <div className="pfa-card-facts">
                                    <span>{item.single ? T.single : T.count(collection?.recordCount ?? 0)}</span>
                                    {collection?.drafts ? <Chip tone="light">{T.drafts}</Chip> : null}
                                    {pending ? <Chip>{pendingText(pending)}</Chip> : null}
                                </div>
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </>
    );
}
