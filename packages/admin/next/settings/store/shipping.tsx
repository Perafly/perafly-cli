/*
 * Ayarlar → Mağaza → Gönderim (`/admin/settings/store/shipping`): gönderim seçenekleri ve mağazadan teslim alma.
 *
 * Seçenekler bir tablodadır; biri yan pencerede eklenir ya da düzenlenir (`?option=new`, `?option=shp_…`) ve orada
 * silinir. Ücret kuralı üç türlüdür: sabit ücret (isteğe bağlı ürün başına ek), ağırlığa göre dilimler, ücretsiz; sabit
 * ve ağırlıklıda belli bir tutarın üstü ücretsiz olabilir. Her kayıt seçeneklerin listesini bütünüyle gönderir
 * (`shippingOptions`, ../../../actions/storeSettings.ts). Teslim alma kendi formudur (`pickup` grubu).
 */
import type { Metadata } from "next";
import type { StoreSettings, StoreShippingOption } from "@perafly/site";
import { deleteStoreShippingOption, saveStorePickup, saveStoreShippingOption } from "../../../actions/storeSettings";
import { LinkButton } from "../../../editor/shell/ui";
import { UI_LANG, formatNumber, texts } from "../../../i18n";
import { ActionForm, Input } from "../../../panel/components/ActionForm";
import { DataTable } from "../../../panel/components/DataTable";
import { SideSheet } from "../../../panel/components/EditorSheet";
import { MoneyInput, TagInput } from "../../../panel/components/StoreInputs";
import { money } from "../../../panel/lib/storeFormat";
import { storeLabels } from "../../../panel/lib/storeLabels";
import { storeSettingsPage } from "../../../panel/shell/model";
import { SettingsSection } from "../../../panel/settings/parts";
import { CellInput, Check, Choice, TextArea } from "../../../panel/store/settings/Controls";
import { COUNTRY_CODES, countryList } from "../../../panel/store/settings/countries";
import { COUNTRIES_MAX, SHIPPING_KINDS, SHIPPING_OPTIONS_MAX, tierRows } from "../../../panel/store/settings/forms";
import { DoneNotice, EmptyList, SaveFoot, SheetActions, queryValue, type SearchParams } from "../../../panel/store/settings/parts";
import { StoreSettingsFrame } from "../../../panel/store/settings/StoreSettingsFrame";

