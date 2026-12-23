/*
 * Ürünler (`/admin/store/products`): tür sekmeleri ve sayıları, arama, süzgeç paneli, sıralama menüsü, sütun seçici,
 * tablo (satır içi fiyat ve stok, satır menüsü, toplu işlem çubuğu) ve sayfalar. Listenin durumu adrestedir
 * (../../../panel/store/products/list.ts); her şey sunucuda süzülür, sıralanır ve sayfalanır (`listStoreProducts`).
 * Sütun seçimi tarayıcının çerezindedir (../../../panel/store/products/columns.ts).
 */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { isPeraflyError, type StoreCategory, type StoreList, type StoreProduct, type StoreProductQuery, type StoreTag } from "@perafly/site";
import { setProductPrice, setProductStock } from "../../../actions/storeProducts";
import { LinkButton } from "../../../editor/shell/ui";
import { UI_LANG, formatNumber, texts } from "../../../i18n";
import { DataTable, type DataColumn } from "../../../panel/components/DataTable";
import { ImageThumb } from "../../../panel/components/ImageInput";
import { CountTabs, FilterPanel, ListToolbar, Pager, SortMenu } from "../../../panel/components/ListChrome";
import { StoreChip } from "../../../panel/components/StoreChip";
import { listHref, parseList, queryOf, sortLink } from "../../../panel/lib/listState";
import { requireSession } from "../../../panel/lib/session";
import { majorFromMinor, storeAllows } from "../../../panel/lib/store";
import { storeAccess, storeSummary } from "../../../panel/lib/storeAccess";
import { money, moneyRange, storeDate } from "../../../panel/lib/storeFormat";
import { PRODUCT_SORT_VALUES, STOCK_FILTER_VALUES, VISIBILITY_VALUES, labelOf, storeLabels } from "../../../panel/lib/storeLabels";
import { STORE_HREF, storeItemHref } from "../../../panel/shell/model";
import { PageHeader } from "../../../panel/shell/PageHeader";
import { categoryTree } from "../../../panel/store/products/categoryTree";
import { COLUMN_COOKIE, columnsFrom, type ProductColumn } from "../../../panel/store/products/columns";
import { DoneNotice } from "../../../panel/store/products/DoneNotice";
import { InlineNumber } from "../../../panel/store/products/InlineCell";
import { PRODUCT_LIST, TYPE_FILTER, typeCountQuery, typeCounts } from "../../../panel/store/products/list";
import { BulkBar, ColumnMenu, MoreMenu, RowMenu } from "../../../panel/store/products/ListParts";
import { ListError, StoreNoAccess, StoreNotSetUp, storeErrorState } from "../../../panel/store/StoreStates";
import "../../../panel/store/products/products.css";

const T = texts({
    tr: {
        title: "Ürünler",
        add: "Ürün ekle",
        search: "Ürün, SKU, etiket ya da kategori ara",
        all: "Tümü",
        tabs: "Ürün türleri",
        filters: "Süzgeçler",
        visibility: "Görünürlük",
        stock: "Stok",
        categories: "Kategori",
        tags: "Etiket",
        onSale: "İndirim",
        onSaleOnly: "Yalnız indirimdekiler",
        featured: "Öne çıkan",
        featuredOnly: "Yalnız öne çıkanlar",
        name: "Ad",
        price: "Fiyat",
        type: "Tür",
        sku: "SKU",
        gtin: "GTIN",
        mpn: "MPN",
        menu: "İşlemler",
        count: (count: number) => `${formatNumber(count)} ürün`,
        variants: (count: number) => `${formatNumber(count)} varyant`,
        empty: "Henüz ürün yok",
        emptyText: "İlk ürününüzü ekleyin: ad, fiyat, görsel ve stok.",
        emptyType: "Bu türde ürün yok",
        noMatch: "Bu aramaya ya da süzgece uyan ürün yok.",
        importCsv: "İçe aktar",
        priceOf: (name: string) => `Fiyat: ${name}`,
        stockOf: (name: string) => `Stok: ${name}`,
        save: "Kaydet",
        scheduled: (date: string) => `${date} tarihinde`,
        unknownCurrency: "Mağazanın para birimi okunamadı.",
    },
    en: {
        title: "Products",
        add: "Add product",
        search: "Search products, SKUs, tags or categories",
        all: "All",
        tabs: "Product types",
        filters: "Filters",
        visibility: "Visibility",
        stock: "Stock",
        categories: "Category",
        tags: "Tag",
        onSale: "Sale",
        onSaleOnly: "On sale only",
        featured: "Featured",
        featuredOnly: "Featured only",
        name: "Name",
        price: "Price",
        type: "Type",
        sku: "SKU",
        gtin: "GTIN",
        mpn: "MPN",
        menu: "Actions",
        count: (count: number) => (count === 1 ? "1 product" : `${formatNumber(count)} products`),
        variants: (count: number) => (count === 1 ? "1 variant" : `${formatNumber(count)} variants`),
        empty: "No products yet",
        emptyText: "Add your first product: name, price, image and stock.",
        emptyType: "No products of this type",
        noMatch: "No products match this search or filter.",
        importCsv: "Import",
        priceOf: (name: string) => `Price: ${name}`,
        stockOf: (name: string) => `Stock: ${name}`,
        save: "Save",
        scheduled: (date: string) => `on ${date}`,
        unknownCurrency: "The store's currency couldn't be read.",
    },
});

