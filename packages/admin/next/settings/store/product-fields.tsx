/*
 * Ayarlar → Mağaza → Ürün alanları (`/admin/settings/store/product-fields`): bütün ürünlerde görünen ek alanlar
 * (malzeme, bakım talimatı, garanti süresi…), veri katmanının alan dilinde (SDK `StoreProductField`). Alanlar bir
 * tablodadır; biri yan pencerede eklenir, düzenlenir ve silinir (`?field=%24new`, `?field=<ad>`). Her kayıt alanların
 * listesini bütünüyle gönderir (`productFields`, ../../../actions/storeSettings.ts).
 *
 * Panelde yeni alan için basit türler seçilir (../../../panel/store/settings/forms.ts `PRODUCT_FIELD_TYPES`); CLI ya da
 * API ile eklenmiş öteki türler (liste, nesne…) tabloda görünür ve düzenlenince türe özgü ayarları korunur. Var olan
 * alanın adı ve türü değişmez (API türün değişmesini reddeder). `public: false` alan vitrine çıkmaz.
 */
import type { Metadata } from "next";
import type { StoreProductField, StoreSettings } from "@perafly/site";
import { deleteStoreProductField, saveStoreProductField } from "../../../actions/storeSettings";
import { LinkButton } from "../../../editor/shell/ui";
import { UI_LANG, texts } from "../../../i18n";
import { ActionForm, Input, Select } from "../../../panel/components/ActionForm";
import { DataTable } from "../../../panel/components/DataTable";
import { SideSheet } from "../../../panel/components/EditorSheet";
import { storeSettingsPage } from "../../../panel/shell/model";
import { SettingsSection } from "../../../panel/settings/parts";
import { Check, TextArea } from "../../../panel/store/settings/Controls";
import { PRODUCT_FIELDS_MAX, PRODUCT_FIELD_TYPES } from "../../../panel/store/settings/forms";
import { DoneNotice, EmptyList, SheetActions, queryValue, type SearchParams } from "../../../panel/store/settings/parts";
import { StoreSettingsFrame } from "../../../panel/store/settings/StoreSettingsFrame";

const T = texts({
    tr: {
        description: "Her üründe doldurulan ek bilgiler: malzeme, bakım talimatı, garanti süresi…",
        fields: "Alanlar",
        fieldsText: "Ürün düzenleyicisinde her ürün için gösterilir. Vitrine açık alanlar sitenin ürün sayfasında okunabilir.",
        add: "Alan ekle",
        none: "Ürün alanı yok",
        noneText: "Ürünler ad, açıklama, fiyat ve stok gibi standart alanlarla satılır. Ek bilgi için bir alan ekleyin.",
        table: "Ürün alanları",
        label: "Etiket",
        name: "Alan adı",
        type: "Tür",
        required: "Zorunlu",
        storefront: "Vitrin",
        shown: "Açık",
        hidden: "Gizli",
        yes: "Evet",
        no: "Hayır",
        max: "En çok 30 ürün alanı olabilir.",
        newField: "Ürün alanı ekle",
        editField: "Ürün alanını düzenle",
        labelHint: "Ürün düzenleyicisinde görünen ad.",
        nameHint: "Sitenin kodunun okuduğu anahtar. Boş bırakırsanız etiketten türetilir; sonradan değişmez.",
        nameFixed: "Alan adı ve türü değişmez: ürünlerdeki değerler bu adla durur.",
        help: "Açıklama",
        helpHint: "Alanın altında küçük yazıyla gösterilir.",
        options: "Seçenekler",
        optionsHint: "Her satıra bir seçenek.",
        requiredLabel: "Ürün bu alan doldurulmadan kaydedilmesin",
        publicLabel: "Vitrinde göster",
        publicHint: "Kapalıysa değer yalnız panelde görünür; sitenin vitrinine çıkmaz.",
        delete: "Sil",
        confirmDelete: "Bu alan silinsin mi? Ürünlerdeki değerleri artık gösterilmez.",
        types: {
            text: "Kısa metin",
            richtext: "Zengin metin",
            number: "Sayı",
            boolean: "Evet / hayır",
            date: "Tarih",
            select: "Seçim listesi",
            image: "Görsel",
            link: "Bağlantı",
            json: "JSON",
            file: "Dosya",
            relation: "İlişki",
            object: "Alan grubu",
            list: "Liste",
            blocks: "Bloklar",
        } as Record<string, string>,
    },
    en: {
        description: "Extra details filled in on every product: material, care instructions, warranty period…",
        fields: "Fields",
        fieldsText: "Shown for every product in the product editor. Fields open to the storefront can be read on the site's product page.",
        add: "Add field",
        none: "No product fields",
        noneText: "Products are sold with standard fields like name, description, price and stock. Add a field for extra details.",
        table: "Product fields",
        label: "Label",
        name: "Field name",
        type: "Type",
        required: "Required",
        storefront: "Storefront",
        shown: "Shown",
        hidden: "Hidden",
        yes: "Yes",
        no: "No",
        max: "There can be at most 30 product fields.",
        newField: "Add product field",
        editField: "Edit product field",
        labelHint: "The name shown in the product editor.",
        nameHint: "The key your site's code reads. Leave empty to derive it from the label; it can't change later.",
        nameFixed: "The field name and type can't change: values on products are kept under this name.",
        help: "Help text",
        helpHint: "Shown in small text under the field.",
        options: "Options",
        optionsHint: "One option per line.",
        requiredLabel: "Products can't be saved without this field",
        publicLabel: "Show on the storefront",
        publicHint: "When off, the value is only shown in the panel; it isn't sent to the site's storefront.",
        delete: "Delete",
        confirmDelete: "Delete this field? Its values on products won't be shown any more.",
        types: {
            text: "Short text",
            richtext: "Rich text",
            number: "Number",
            boolean: "Yes / no",
            date: "Date",
            select: "Dropdown",
            image: "Image",
            link: "Link",
            json: "JSON",
            file: "File",
            relation: "Relation",
            object: "Field group",
            list: "List",
            blocks: "Blocks",
        } as Record<string, string>,
    },
});