const T = texts({
    tr: {
        description: "Siparişlerin müşteriye nasıl ulaştığı: gönderim seçenekleri, ücretleri ve mağazadan teslim alma.",
        options: "Gönderim seçenekleri",
        optionsText: "Müşteri ödeme adımında adresine uyan açık seçeneklerden birini seçer.",
        add: "Gönderim seçeneği ekle",
        none: "Gönderim seçeneği yok",
        noneText: "Fiziksel ürünler bir gönderim seçeneği olmadan sipariş edilemez. İlk seçeneği ekleyin.",
        table: "Gönderim seçenekleri",
        name: "Ad",
        rule: "Ücret",
        countries: "Ülkeler",
        status: "Durum",
        on: "Açık",
        off: "Kapalı",
        everywhere: "Bütün ülkeler",
        perItem: (amount: string) => `+ ürün başına ${amount}`,
        freeAbove: (amount: string) => `${amount} üstü ücretsiz`,
        tiers: (count: number) => `${formatNumber(count)} ağırlık dilimi`,
        max: "En çok 20 gönderim seçeneği olabilir.",
        newOption: "Gönderim seçeneği ekle",
        editOption: "Gönderim seçeneğini düzenle",
        nameHint: "Müşterinin ödeme adımında gördüğü ad (ör. Standart kargo).",
        kind: "Ücret kuralı",
        flatHint: "Her siparişe bir kez eklenen ücret; isteğe bağlı olarak ürün başına ek ücret.",
        weightHint: "Siparişteki ürünlerin toplam ağırlığına göre dilimli ücret.",
        freeHint: "Bu seçenekle gönderim her zaman ücretsiz.",
        flat: "Ücret",
        perItemLabel: "Ürün başına ek ücret",
        perItemHint: "Her fiziksel ürün için eklenir; boş bırakırsanız yoktur.",
        tierTable: "Ağırlık dilimleri",
        tierText: "Toplam ağırlık bir dilimin sınırına kadarsa o dilimin ücreti alınır. Sınırı boş dilim sınırsızdır (en ağır siparişler). Satırı boş bırakırsanız dilim yoktur.",
        upTo: "Ağırlık sınırı (gram)",
        tierPrice: "Ücret",
        upToRow: (row: number) => `${row}. dilimin ağırlık sınırı (gram)`,
        priceRow: (row: number) => `${row}. dilimin ücreti`,
        freeAboveLabel: "Bu tutarın üstü ücretsiz",
        freeAboveHint: "İndirimden sonraki ara toplam bu tutara ulaşınca gönderim ücretsizdir. Boş bırakırsanız sınır yoktur.",
        countriesLabel: "Ülkeler",
        countriesHint: "İki harfli ülke kodları, virgülle (ör. TR, DE). Boş bırakırsanız her ülkeye gönderilir.",
        enabled: "Ödeme adımında göster",
        delete: "Sil",
        confirmDelete: "Bu gönderim seçeneği silinsin mi? Eski siparişler etkilenmez.",
        pickup: "Teslim alma",
        pickupText: "Müşteri siparişini işletmenizden kendisi alabilir; gönderim ücreti alınmaz.",
        pickupEnabled: "Teslim almayı aç",
        pickupName: "Teslim alma noktasının adı",
        pickupNameHint: "Ödeme adımında seçenek olarak görünür (ör. Kadıköy mağazası).",
        pickupInstructions: "Teslim alma açıklaması",
        pickupInstructionsHint: "Adres, saatler ve getirilmesi gerekenler; sipariş e-postasında da gösterilir.",
    },
    en: {
        description: "How orders reach customers: shipping options, their rates and pickup.",
        options: "Shipping options",
        optionsText: "At checkout the customer picks one of the enabled options that fits their address.",
        add: "Add shipping option",
        none: "No shipping options",
        noneText: "Physical products can't be ordered without a shipping option. Add the first one.",
        table: "Shipping options",
        name: "Name",
        rule: "Rate",
        countries: "Countries",
        status: "Status",
        on: "On",
        off: "Off",
        everywhere: "All countries",
        perItem: (amount: string) => `+ ${amount} per item`,
        freeAbove: (amount: string) => `free above ${amount}`,
        tiers: (count: number) => (count === 1 ? "1 weight tier" : `${formatNumber(count)} weight tiers`),
        max: "There can be at most 20 shipping options.",
        newOption: "Add shipping option",
        editOption: "Edit shipping option",
        nameHint: "The name the customer sees at checkout (e.g. Standard shipping).",
        kind: "Rate rule",
        flatHint: "A fee added once to each order, with an optional fee per item.",
        weightHint: "A tiered fee by the total weight of the products in the order.",
        freeHint: "Shipping with this option is always free.",
        flat: "Fee",
        perItemLabel: "Extra fee per item",
        perItemHint: "Added for each physical item; leave empty for none.",
        tierTable: "Weight tiers",
        tierText: "If the total weight is up to a tier's limit, that tier's fee applies. A tier with no limit is open-ended (the heaviest orders). Leave a row empty for no tier.",
        upTo: "Weight limit (grams)",
        tierPrice: "Fee",
        upToRow: (row: number) => `Weight limit of tier ${row} (grams)`,
        priceRow: (row: number) => `Fee of tier ${row}`,
        freeAboveLabel: "Free above this amount",
        freeAboveHint: "When the subtotal after discounts reaches this amount, shipping is free. Leave empty for no threshold.",
        countriesLabel: "Countries",
        countriesHint: "Two-letter country codes, separated by commas (e.g. TR, DE). Leave empty to ship to every country.",
        enabled: "Show at checkout",
        delete: "Delete",
        confirmDelete: "Delete this shipping option? Past orders aren't affected.",
        pickup: "Pickup",
        pickupText: "Customers can collect their order from your business; no shipping fee is charged.",
        pickupEnabled: "Turn on pickup",
        pickupName: "Pickup location name",
        pickupNameHint: "Shown as an option at checkout (e.g. Downtown shop).",
        pickupInstructions: "Pickup instructions",
        pickupInstructionsHint: "Address, opening hours and what to bring; also shown in the order email.",
    },
});