export const metadata: Metadata = { title: T.title };

const BASE = STORE_HREF.products;
const BULK_FORM = "bulk-products";

/** Okunamayan ek okuma (sekme sayısı, kategoriler, etiketler) listeyi düşürmez */
const optional = async <V,>(read: () => Promise<V>, fallback: V): Promise<V> => {
    try {
        return await read();
    } catch (error) {
        if (isPeraflyError(error)) return fallback;
        throw error;
    }
};

/** Ürünün tek varyantı (seçeneksiz ürün); seçenekliyse `null` */
const single = (product: StoreProduct) => (product.optionNames.length === 0 && product.variants.length === 1 ? product.variants[0] : null);

export default async function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
    const access = await storeAccess();
    if (!storeAllows(access, "products")) return <StoreNoAccess area="products" />;
    const summary = await storeSummary();
    if (summary && !summary.setUp) return <StoreNotSetUp />;
    const { perafly } = await requireSession();
    const search = await searchParams;
    const state = parseList(search, PRODUCT_LIST);
    const counted = typeCountQuery(state);
    let page: StoreList<StoreProduct>;
    let other: StoreList<StoreProduct> | null;
    let categories: StoreCategory[];
    let tags: StoreTag[];
    try {
        // Süzgeç değerleri tanımla sınırlıdır; çok değerliler virgülle birleşir
        [page, other, categories, tags] = await Promise.all([
            perafly.store.admin.products.list(queryOf(state) as StoreProductQuery),
            optional<StoreList<StoreProduct> | null>(() => perafly.store.admin.products.list(counted.query as StoreProductQuery), null),
            optional(() => perafly.store.admin.categories.list(), []),
            optional(() => perafly.store.admin.tags(), []),
        ]);
    } catch (error) {
        const shown = storeErrorState(error, BASE, "products");
        if (shown) return shown;
        throw error;
    }
    const labels = storeLabels(UI_LANG);
    const mayWrite = storeAllows(access, "products", "write");
    const currency = summary?.currency ?? "";
    const filtered = Boolean(state.q) || Object.keys(state.filters).some((name) => name !== TYPE_FILTER);
    const typeTab = state.filters[TYPE_FILTER]?.[0] ?? "";
    const counts = typeCounts(state, page.total, other ? { type: counted.type, total: other.total } : null);
    const back = listHref(BASE, state, PRODUCT_LIST);
    const columns = columnsFrom((await cookies()).get(COLUMN_COOKIE)?.value);
    const shown = (column: ProductColumn) => columns.includes(column);
    const newHref = typeTab ? `${STORE_HREF.newProduct}?type=${encodeURIComponent(typeTab)}` : STORE_HREF.newProduct;

    const columnLabels: Record<ProductColumn, string> = { price: T.price, stock: T.stock, visibility: T.visibility, type: T.type, sku: T.sku, gtin: T.gtin, mpn: T.mpn };
    const tableColumns: DataColumn[] = [
        { key: "name", label: T.name, sort: sortLink(BASE, state, PRODUCT_LIST, "name") },
        ...(shown("price") ? [{ key: "price", label: T.price, end: true, sort: sortLink(BASE, state, PRODUCT_LIST, "price") }] : []),
        ...(shown("stock") ? [{ key: "stock", label: T.stock, end: true, sort: sortLink(BASE, state, PRODUCT_LIST, "stock") }] : []),
        ...(shown("visibility") ? [{ key: "visibility", label: T.visibility }] : []),
        ...(shown("type") ? [{ key: "type", label: T.type, narrow: true }] : []),
        ...(shown("sku") ? [{ key: "sku", label: T.sku, narrow: true }] : []),
        ...(shown("gtin") ? [{ key: "gtin", label: T.gtin, narrow: true }] : []),
        ...(shown("mpn") ? [{ key: "mpn", label: T.mpn, narrow: true }] : []),
        { key: "menu", label: T.menu, hidden: true },
    ];

    const priceCell = (product: StoreProduct) => {
        const variant = single(product);
        const sale = product.price.onSale ? <span className="pfk-chips"><span className="pfs-chip">{labels.onSale}</span></span> : null;
        if (variant && mayWrite && currency) {
            const value = majorFromMinor(variant.priceMinor, UI_LANG);
            return (
                <span className="pfp-cell">
                    {sale}
                    <InlineNumber key={`${product.id}:${value}`} action={setProductPrice} hidden={{ product: product.id }} name="price" defaultValue={value} currency={currency} label={T.priceOf(product.name)} saveLabel={T.save} />
                </span>
            );
        }
        return (
            <span className="pfp-cell">
                {sale}
                <span>{currency ? moneyRange(product.price.minMinor, product.price.maxMinor, currency) : ""}</span>
                {variant && variant.salePriceMinor !== null && currency ? <span className="pfp-sub">{money(variant.salePriceMinor, currency)}</span> : null}
            </span>
        );
    };

    const stockCell = (product: StoreProduct) => {
        const variant = single(product);
        const total = product.stockSummary.total;
        if (variant && variant.stock !== null && mayWrite) {
            return (
                <span className="pfp-cell">
                    <InlineNumber
                        key={`${product.id}:${variant.stock}`}
                        action={setProductStock}
                        hidden={{ product: product.id, variant: variant.id, expected: String(variant.stock) }}
                        name="stock"
                        defaultValue={String(variant.stock)}
                        label={T.stockOf(product.name)}
                        saveLabel={T.save}
                    />
                </span>
            );
        }
        if (product.stockSummary.unlimited && total === null) return <span title={labels.stockUnlimited}>∞</span>;
        if (total === 0) return <span className="pfp-out">{labels.outOfStock}</span>;
        return (
            <span className="pfp-cell">
                <span>{total === null ? "∞" : formatNumber(total)}</span>
                {product.stockSummary.unlimited && total !== null ? <span className="pfp-sub">+ ∞</span> : null}
            </span>
        );
    };

    const codeCell = (product: StoreProduct, part: "sku" | "gtin" | "mpn") => {
        const variant = single(product);
        if (variant) return <span className="pfp-code">{variant[part] ?? "—"}</span>;
        return <span className="pfp-sub pfp-code">{T.variants(product.variants.length)}</span>;
    };

    const rows = page.data.map((product) => {
        const cells = [
            <span key="name" className="pfp-name">
                <ImageThumb src={product.images[0]?.src ?? null} />
                <span className="pfp-name-text">
                    <span>{product.name}</span>
                    {product.optionNames.length ? <span className="pfp-sub">{T.variants(product.variants.length)}</span> : null}
                    {product.featured ? <span className="pfp-sub">{labels.featured}</span> : null}
                </span>
            </span>,
            ...(shown("price") ? [priceCell(product)] : []),
            ...(shown("stock") ? [stockCell(product)] : []),
            ...(shown("visibility")
                ? [
                      <span key="visibility" className="pfp-name-text">
                          <StoreChip kind="visibility" value={product.visibility} />
                          {product.visibility === "scheduled" && product.publishAt ? <span className="pfp-sub">{T.scheduled(storeDate(product.publishAt, true))}</span> : null}
                      </span>,
                  ]
                : []),
            ...(shown("type") ? [<span key="type" className="pfp-code">{labelOf(labels.productType, product.type)}</span>] : []),
            ...(shown("sku") ? [codeCell(product, "sku")] : []),
            ...(shown("gtin") ? [codeCell(product, "gtin")] : []),
            ...(shown("mpn") ? [codeCell(product, "mpn")] : []),
            <RowMenu key="menu" product={product} back={back} mayWrite={mayWrite} />,
        ];
        return { id: product.id, name: product.name, href: storeItemHref("product", product.id), cells };
    });

    return (
        <>
            <PageHeader
                title={T.title}
                subtitle={T.count(page.total)}
                actions={
                    mayWrite ? (
                        <>
                            <LinkButton href={STORE_HREF.importProducts} variant="outline">
                                {T.importCsv}
                            </LinkButton>
                            <LinkButton href={newHref} variant="dark">
                                {T.add}
                            </LinkButton>
                        </>
                    ) : null
                }
            />
            <DoneNotice search={search} />
            <ListError search={search} />
            <CountTabs
                base={BASE}
                state={state}
                spec={PRODUCT_LIST}
                name={TYPE_FILTER}
                label={T.tabs}
                tabs={[
                    { value: "", label: T.all, count: counts.all },
                    { value: "physical", label: labels.productType.physical, count: counts.physical },
                    { value: "service", label: labels.productType.service, count: counts.service },
                ]}
            />
            <ListToolbar base={BASE} state={state} spec={PRODUCT_LIST} placeholder={T.search}>
                <FilterPanel
                    base={BASE}
                    state={state}
                    spec={PRODUCT_LIST}
                    title={T.filters}
                    except={[TYPE_FILTER]}
                    groups={[
                        { name: "visibility", label: T.visibility, options: VISIBILITY_VALUES.map((value) => ({ value, label: labels.visibility[value] })) },
                        { name: "stock", label: T.stock, options: STOCK_FILTER_VALUES.map((value) => ({ value, label: labels.stockFilter[value] })) },
                        ...(categories.length
                            ? [{ name: "category", label: T.categories, options: categoryTree(categories).map(({ category, depth }) => ({ value: category.id, label: `${"— ".repeat(depth)}${category.name}`, count: category.productCount })) }]
                            : []),
                        ...(tags.length ? [{ name: "tag", label: T.tags, options: tags.slice(0, 50).map((entry) => ({ value: entry.tag, label: entry.tag, count: entry.count })) }] : []),
                        { name: "onSale", label: T.onSale, options: [{ value: "true", label: T.onSaleOnly }] },
                        { name: "featured", label: T.featured, options: [{ value: "true", label: T.featuredOnly }] },
                    ]}
                />
                <span className="pfc-tools-sep" aria-hidden="true" />
                <SortMenu base={BASE} state={state} spec={PRODUCT_LIST} options={PRODUCT_SORT_VALUES.map((value) => ({ value, label: labels.productSort[value] }))} />
                <ColumnMenu columns={columns} labels={columnLabels} back={back} />
                <MoreMenu exportHref={listHref(STORE_HREF.exportProducts, state, PRODUCT_LIST)} />
            </ListToolbar>
            {!currency && page.data.length ? <p className="pfp-hint">{T.unknownCurrency}</p> : null}
            <DataTable
                label={T.title}
                columns={tableColumns}
                rows={rows}
                bulkForm={BULK_FORM}
                bulk={<BulkBar id={BULK_FORM} back={back} mayWrite={mayWrite} tags={tags} categories={categories} />}
                empty={
                    <div className="pfc-empty">
                        <p className="pfc-empty-title">{filtered ? T.noMatch : typeTab ? T.emptyType : T.empty}</p>
                        {filtered ? null : <p className="pfc-empty-text">{T.emptyText}</p>}
                        {!filtered && mayWrite ? (
                            <div className="pfc-empty-action">
                                <LinkButton href={newHref} variant="dark">
                                    {T.add}
                                </LinkButton>
                            </div>
                        ) : null}
                    </div>
                }
            />
            <Pager base={BASE} state={state} spec={PRODUCT_LIST} total={page.total} shown={page.data.length} />
        </>
    );
}
