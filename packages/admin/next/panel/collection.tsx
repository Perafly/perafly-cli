import type { Metadata } from "next";
import { Link } from "../../editor/shell/Link";
import { notFound, redirect } from "next/navigation";
import { SINGLE, can, formatMoney, type Field, type Fields } from "@perafly/site";
import { LinkButton } from "../../editor/shell/ui";
import { PAGES } from "../../pages/admin";
import { builderEnabled } from "../../pages/enabled";
import { ListView, type FilterGroup, type ListLink, type ListRow } from "../../panel/content/ListView";
import { cellText, dateLabel, fieldLabel, listColumns, listFilters, listSort, recordTitle } from "../../panel/lib/fields";
import { found, readableCollection, storeSettings } from "../../panel/lib/load";
import { requireSession } from "../../panel/lib/session";
import { viewOf } from "../../panel/lib/site";
import { isMoneyField, isStoreOrders } from "../../panel/lib/store";
import { storeSetUp } from "../../panel/lib/storeAccess";
import { STORE_HREF } from "../../panel/shell/model";
import { tolerate } from "../../panel/shell/data";
import { PageHeader } from "../../panel/shell/PageHeader";
import { UI_LOCALE, formatNumber, texts } from "../../i18n";
import "../../panel/styles/list.css";

const T = texts({
    tr: {
        sortDefault: "Varsayılan",
        newest: "En yeni",
        oldest: "En eski",
        changed: "Son değişen",
        untitled: "Adsız",
        all: "Tümü",
        create: "Yeni kayıt",
        filteredEmpty: "Bu süzgece uyan kayıt yok.",
        noMore: "Başka kayıt yok.",
        empty: "Henüz kayıt yok",
        count: (count: number) => `${formatNumber(count)} kayıt`,
        record: "Kayıt",
        created: "Oluşturuldu",
        updated: "Değişti",
        more: "Sonraki kayıtlar",
    },
    en: {
        sortDefault: "Default",
        newest: "Newest",
        oldest: "Oldest",
        changed: "Recently changed",
        untitled: "Untitled",
        all: "All",
        create: "New record",
        filteredEmpty: "No records match this filter.",
        noMore: "No more records.",
        empty: "No records yet",
        count: (count: number) => (count === 1 ? "1 record" : `${formatNumber(count)} records`),
        record: "Record",
        created: "Created",
        updated: "Changed",
        more: "Next records",
    },
});

type Query = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ collection: string }>; searchParams: Promise<Query> };

const PAGE_SIZE = 25;

/** Sayfalama imlecinin ve sıranın adres parametreleri; aynı adlı bir alan süzgeç olmaz */
const CURSOR = "cursor";
const SORT = "sort";

/**
 * "Sırala" menüsünün seçenekleri. API yalnız dizinli alanlarla ve bu sistem tarihleriyle sıralar; adreste başka bir
 * değer varsayılan sıraya düşer. Varsayılan şemadan çıkar (`listSort`).
 */
const SORTS: readonly { label: string; value?: string }[] = [
    { label: T.sortDefault },
    { label: T.newest, value: "-createdAt" },
    { label: T.oldest, value: "createdAt" },
    { label: T.changed, value: "-updatedAt" }
];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const collection = await readableCollection((await params).collection);
    return { title: collection.label || collection.name };
}

const imageSrc = (value: unknown): string | null => {
    const src = typeof value === "object" && value !== null && "src" in value ? (value as { src: unknown }).src : undefined;
    return typeof src === "string" && src.trim() ? src.trim() : null;
};

/*
 * Liste koleksiyonunun kayıtları; koleksiyonun taslağı varsa taslak görünümünde (../../docs/reference.md §6). Başlık,
 * sekmeler (sitenin tarifindeki seçim alanı: `viewOf().tabs`), arama · filtre · sırala çubuğu ve satırlar. Süzgeçler
 * ve sıra adresin parçasıdır: sekme, süzgeç, sıra ve sayfa birbirini korur. Sıra ve süzgeçler şemadan çıkar
 * (lib/fields.ts `listSort`, `listFilters`): elle sıralanan içerik sırasıyla, gelen kayıtlar en yenisi üstte.
 */
