/*
 * Ayarlar → Mağaza → Ödeme adımı (`/admin/settings/store/checkout`): en düşük sipariş tutarı, bülten onayı, adreslerin
 * varsayılan ülkesi, müşteriden istenen ek alanlar ve mağaza politikaları. Sayfanın formu `checkout` grubunu bütünüyle
 * gönderir (ek alanlar okunan ayarlardan olduğu gibi geri gider); ek alanlar yan pencerede eklenir, düzenlenir ve silinir
 * (`?field=%24new`, `?field=<ad>`), her biri yine `checkout` grubunu tek bir PATCH ile gönderir
 * (../../../actions/storeSettings.ts).
 *
 * Kullanım şartları bağlantısı verilince ödeme adımı müşteriden şartları kabul etmesini ister (API `acceptPolicies`).
 */
import type { Metadata } from "next";
import type { StoreExtraField, StoreSettings } from "@perafly/site";
import { deleteStoreExtraField, saveStoreCheckout, saveStoreExtraField } from "../../../actions/storeSettings";
import { LinkButton } from "../../../editor/shell/ui";
import { UI_LANG, texts } from "../../../i18n";
import { ActionForm, Input, Select } from "../../../panel/components/ActionForm";
import { DataTable } from "../../../panel/components/DataTable";
import { SideSheet } from "../../../panel/components/EditorSheet";
import { MoneyInput } from "../../../panel/components/StoreInputs";
import { storeLabels } from "../../../panel/lib/storeLabels";
import { storeSettingsPage } from "../../../panel/shell/model";
import { SettingsSection } from "../../../panel/settings/parts";
import { Check, TextArea } from "../../../panel/store/settings/Controls";
import { countryOptions } from "../../../panel/store/settings/countries";
import { EXTRA_FIELDS_MAX, EXTRA_FIELD_TYPES, POLICY_KEYS } from "../../../panel/store/settings/forms";
import { DoneNotice, EmptyList, SaveFoot, SheetActions, queryValue, type SearchParams } from "../../../panel/store/settings/parts";
import { StoreSettingsFrame } from "../../../panel/store/settings/StoreSettingsFrame";

const T = texts({
    tr: {
        description: "Müşterinin ödeme adımında gördükleri ve ondan istenenler.",
        minimum: "En düşük sipariş tutarı",
        minEnabled: "En düşük tutar iste",
        minEnabledHint: "Sepetin ara toplamı bu tutara ulaşmadan müşteri ödemeye geçemez.",
        minAmount: "Tutar",
        page: "Ödeme sayfası",
        newsletter: "Bülten onay kutusu göster",
        newsletterHint: "Müşteri ödeme adımında e-posta bültenine katılmayı seçebilir; seçimi siparişte ve müşteri kaydında durur.",
        newsletterLabel: "Kutunun yazısı",
        newsletterLabelHint: "Boş bırakırsanız varsayılan yazı gösterilir.",
        newsletterChecked: "Kutu işaretli gelsin",
        country: "Adreslerde varsayılan ülke",
        countryHint: "Adres formunda önce seçili gelen ülke.",
        extra: "Ek alanlar",
        extraText: "Müşteriden siparişle birlikte istenen bilgiler (hediye notu, fatura unvanı…). Yanıtlar siparişin ayrıntısında görünür.",
        addField: "Alan ekle",
        noFields: "Ek alan yok",
        noFieldsText: "Ödeme adımında yalnız iletişim ve adres bilgileri istenir.",
        fieldsTable: "Ödeme adımının ek alanları",
        label: "Etiket",
        type: "Tür",
        required: "Zorunlu",
        yes: "Evet",
        no: "Hayır",
        fieldName: "Alan adı",
        maxFields: "En çok 10 ek alan olabilir.",
        policies: "Mağaza politikaları",
        policiesText: "Ödeme adımında bağlantı olarak gösterilir. Sitenin bir sayfasını (/iade) ya da https:// ile başlayan bir adres yazın. Kullanım şartları verilince müşteri onları kabul etmeden ödeyemez.",
        newField: "Ek alan ekle",
        editField: "Ek alanı düzenle",
        labelHint: "Müşterinin gördüğü soru ya da başlık.",
        nameHint: "Siparişteki yanıtın anahtarı. Boş bırakırsanız etiketten türetilir; sonradan değişmez.",
        nameFixed: "Alan adı değişmez: siparişlerdeki yanıtlar bu adla durur.",
        options: "Seçenekler",
        optionsHint: "Her satıra bir seçenek.",
        requiredLabel: "Müşteri bu alanı doldurmadan ödeyemesin",
        delete: "Sil",
        confirmDelete: "Bu ek alan silinsin mi? Eski siparişlerdeki yanıtlar kalır.",
    },
    en: {
        description: "What customers see at checkout and what they're asked for.",
        minimum: "Minimum order amount",
        minEnabled: "Require a minimum amount",
        minEnabledHint: "Customers can't go on to payment until the cart subtotal reaches this amount.",
        minAmount: "Amount",
        page: "Checkout page",
        newsletter: "Show a newsletter checkbox",
        newsletterHint: "Customers can choose to join the email newsletter at checkout; the choice is kept on the order and the customer.",
        newsletterLabel: "Checkbox text",
        newsletterLabelHint: "Leave empty to show the default text.",
        newsletterChecked: "Checked by default",
        country: "Default country for addresses",
        countryHint: "The country selected first in the address form.",
        extra: "Extra fields",
        extraText: "Information customers are asked for with their order (a gift note, an invoice name…). Answers appear on the order's details.",
        addField: "Add field",
        noFields: "No extra fields",
        noFieldsText: "Checkout asks only for contact and address details.",
        fieldsTable: "Checkout extra fields",
        label: "Label",
        type: "Type",
        required: "Required",
        yes: "Yes",
        no: "No",
        fieldName: "Field name",
        maxFields: "There can be at most 10 extra fields.",
        policies: "Store policies",
        policiesText: "Shown as links at checkout. Enter a page on your site (/returns) or an address starting with https://. When terms of service are set, customers must accept them before paying.",
        newField: "Add extra field",
        editField: "Edit extra field",
        labelHint: "The question or title the customer sees.",
        nameHint: "The key of the answer on the order. Leave empty to derive it from the label; it can't change later.",
        nameFixed: "The field name can't change: answers on orders are kept under this name.",
        options: "Options",
        optionsHint: "One option per line.",
        requiredLabel: "Customers can't pay without filling this in",
        delete: "Delete",
        confirmDelete: "Delete this extra field? Answers on past orders stay.",
    },
});

