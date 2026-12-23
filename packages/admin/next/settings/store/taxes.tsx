/*
 * Ayarlar → Mağaza → Vergiler (`/admin/settings/store/taxes`): fiyatlara vergi dahil mi, yoksa ödeme adımında mı
 * eklenir; varsayılan oran, ülkeye özgü oranlar ve gönderim ücretinin vergisi. Oranlar formda yüzdedir, API'ye baz puan
 * gider (20 → 2000). Tek form, tek PATCH (`tax` grubu, ../../../actions/storeSettings.ts `saveStoreTaxes`).
 *
 * Ülke oranları satırlardır: var olanlar ve boş üç satır; JavaScript'siz de satır eklenir, ülkesi boşaltılan satır
 * kaldırılır. Adrese göre kendiliğinden vergi hesabı bu sürümde yoktur: oranları mağaza yazar.
 */
import type { Metadata } from "next";
import type { StoreSettings } from "@perafly/site";
import { saveStoreTaxes } from "../../../actions/storeSettings";
import { UI_LANG, texts } from "../../../i18n";
import { ActionForm, Input } from "../../../panel/components/ActionForm";
import { percentFromBps } from "../../../panel/lib/store";
import { storeSettingsPage } from "../../../panel/shell/model";
import { SettingsSection } from "../../../panel/settings/parts";
import { CellInput, CellSelect, Check, Choice } from "../../../panel/store/settings/Controls";
import { countryOptions } from "../../../panel/store/settings/countries";
import { rateRows } from "../../../panel/store/settings/forms";
import { SaveFoot } from "../../../panel/store/settings/parts";
import { StoreSettingsFrame } from "../../../panel/store/settings/StoreSettingsFrame";

const T = texts({
    tr: {
        description: "Fiyatlarınızdaki vergi ve ödeme adımında nasıl gösterildiği.",
        applied: "Uygulanan vergi",
        mode: "Fiyatlar ve vergi",
        included: "Vergi fiyata dahil",
        includedHint: "Ürün fiyatları vergiyi içerir; ödeme adımında içindeki vergi tutarı ayrıca belirtilir.",
        added: "Vergi fiyata eklenir",
        addedHint: "Ürün fiyatları vergisizdir; vergi ödeme adımında ayrı bir satır olarak eklenir.",
        defaultRate: "Varsayılan vergi oranı (%)",
        defaultRateHint: "Aşağıda oranı yazılmamış her ülkede uygulanır (ör. 20). Boş bırakırsanız 0.",
        rates: "Ülkelere göre oranlar",
        ratesText: "Teslimat adresinin ülkesine göre uygulanır. Bir oranı kaldırmak için satırın ülkesini boşaltın.",
        country: "Ülke",
        rate: "Oran (%)",
        name: "Vergi adı",
        countryRow: (row: number) => `${row}. satırın ülkesi`,
        rateRow: (row: number) => `${row}. satırın oranı (%)`,
        nameRow: (row: number) => `${row}. satırın vergi adı`,
        namePlaceholder: "KDV",
        noCountry: "—",
        shipping: "Gönderim",
        shippingTaxed: "Gönderim ücretine de vergi uygula",
        shippingTaxedHint: "Açıksa gönderim ücreti siparişin oranıyla vergilendirilir.",
    },
    en: {
        description: "The tax in your prices and how it's shown at checkout.",
        applied: "Applied tax",
        mode: "Prices and tax",
        included: "Tax included in prices",
        includedHint: "Product prices include tax; checkout states the tax amount they contain.",
        added: "Tax added to prices",
        addedHint: "Product prices are before tax; checkout adds tax as a separate line.",
        defaultRate: "Default tax rate (%)",
        defaultRateHint: "Applies in every country without its own rate below (e.g. 20). Leave empty for 0.",
        rates: "Rates by country",
        ratesText: "Applied by the country of the delivery address. To remove a rate, clear the row's country.",
        country: "Country",
        rate: "Rate (%)",
        name: "Tax name",
        countryRow: (row: number) => `Country of row ${row}`,
        rateRow: (row: number) => `Rate of row ${row} (%)`,
        nameRow: (row: number) => `Tax name of row ${row}`,
        namePlaceholder: "VAT",
        noCountry: "—",
        shipping: "Shipping",
        shippingTaxed: "Charge tax on shipping too",
        shippingTaxedHint: "When on, the shipping fee is taxed at the order's rate.",
    },
});