export const metadata: Metadata = { title: storeSettingsPage("product-fields", UI_LANG).label };

const FIELD_FORM = "store-product-field";
const HREF = storeSettingsPage("product-fields", UI_LANG).href;
const fieldHref = (name: string) => `${HREF}?field=${encodeURIComponent(name)}`;
/** Yeni alanın penceresi: `$` bir alanın adında olamaz (`^[a-z][a-zA-Z0-9_]{0,63}$`), `new` adlı bir alanla çakışmaz */
const NEW_FIELD = "$new";
const typeName = (type: string): string => T.types[type] ?? type;

function FieldsSection({ settings, mayEdit }: { settings: StoreSettings; mayEdit: boolean }) {
    const fields = settings.productFields;
    const canAdd = mayEdit && fields.length < PRODUCT_FIELDS_MAX;
    const add = canAdd ? (
        <LinkButton href={fieldHref(NEW_FIELD)} variant="outline" size="sm" icon="plus">
            {T.add}
        </LinkButton>
    ) : null;
    return (
        <SettingsSection title={T.fields} id="fields">
            <p className="pft-desc">{T.fieldsText}</p>
            {fields.length && add ? <div className="pfss-table-tools">{add}</div> : null}
            <DataTable
                label={T.table}
                columns={[
                    { key: "label", label: T.label },
                    { key: "type", label: T.type },
                    { key: "required", label: T.required, narrow: true },
                    { key: "storefront", label: T.storefront },
                    { key: "name", label: T.name, narrow: true },
                ]}
                rows={fields.map((field) => ({
                    id: field.name,
                    name: field.label ?? field.name,
                    href: mayEdit ? fieldHref(field.name) : undefined,
                    cells: [
                        field.label ?? field.name,
                        typeName(field.type),
                        field.required ? T.yes : T.no,
                        <span key="public" className={field.public === false ? "pfc-status pfk-tone-muted" : "pfc-status pfk-tone-success"}>
                            {field.public === false ? T.hidden : T.shown}
                        </span>,
                        <code key="name" className="pft-code">
                            {field.name}
                        </code>,
                    ],
                }))}
                empty={<EmptyList title={T.none} text={T.noneText} action={add} />}
            />
            {mayEdit && !canAdd ? <p className="pft-desc">{T.max}</p> : null}
        </SettingsSection>
    );
}

function FieldSheet({ field }: { field: StoreProductField | null }) {
    return (
        <SideSheet
            title={field ? T.editField : T.newField}
            closeHref={HREF}
            footer={<SheetActions form={FIELD_FORM} remove={field ? { action: deleteStoreProductField, name: "original", value: field.name, confirm: T.confirmDelete, label: T.delete } : undefined} />}
        >
            <ActionForm id={FIELD_FORM} action={saveStoreProductField} className="pft-form pfss-kinds">
                {field ? <input type="hidden" name="original" value={field.name} /> : null}
                <Input label={T.label} name="label" maxLength={80} required defaultValue={field?.label ?? ""} hint={T.labelHint} autoFocus />
                {field ? (
                    <>
                        <Input label={T.name} name="name" defaultValue={field.name} hint={T.nameFixed} readOnly />
                        <Input label={T.type} name="typeShown" defaultValue={typeName(field.type)} readOnly />
                    </>
                ) : (
                    <>
                        <Input label={T.name} name="name" maxLength={64} pattern="[a-z][a-zA-Z0-9_]{0,63}" autoComplete="off" spellCheck={false} hint={T.nameHint} />
                        <Select label={T.type} name="type" defaultValue="text">
                            {PRODUCT_FIELD_TYPES.map((type) => (
                                <option key={type} value={type}>
                                    {typeName(type)}
                                </option>
                            ))}
                        </Select>
                    </>
                )}
                <TextArea label={T.help} name="help" maxLength={300} rows={2} defaultValue={field?.help ?? ""} hint={T.helpHint} />
                {!field || field.type === "select" ? (
                    <div className={field ? undefined : "pfss-when-select"}>
                        <TextArea label={T.options} name="options" rows={4} defaultValue={(field?.options ?? []).join("\n")} hint={T.optionsHint} />
                    </div>
                ) : null}
                <Check name="required" label={T.requiredLabel} defaultChecked={field?.required ?? false} />
                <Check name="public" label={T.publicLabel} hint={T.publicHint} defaultChecked={field ? field.public !== false : true} toggle />
            </ActionForm>
        </SideSheet>
    );
}

export default async function StoreProductFieldsSettings({ searchParams }: { searchParams: SearchParams }) {
    const query = await searchParams;
    const open = queryValue(query, "field");
    const done = queryValue(query, "done");
    return (
        <StoreSettingsFrame page="product-fields" description={T.description}>
            {(settings, mayEdit) => {
                const field = open && open !== NEW_FIELD ? (settings.productFields.find((entry) => entry.name === open) ?? null) : null;
                const sheet = mayEdit && open && (open === NEW_FIELD ? settings.productFields.length < PRODUCT_FIELDS_MAX : field);
                return (
                    <>
                        <DoneNotice done={done} />
                        <FieldsSection settings={settings} mayEdit={mayEdit} />
                        {sheet ? <FieldSheet field={field} /> : null}
                    </>
                );
            }}
        </StoreSettingsFrame>
    );
}
