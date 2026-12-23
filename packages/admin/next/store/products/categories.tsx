/*
 * Kategoriler (`/admin/store/categories`): ağaç (en çok üç düzey), ürün sayıları; ekleme, düzenleme (ad, üst kategori,
 * görsel, SEO), kardeşler arasında yukarı ve aşağı taşıma, silme. Düzenleme paneli adresle açılır (`?edit=<kategori>`,
 * `?new=1&parent=<kategori>`): ../../../panel/store/products/CategorySheet.tsx. İşlemler
 * ../../../actions/storeProducts.ts'tedir; hepsi formdur, JavaScript'siz çalışır.
 */
import type { Metadata } from "next";
import { canMedia, type StoreCategory } from "@perafly/site";
import { deleteCategory, moveCategory } from "../../../actions/storeProducts";
import { Icon } from "../../../editor/icons";
import { Link } from "../../../editor/shell/Link";
import { LinkButton } from "../../../editor/shell/ui";
import { formatNumber, texts } from "../../../i18n";
import { ActionForm, SubmitButton } from "../../../panel/components/ActionForm";
import { ConfirmIconSubmit } from "../../../panel/components/ConfirmSubmit";
import { DataTable } from "../../../panel/components/DataTable";
import { requireSession } from "../../../panel/lib/session";
import { storeAllows } from "../../../panel/lib/store";
import { storeAccess, storeSummary } from "../../../panel/lib/storeAccess";
import { STORE_HREF } from "../../../panel/shell/model";
import { PageHeader } from "../../../panel/shell/PageHeader";
import { CategorySheet } from "../../../panel/store/products/CategorySheet";
import { MAX_DEPTH, categoryTree, edgesOf } from "../../../panel/store/products/categoryTree";
import { DoneNotice } from "../../../panel/store/products/DoneNotice";
import { StoreNoAccess, StoreNotSetUp, storeErrorState } from "../../../panel/store/StoreStates";
import "../../../panel/store/products/products.css";

const T = texts({
    tr: {
        title: "Kategoriler",
        products: "Ürünler",
        name: "Ad",
        count: "Ürün",
        tools: "İşlemler",
        add: "Kategori ekle",
        addChild: (name: string) => `Alt kategori ekle: ${name}`,
        up: (name: string) => `Yukarı taşı: ${name}`,
        down: (name: string) => `Aşağı taşı: ${name}`,
        delete: (name: string) => `Sil: ${name}`,
        deleteQuestion: (name: string) => `"${name}" silinsin mi? Ürünler bu kategoriden çıkar, alt kategorileri bir düzey yukarı taşınır.`,
        empty: "Henüz kategori yok",
        emptyText: "Kategoriler ürünleri vitrinde gruplar.",
    },
    en: {
        title: "Categories",
        products: "Products",
        name: "Name",
        count: "Products",
        tools: "Actions",
        add: "Add category",
        addChild: (name: string) => `Add subcategory: ${name}`,
        up: (name: string) => `Move up: ${name}`,
        down: (name: string) => `Move down: ${name}`,
        delete: (name: string) => `Delete ${name}`,
        deleteQuestion: (name: string) => `Delete "${name}"? Products leave this category and its subcategories move up a level.`,
        empty: "No categories yet",
        emptyText: "Categories group products on the storefront.",
    },
});

export const metadata: Metadata = { title: T.title };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const editHref = (id: string) => `${STORE_HREF.categories}?edit=${encodeURIComponent(id)}`;
const newHref = (parent?: string) => `${STORE_HREF.categories}?new=1${parent ? `&parent=${encodeURIComponent(parent)}` : ""}`;

function MoveButton({ category, direction, disabled }: { category: StoreCategory; direction: "up" | "down"; disabled: boolean }) {
    const label = direction === "up" ? T.up(category.name) : T.down(category.name);
    return (
        <ActionForm action={moveCategory}>
            <input type="hidden" name="category" value={category.id} />
            <input type="hidden" name="direction" value={direction} />
            <SubmitButton className="pfs-ibtn" aria-label={label} title={label} disabled={disabled}>
                <Icon name={direction === "up" ? "arrowUp" : "arrowDown"} size={16} />
            </SubmitButton>
        </ActionForm>
    );
}

export default async function CategoriesPage({ searchParams }: Props) {
    const access = await storeAccess();
    if (!storeAllows(access, "products")) return <StoreNoAccess area="products" />;
    const summary = await storeSummary();
    if (summary && !summary.setUp) return <StoreNotSetUp />;
    const { perafly, session } = await requireSession();
    const search = await searchParams;
    let categories: StoreCategory[];
    try {
        categories = await perafly.store.admin.categories.list();
    } catch (error) {
        const shown = storeErrorState(error, STORE_HREF.categories, "products");
        if (shown) return shown;
        throw error;
    }
    const mayWrite = storeAllows(access, "products", "write");
    const editId = typeof search.edit === "string" ? search.edit : "";
    const editing = mayWrite && editId ? categories.find((category) => category.id === editId) ?? null : null;
    const adding = mayWrite && search.new === "1";
    const parentId = typeof search.parent === "string" ? search.parent : null;
    const tree = categoryTree(categories);

    return (
        <>
            <PageHeader
                title={T.title}
                crumbs={[{ label: T.products, href: STORE_HREF.products }, { label: T.title }]}
                actions={
                    mayWrite ? (
                        <LinkButton href={newHref()} icon="plus">
                            {T.add}
                        </LinkButton>
                    ) : null
                }
            />
            <DoneNotice search={search} />
            <DataTable
                label={T.title}
                columns={[
                    { key: "name", label: T.name },
                    { key: "count", label: T.count, end: true },
                    ...(mayWrite ? [{ key: "tools", label: T.tools, hidden: true, end: true }] : []),
                ]}
                rows={tree.map(({ category, depth }) => {
                    const edges = edgesOf(categories, category.id);
                    return {
                        id: category.id,
                        name: category.name,
                        href: mayWrite ? editHref(category.id) : undefined,
                        cells: [
                            <span key="name" className="pfp-cat-name" style={{ paddingInlineStart: depth * 24 }}>
                                <Icon name="folder" size={16} />
                                {category.name}
                            </span>,
                            formatNumber(category.productCount),
                            ...(mayWrite
                                ? [
                                      <span key="tools" className="pfp-cat-tools">
                                          <MoveButton category={category} direction="up" disabled={edges.first} />
                                          <MoveButton category={category} direction="down" disabled={edges.last} />
                                          {depth < MAX_DEPTH ? (
                                              <Link className="pfs-ibtn" href={newHref(category.id)} aria-label={T.addChild(category.name)} title={T.addChild(category.name)}>
                                                  <Icon name="plus" size={16} />
                                              </Link>
                                          ) : null}
                                          <ActionForm action={deleteCategory}>
                                              <input type="hidden" name="category" value={category.id} />
                                              <ConfirmIconSubmit icon="trash" label={T.delete(category.name)} message={T.deleteQuestion(category.name)} />
                                          </ActionForm>
                                      </span>,
                                  ]
                                : []),
                        ],
                    };
                })}
                empty={
                    <div className="pfc-empty">
                        <p className="pfc-empty-title">{T.empty}</p>
                        <p className="pfc-empty-text">{T.emptyText}</p>
                    </div>
                }
            />
            {editing || adding ? <CategorySheet all={categories} category={editing} parentId={adding ? parentId : null} mayUpload={canMedia(session.grants, true)} /> : null}
        </>
    );
}