export const metadata: Metadata = { title: storeSettingsPage("shipping", UI_LANG).label };

const OPTION_FORM = "store-shipping-option";
const PICKUP_FORM = "store-pickup";
const HREF = storeSettingsPage("shipping", UI_LANG).href;
const optionHref = (id: string) => `${HREF}?option=${encodeURIComponent(id)}`;

/** Ücret kuralının tablodaki kısa yazımı */
const ruleText = (option: StoreShippingOption, currency: string): string => {
    const labels = storeLabels(UI_LANG);
    const parts: string[] = [];
    if (option.kind === "free") return labels.shippingKind.free;
    if (option.kind === "flat") {
        parts.push(money(option.flatMinor ?? 0, currency));
        if (option.perItemMinor) parts.push(T.perItem(money(option.perItemMinor, currency)));
    } else parts.push(`${labels.shippingKind.weight}: ${T.tiers(option.weightTiers?.length ?? 0)}`);
    if (typeof option.freeAboveMinor === "number") parts.push(`· ${T.freeAbove(money(option.freeAboveMinor, currency))}`);
    return parts.join(" ");
};

function OptionsSection({ settings, mayEdit }: { settings: StoreSettings; mayEdit: boolean }) {
    const options = settings.shippingOptions;
    const canAdd = mayEdit && options.length < SHIPPING_OPTIONS_MAX;
    const add = canAdd ? (
        <LinkButton href={optionHref("new")} variant="outline" size="sm" icon="plus">
            {T.add}
        </LinkButton>
    ) : null;
    return (
        <SettingsSection title={T.options} id="options">
            <p className="pft-desc">{T.optionsText}</p>
            {options.length && add ? <div className="pfss-table-tools">{add}</div> : null}
            <DataTable
                label={T.table}
                columns={[
                    { key: "name", label: T.name },
                    { key: "rule", label: T.rule },
                    { key: "countries", label: T.countries, narrow: true },
                    { key: "status", label: T.status },
                ]}
                rows={options.map((option) => ({
                    id: option.id,
                    name: option.name,
                    href: mayEdit ? optionHref(option.id) : undefined,
                    cells: [
                        option.name,
                        ruleText(option, settings.currency),
                        countryList(option.countries ?? [], UI_LANG) ?? T.everywhere,
                        <span key="status" className={option.enabled === false ? "pfc-status pfk-tone-muted" : "pfc-status pfk-tone-success"}>
                            {option.enabled === false ? T.off : T.on}
                        </span>,
                    ],
                }))}
                empty={<EmptyList title={T.none} text={T.noneText} action={add} />}
            />
            {mayEdit && !canAdd ? <p className="pft-desc">{T.max}</p> : null}
        </SettingsSection>
    );
}