export default async function CollectionPage({ params, searchParams }: Props) {
    const { perafly, session } = await requireSession();
    const { collection: name } = await params;
    // Sayfalar form ile değil sayfa düzenleyicisiyle değişir; düzenleyici kapalıysa panelde yerleri yoktur
    if (name === PAGES) {
        if (!builderEnabled()) notFound();
        redirect("/admin/pages");
    }
    const collection = await readableCollection(name);
    // İlk mağaza sürümünün siparişleri mağaza kurulunca aktarılmıştır ve artık kaynak değildir (API §24.11): liste
    // mağazanın siparişleridir. Kurulu olduğu bilinmiyorsa (rolün mağaza izni yok) eski liste görünmeye devam eder
    if (isStoreOrders(collection) && (await storeSetUp()) === true) redirect(STORE_HREF.orders);
    const base = `/admin/content/${collection.name}`;
    if (collection.kind === "single") redirect(`${base}/${SINGLE}`);
    const view = viewOf(collection.name);
    const label = collection.label || collection.name;
    const query = await searchParams;
    const cursor = typeof query[CURSOR] === "string" ? query[CURSOR] : undefined;
    const sortValue = SORTS.find((option) => option.value && option.value === query[SORT])?.value;

    // Adresteki süzgeçlerden yalnız şemadaki seçeneklerle eşleşenler geçerlidir
    const filters = listFilters(collection).filter((field) => field.name !== CURSOR && field.name !== SORT);
    const chosen: Record<string, string> = {};
    for (const field of filters) {
        const value = query[field.name];
        if (typeof value === "string" && field.options?.includes(value)) chosen[field.name] = value;
    }
    const tabField = view.tabs ? filters.find((field) => field.name === view.tabs) : undefined;
    const others = filters.filter((field) => field !== tabField);

    /** Listenin adresi: süzgeçler şemadaki sırayla, sonra sıra ve imleç */
    const href = (next: Record<string, string>, sort = sortValue, at?: string): string => {
        const search = new URLSearchParams();
        for (const field of filters) if (next[field.name]) search.set(field.name, next[field.name]);
        if (sort) search.set(SORT, sort);
        if (at) search.set(CURSOR, at);
        const text = search.toString();
        return text ? `${base}?${text}` : base;
    };
    /** Seçili süzgeçler, biri olmadan */
    const without = (field: Field): Record<string, string> => Object.fromEntries(Object.entries(chosen).filter(([key]) => key !== field.name));

    const sort = sortValue ? [sortValue] : listSort(collection);
    const byCreated = sort[0] === "-createdAt" || sort[0] === "createdAt";
    const page = await found(perafly.collection<Fields>(collection.name).list({ sort, limit: PAGE_SIZE, cursor, ...(Object.keys(chosen).length ? { filter: chosen } : {}) }, { draft: collection.drafts }));

    // Sütunlar: sitenin tarifindekiler şemadaki karşılıklarıyla (bilinmeyen ad atılır), tarif yoksa ilk kısa alanlar
    const columns = view.columns ? view.columns.flatMap((column) => collection.fields.filter((field) => field.name === column)) : listColumns(collection);
    const imageField = view.image ? collection.fields.find((field) => field.name === view.image && field.type === "image") : undefined;
    // Mağazanın tutar sütunları (kuruş) para olarak yazılır: siparişte kendi para birimiyle, öteki mağaza koleksiyonlarında
    // mağazanın ayarındakiyle (okunamazsa API'nin varsayılanı)
    const orders = isStoreOrders(collection);
    const priced = columns.some((field) => isMoneyField(collection, field));
    const currency = priced && !orders ? ((await tolerate(storeSettings(), null))?.currency ?? "TRY") : "TRY";
    const cell = (field: Field, record: Fields): string => {
        const value = record[field.name];
        if (!priced || typeof value !== "number" || !isMoneyField(collection, field)) return cellText(field, value);
        return formatMoney(value, orders && typeof record.currency === "string" && record.currency ? record.currency : currency, UI_LOCALE);
    };
    const rows: ListRow[] = page.data.map((record) => {
        const moment = byCreated ? record.createdAt : record.updatedAt;
        return {
            id: record.id,
            href: `${base}/${record.id}`,
            cells: columns.length ? columns.map((field, index) => cell(field, record) || (index === 0 ? T.untitled : "")) : [recordTitle(collection, record)],
            image: imageField ? imageSrc(record[imageField.name]) : null,
            status: collection.drafts ? record._status : undefined,
            date: { iso: moment, label: dateLabel(moment) }
        };
    });

    const tabs: ListLink[] = tabField
        ? [
              { label: T.all, href: href(without(tabField)), active: !chosen[tabField.name] },
              ...(tabField.options ?? []).map((option) => ({ label: option, href: href({ ...chosen, [tabField.name]: option }), active: chosen[tabField.name] === option }))
          ]
        : [];
    // Seçili seçeneğe yeniden basmak süzgeci kaldırır
    const groups: FilterGroup[] = others.map((field) => ({
        name: field.name,
        label: fieldLabel(field),
        options: [
            { label: T.all, href: href(without(field)), active: !chosen[field.name] },
            ...(field.options ?? []).map((option) => ({
                label: option,
                href: href(chosen[field.name] === option ? without(field) : { ...chosen, [field.name]: option }),
                active: chosen[field.name] === option
            }))
        ]
    }));
    const sorts: ListLink[] = SORTS.map((option) => ({ label: option.label, href: href(chosen, option.value), active: option.value === sortValue }));

    const mayCreate = can(session.grants, collection.name, "create") && !view.inbox;
    const createLabel = view.createLabel ?? T.create;
    const filtered = Object.keys(chosen).length > 0;
    const empty = {
        ...(filtered ? { title: T.filteredEmpty } : cursor ? { title: T.noMore } : { title: view.empty?.title ?? T.empty, text: view.empty?.text }),
        ...(mayCreate ? { action: { href: `${base}/new`, label: createLabel } } : {})
    };

    return (
        <>
            <PageHeader
                title={label}
                subtitle={view.description || T.count(collection.recordCount)}
                actions={
                    mayCreate ? (
                        <LinkButton href={`${base}/new`} variant="dark">
                            {createLabel}
                        </LinkButton>
                    ) : undefined
                }
            />
            {tabField ? (
                <nav className="pfc-tabs" aria-label={fieldLabel(tabField)}>
                    <ul className="pfc-tabs-list">
                        {tabs.map((tab) => (
                            <li key={tab.label}>
                                <Link className="pfc-tab" href={tab.href} aria-current={tab.active ? "page" : undefined}>
                                    {tab.label}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </nav>
            ) : null}
            <ListView
                columns={columns.length ? columns.map(fieldLabel) : [T.record]}
                image={Boolean(imageField)}
                status={collection.drafts}
                dateLabel={byCreated ? T.created : T.updated}
                rows={rows}
                filters={groups}
                filterCount={others.filter((field) => chosen[field.name]).length}
                sorts={sorts}
                empty={empty}
            />
            {page.nextCursor ? (
                <p className="pfc-more">
                    <LinkButton href={href(chosen, sortValue, page.nextCursor)} variant="outline" upper>
                        {T.more}
                    </LinkButton>
                </p>
            ) : null}
        </>
    );
}