export const metadata: Metadata = { title: storeSettingsPage("checkout", UI_LANG).label };

const FORM = "store-checkout";
const FIELD_FORM = "store-extra-field";
const HREF = storeSettingsPage("checkout", UI_LANG).href;
const fieldHref = (name: string) => `${HREF}?field=${encodeURIComponent(name)}#extra`;
/** Yeni alanın penceresi: `$` bir alanın adında olamaz (`^[a-z][a-zA-Z0-9_]{0,63}$`), `new` adlı bir alanla çakışmaz */
const NEW_FIELD = "$new";

function CheckoutForm({ settings, mayEdit }: { settings: StoreSettings; mayEdit: boolean }) {
    const labels = storeLabels(UI_LANG);
    const { checkout } = settings;
    const values = {
        minEnabled: checkout.minSubtotalMinor !== null,
        minSubtotal: checkout.minSubtotalMinor,
        "newsletter.enabled": checkout.newsletter.enabled,
        "newsletter.label": checkout.newsletter.label ?? "",
        "newsletter.checked": checkout.newsletter.checked,
        defaultCountry: checkout.defaultCountry,
        policies: checkout.policies,
    };
    const disabled = !mayEdit;
    const canAdd = mayEdit && checkout.extraFields.length < EXTRA_FIELDS_MAX;
    const add = canAdd ? (
        <LinkButton href={fieldHref(NEW_FIELD)} variant="outline" size="sm" icon="plus">
            {T.addField}
        </LinkButton>
    ) : null;
    return (
        <ActionForm id={FORM} action={saveStoreCheckout} className="pft-store-form pfss-kinds" track={mayEdit ? JSON.stringify(values) : undefined}>
            <SettingsSection title={T.minimum} id="minimum">
                <div className="pft-form">
                    <Check name="minEnabled" label={T.minEnabled} hint={T.minEnabledHint} defaultChecked={values.minEnabled} disabled={disabled} toggle />
                    <div className="pfss-when-min">
                        <MoneyInput name="minSubtotal" currency={settings.currency} defaultMinor={values.minSubtotal} label={T.minAmount} disabled={disabled} />
                    </div>
                </div>
            </SettingsSection>
            <SettingsSection title={T.page} id="page">
                <div className="pft-form">
                    <Check name="newsletter.enabled" label={T.newsletter} hint={T.newsletterHint} defaultChecked={values["newsletter.enabled"]} disabled={disabled} toggle />
                    <div className="pft-form pfss-when-newsletter">
                        <Input label={T.newsletterLabel} name="newsletter.label" maxLength={200} defaultValue={values["newsletter.label"]} hint={T.newsletterLabelHint} disabled={disabled} />
                        <Check name="newsletter.checked" label={T.newsletterChecked} defaultChecked={values["newsletter.checked"]} disabled={disabled} />
                    </div>
                    <Select label={T.country} name="defaultCountry" defaultValue={values.defaultCountry} hint={T.countryHint} disabled={disabled}>
                        {countryOptions(UI_LANG).map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </Select>
                </div>
            </SettingsSection>
            <SettingsSection title={T.extra} id="extra">
                <p className="pft-desc">{T.extraText}</p>
                {checkout.extraFields.length && add ? <div className="pfss-table-tools">{add}</div> : null}
                <DataTable
                    label={T.fieldsTable}
                    columns={[
                        { key: "label", label: T.label },
                        { key: "type", label: T.type },
                        { key: "required", label: T.required },
                        { key: "name", label: T.fieldName, narrow: true },
                    ]}
                    rows={checkout.extraFields.map((field) => ({
                        id: field.name,
                        name: field.label,
                        href: mayEdit ? fieldHref(field.name) : undefined,
                        cells: [field.label, labels.extraFieldType[field.type], field.required ? T.yes : T.no, <code key="name" className="pft-code">{field.name}</code>],
                    }))}
                    empty={<EmptyList title={T.noFields} text={T.noFieldsText} action={add} />}
                />
                {mayEdit && !canAdd ? <p className="pft-desc">{T.maxFields}</p> : null}
            </SettingsSection>
            <SettingsSection title={T.policies} id="policies">
                <p className="pft-desc">{T.policiesText}</p>
                <div className="pft-form">
                    {POLICY_KEYS.map((key) => (
                        <Input
                            key={key}
                            label={labels.policy[key]}
                            name={`policies.${key}`}
                            type="text"
                            autoComplete="off"
                            spellCheck={false}
                            maxLength={2048}
                            defaultValue={values.policies[key] ?? ""}
                            disabled={disabled}
                        />
                    ))}
                </div>
            </SettingsSection>
            <SaveFoot mayEdit={mayEdit} />
        </ActionForm>
    );
}

/** Ek alanın yan penceresi: yeni (`field` null) ya da var olan */
function ExtraFieldSheet({ field }: { field: StoreExtraField | null }) {
    const labels = storeLabels(UI_LANG);
    const closeHref = `${HREF}#extra`;
    return (
        <SideSheet
            title={field ? T.editField : T.newField}
            closeHref={closeHref}
            footer={
                <SheetActions
                    form={FIELD_FORM}
                    remove={field ? { action: deleteStoreExtraField, name: "original", value: field.name, confirm: T.confirmDelete, label: T.delete } : undefined}
                />
            }
        >
            <ActionForm id={FIELD_FORM} action={saveStoreExtraField} className="pft-form pfss-kinds">
                {field ? <input type="hidden" name="original" value={field.name} /> : null}
                <Input label={T.label} name="label" maxLength={120} required defaultValue={field?.label ?? ""} hint={T.labelHint} autoFocus />
                {field ? (
                    <Input label={T.fieldName} name="name" defaultValue={field.name} hint={T.nameFixed} readOnly />
                ) : (
                    <Input label={T.fieldName} name="name" maxLength={64} pattern="[a-z][a-zA-Z0-9_]{0,63}" autoComplete="off" spellCheck={false} hint={T.nameHint} />
                )}
                <Select label={T.type} name="type" defaultValue={field?.type ?? "text"}>
                    {EXTRA_FIELD_TYPES.map((type) => (
                        <option key={type} value={type}>
                            {labels.extraFieldType[type]}
                        </option>
                    ))}
                </Select>
                <div className="pfss-when-select">
                    <TextArea label={T.options} name="options" rows={4} defaultValue={(field?.options ?? []).join("\n")} hint={T.optionsHint} />
                </div>
                <Check name="required" label={T.requiredLabel} defaultChecked={field?.required ?? false} />
            </ActionForm>
        </SideSheet>
    );
}

export default async function StoreCheckoutSettings({ searchParams }: { searchParams: SearchParams }) {
    const query = await searchParams;
    const open = queryValue(query, "field");
    const done = queryValue(query, "done");
    return (
        <StoreSettingsFrame page="checkout" description={T.description}>
            {(settings, mayEdit) => {
                const field = open && open !== NEW_FIELD ? (settings.checkout.extraFields.find((entry) => entry.name === open) ?? null) : null;
                const sheet = mayEdit && open && (open === NEW_FIELD ? settings.checkout.extraFields.length < EXTRA_FIELDS_MAX : field);
                return (
                    <>
                        <DoneNotice done={done} />
                        <CheckoutForm settings={settings} mayEdit={mayEdit} />
                        {sheet ? <ExtraFieldSheet field={field} /> : null}
                    </>
                );
            }}
        </StoreSettingsFrame>
    );
}