function OptionSheet({ option, currency }: { option: StoreShippingOption | null; currency: string }) {
    const labels = storeLabels(UI_LANG);
    const kind = option?.kind ?? "flat";
    const tiers = option?.weightTiers ?? [];
    const rows = tierRows(tiers.length);
    const hints = { flat: T.flatHint, weight: T.weightHint, free: T.freeHint };
    return (
        <SideSheet
            title={option ? T.editOption : T.newOption}
            closeHref={HREF}
            wide
            footer={
                <SheetActions form={OPTION_FORM} remove={option ? { action: deleteStoreShippingOption, name: "id", value: option.id, confirm: T.confirmDelete, label: T.delete } : undefined} />
            }
        >
            <ActionForm id={OPTION_FORM} action={saveStoreShippingOption} className="pft-form pfss-kinds">
                {option ? <input type="hidden" name="id" value={option.id} /> : null}
                <input type="hidden" name="tiers" value={rows} />
                <Input label={T.name} name="name" maxLength={80} required defaultValue={option?.name ?? ""} hint={T.nameHint} autoFocus />
                <Choice name="kind" legend={T.kind} defaultValue={kind} options={SHIPPING_KINDS.map((value) => ({ value, label: labels.shippingKind[value], hint: hints[value] }))} />
                <div className="pft-form-grid pfss-when-flat">
                    <MoneyInput name="flat" currency={currency} defaultMinor={option?.kind === "flat" ? (option.flatMinor ?? 0) : null} label={T.flat} />
                    <MoneyInput name="perItem" currency={currency} defaultMinor={option?.perItemMinor ? option.perItemMinor : null} label={T.perItemLabel} hint={T.perItemHint} />
                </div>
                <div className="pfss-when-weight">
                    <p className="pfc-label">{T.tierTable}</p>
                    <p className="pfc-help">{T.tierText}</p>
                    <table className="pfss-grid">
                        <thead>
                            <tr>
                                <th scope="col">{T.upTo}</th>
                                <th scope="col">{T.tierPrice}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {Array.from({ length: rows }, (_, row) => {
                                const tier = tiers[row];
                                return (
                                    <tr key={row}>
                                        <td>
                                            <CellInput
                                                name={`tierUpTo.${row}`}
                                                type="number"
                                                inputMode="numeric"
                                                min={1}
                                                step={1}
                                                defaultValue={tier && tier.upToGrams !== null ? String(tier.upToGrams) : ""}
                                                aria-label={T.upToRow(row + 1)}
                                            />
                                        </td>
                                        <td>
                                            <MoneyInput name={`tierPrice.${row}`} currency={currency} defaultMinor={tier ? tier.priceMinor : null} inline aria-label={T.priceRow(row + 1)} />
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                <div className="pfss-when-paid">
                    <MoneyInput name="freeAbove" currency={currency} defaultMinor={option?.freeAboveMinor ?? null} label={T.freeAboveLabel} hint={T.freeAboveHint} />
                </div>
                <TagInput name="countries" label={T.countriesLabel} hint={T.countriesHint} defaultTags={option?.countries ?? []} suggestions={COUNTRY_CODES} max={COUNTRIES_MAX} />
                <Check name="enabled" label={T.enabled} defaultChecked={option ? option.enabled !== false : true} toggle />
            </ActionForm>
        </SideSheet>
    );
}

function PickupForm({ pickup, mayEdit }: { pickup: StoreSettings["pickup"]; mayEdit: boolean }) {
    const values = { "pickup.enabled": pickup.enabled, "pickup.name": pickup.name ?? "", "pickup.instructions": pickup.instructions ?? "" };
    const disabled = !mayEdit;
    return (
        <ActionForm id={PICKUP_FORM} action={saveStorePickup} className="pft-store-form pfss-kinds" track={mayEdit ? JSON.stringify(values) : undefined}>
            <SettingsSection title={T.pickup} id="pickup">
                <p className="pft-desc">{T.pickupText}</p>
                <div className="pft-form">
                    <Check name="pickup.enabled" label={T.pickupEnabled} defaultChecked={values["pickup.enabled"]} disabled={disabled} toggle />
                    <div className="pft-form pfss-when-pickup">
                        <Input label={T.pickupName} name="pickup.name" maxLength={80} defaultValue={values["pickup.name"]} hint={T.pickupNameHint} disabled={disabled} />
                        <TextArea label={T.pickupInstructions} name="pickup.instructions" maxLength={1000} rows={4} defaultValue={values["pickup.instructions"]} hint={T.pickupInstructionsHint} disabled={disabled} />
                    </div>
                </div>
            </SettingsSection>
            <SaveFoot mayEdit={mayEdit} />
        </ActionForm>
    );
}

export default async function StoreShippingSettings({ searchParams }: { searchParams: SearchParams }) {
    const query = await searchParams;
    const open = queryValue(query, "option");
    const done = queryValue(query, "done");
    return (
        <StoreSettingsFrame page="shipping" description={T.description}>
            {(settings, mayEdit) => {
                const option = open && open !== "new" ? (settings.shippingOptions.find((entry) => entry.id === open) ?? null) : null;
                const sheet = mayEdit && open && (open === "new" ? settings.shippingOptions.length < SHIPPING_OPTIONS_MAX : option);
                return (
                    <>
                        <DoneNotice done={done} />
                        <OptionsSection settings={settings} mayEdit={mayEdit} />
                        <PickupForm pickup={settings.pickup} mayEdit={mayEdit} />
                        {sheet ? <OptionSheet option={option} currency={settings.currency} /> : null}
                    </>
                );
            }}
        </StoreSettingsFrame>
    );
}