export const metadata: Metadata = { title: storeSettingsPage("taxes", UI_LANG).label };

const FORM = "store-taxes";

function TaxesForm({ tax, mayEdit }: { tax: StoreSettings["tax"]; mayEdit: boolean }) {
    const values = { included: tax.included, defaultRateBps: tax.defaultRateBps, rates: tax.rates, shippingTaxed: tax.shippingTaxed };
    const disabled = !mayEdit;
    const rows = rateRows(tax.rates.length);
    const countries = countryOptions(UI_LANG);
    return (
        <ActionForm id={FORM} action={saveStoreTaxes} className="pft-store-form" track={mayEdit ? JSON.stringify(values) : undefined}>
            <input type="hidden" name="rates" value={rows} />
            <SettingsSection title={T.applied} id="applied">
                <div className="pft-form">
                    <Choice
                        name="included"
                        legend={T.mode}
                        defaultValue={tax.included ? "included" : "added"}
                        disabled={disabled}
                        options={[
                            { value: "included", label: T.included, hint: T.includedHint },
                            { value: "added", label: T.added, hint: T.addedHint },
                        ]}
                    />
                    <Input
                        label={T.defaultRate}
                        name="defaultRate"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        pattern="\d{1,3}([.,]\d{1,2})?"
                        defaultValue={tax.defaultRateBps ? percentFromBps(tax.defaultRateBps, UI_LANG) : ""}
                        hint={T.defaultRateHint}
                        disabled={disabled}
                    />
                </div>
            </SettingsSection>
            <SettingsSection title={T.rates} id="rates">
                <p className="pft-desc">{T.ratesText}</p>
                <table className="pfss-grid">
                    <thead>
                        <tr>
                            <th scope="col">{T.country}</th>
                            <th scope="col">{T.rate}</th>
                            <th scope="col">{T.name}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {Array.from({ length: rows }, (_, row) => {
                            const rate = tax.rates[row];
                            return (
                                <tr key={row}>
                                    <td>
                                        <CellSelect name={`rateCountry.${row}`} defaultValue={rate?.country ?? ""} aria-label={T.countryRow(row + 1)} disabled={disabled}>
                                            <option value="">{T.noCountry}</option>
                                            {countries.map((option) => (
                                                <option key={option.value} value={option.value}>
                                                    {option.label}
                                                </option>
                                            ))}
                                        </CellSelect>
                                    </td>
                                    <td>
                                        <CellInput
                                            name={`ratePercent.${row}`}
                                            type="text"
                                            inputMode="decimal"
                                            autoComplete="off"
                                            pattern="\d{1,3}([.,]\d{1,2})?"
                                            defaultValue={rate ? percentFromBps(rate.rateBps, UI_LANG) : ""}
                                            aria-label={T.rateRow(row + 1)}
                                            disabled={disabled}
                                        />
                                    </td>
                                    <td>
                                        <CellInput name={`rateName.${row}`} maxLength={60} defaultValue={rate?.name ?? ""} placeholder={T.namePlaceholder} aria-label={T.nameRow(row + 1)} disabled={disabled} />
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </SettingsSection>
            <SettingsSection title={T.shipping} id="shipping">
                <Check name="shippingTaxed" label={T.shippingTaxed} hint={T.shippingTaxedHint} defaultChecked={tax.shippingTaxed} disabled={disabled} toggle />
            </SettingsSection>
            <SaveFoot mayEdit={mayEdit} />
        </ActionForm>
    );
}

export default function StoreTaxesSettings() {
    return (
        <StoreSettingsFrame page="taxes" description={T.description}>
            {(settings, mayEdit) => <TaxesForm tax={settings.tax} mayEdit={mayEdit} />}
        </StoreSettingsFrame>
    );
}
