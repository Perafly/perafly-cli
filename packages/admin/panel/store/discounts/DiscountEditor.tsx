/*
 * İndirimin düzenleyicisinin kartları (yeni ve var olan indirim aynı formu kullanır: ../../../next/store/discounts/new.tsx,
 * edit.tsx). Tek form, `saveDiscount` (../../../actions/storeDiscounts.ts); kaydet düğmesi düzenleyicinin baş satırındadır
 * ve forma `form=` ile bağlanır.
 *
 * Kartlar: Ayrıntılar (ad; kodla ya da kendiliğinden; kod) · İndirim (yüzde, tutar ya da ücretsiz gönderim ve değeri) ·
 * Uygulandığı yer (bütün sipariş, seçilen ürünler, seçilen kategoriler) · Koşullar (en düşük sepet tutarı, kullanım sınırı,
 * müşteri başına bir kez) · Tarihler · Durum.
 *
 * Seçime bağlı alanlar (kod, yüzde, tutar, seçiciler) CSS'le gizlenir (./discounts.css, `:has()`): JavaScript'siz de
 * doğru alan görünür; gizli alanın değeri gönderilse de işlem onu okumaz (./form.ts). Rol yazamıyorsa bütün form kapalı
 * bir `fieldset`'tir.
 */
import type { StoreDiscount } from "@perafly/site";
import { saveDiscount } from "../../../actions/storeDiscounts";
import { UI_LANG, formatNumber, texts } from "../../../i18n";
import { ActionForm, Input } from "../../components/ActionForm";
import { EditorCard } from "../../components/EditorSheet";
import { StoreChip } from "../../components/StoreChip";
import { MoneyInput } from "../../components/StoreInputs";
import type { Anchor } from "../../content/AnchorNav";
import { localInputFromIso } from "../../lib/store";
import { STORE_TIME_ZONE, money } from "../../lib/storeFormat";
import { storeLabels } from "../../lib/storeLabels";
import { Check, Choice } from "./Choice";
import { DISCOUNT_FIELDS as F, DISCOUNT_LIMITS } from "./form";
import { CategoryPicker, ProductPicker, type CategoryOption, type PickedProduct } from "./Pickers";
import "./discounts.css";

const T = texts({
    tr: {
        details: "Ayrıntılar",
        name: "Ad",
        nameHint: "İndirim listesinde ve siparişin özetinde görünür.",
        how: "Uygulanış",
        withCode: "İndirim kodu",
        withCodeHelp: "Müşteri kodu ödeme sırasında yazar.",
        automaticHelp: "Koşullar tutunca sepette kendiliğinden uygulanır.",
        code: "Kod",
        codeHint: "Boşluksuz, en çok 64 karakter. Büyük-küçük harf fark etmez.",
        discount: "İndirim",
        kind: "Tür",
        percent: "Yüzde",
        percentHint: "1 ile 100 arasında bir tamsayı.",
        amount: "Tutar",
        amountHint: "Kapsamdaki ürünlerin toplamından düşülür, toplamı geçmez.",
        freeHint: "Siparişin gönderim ücreti sıfırlanır; ürünlerin fiyatı değişmez.",
        oneRule: "Bir siparişe tek indirim uygulanır: müşteriye en çok kazandıran.",
        appliesTo: "Uygulandığı yer",
        scope: "Kapsam",
        conditions: "Koşullar",
        minSubtotal: "En düşük sepet tutarı",
        minSubtotalHint: "Sepetteki ürünlerin toplamı. Koşul yoksa boş bırakın.",
        usageLimit: "Toplam kullanım sınırı",
        usageLimitHint: "Kaç siparişte kullanılabileceği. Sınırsız için boş bırakın.",
        used: (count: number) => `Şimdiye dek ${formatNumber(count)} siparişte kullanıldı.`,
        once: "Müşteri başına bir kez",
        onceHelp: "Aynı e-posta adresiyle yalnız bir siparişte kullanılır.",
        dates: "Tarihler",
        startsAt: "Başlangıç",
        startsAtHint: "Boşsa kaydedildiği andan başlar.",
        endsAt: "Bitiş",
        endsAtHint: "Boşsa siz kapatana dek sürer.",
        zone: (zone: string) => `Saatler ${zone} saat dilimindedir.`,
        state: "Durum",
        enabled: "İndirim açık",
        enabledHelp: "Kapalı indirim tarihleri ve sınırı ne olursa olsun uygulanmaz.",
    },
    en: {
        details: "Details",
        name: "Name",
        nameHint: "Shown in the discount list and in the order summary.",
        how: "How it applies",
        withCode: "Discount code",
        withCodeHelp: "The customer types the code at checkout.",
        automaticHelp: "Applies in the cart by itself when the conditions are met.",
        code: "Code",
        codeHint: "No spaces, up to 64 characters. Case doesn't matter.",
        discount: "Discount",
        kind: "Type",
        percent: "Percentage",
        percentHint: "A whole number from 1 to 100.",
        amount: "Amount",
        amountHint: "Taken off the total of the products in scope, never more than that total.",
        freeHint: "The order's shipping fee becomes zero; product prices don't change.",
        oneRule: "One discount applies per order: the one that saves the customer the most.",
        appliesTo: "Applies to",
        scope: "Scope",
        conditions: "Requirements",
        minSubtotal: "Minimum subtotal",
        minSubtotalHint: "The total of the products in the cart. Leave it empty for no minimum.",
        usageLimit: "Total usage limit",
        usageLimitHint: "How many orders can use it. Leave it empty for no limit.",
        used: (count: number) => (count === 1 ? "Used in 1 order so far." : `Used in ${formatNumber(count)} orders so far.`),
        once: "Once per customer",
        onceHelp: "Can be used in only one order per email address.",
        dates: "Dates",
        startsAt: "Starts",
        startsAtHint: "If empty, it starts as soon as it's saved.",
        endsAt: "Ends",
        endsAtHint: "If empty, it runs until you turn it off.",
        zone: (zone: string) => `Times are in the ${zone} time zone.`,
        state: "Status",
        enabled: "Discount on",
        enabledHelp: "A discount that's off never applies, whatever its dates and limit.",
    },
});

/** Düzenleyicinin sol sütunundaki çapa listesi */
export const discountAnchors = (): Anchor[] => [
    { id: "d-details", label: T.details },
    { id: "d-value", label: T.discount },
    { id: "d-scope", label: T.appliesTo },
    { id: "d-conditions", label: T.conditions },
    { id: "d-dates", label: T.dates },
    { id: "d-state", label: T.state },
];

export interface DiscountEditorProps {
    /** Formun kimliği (baş satırdaki "Kaydet" `form=` ile bağlanır) */
    formId: string;
    /** Yeni indirimde `null` */
    discount: StoreDiscount | null;
    currency: string;
    /** Kapsamdaki ürünler, adlarıyla */
    products: readonly PickedProduct[];
    /** Mağazanın bütün kategorileri; rol okuyamıyorsa `null` */
    categories: readonly CategoryOption[] | null;
    readOnly: boolean;
}

export function DiscountEditor({ formId, discount, currency, products, categories, readOnly }: DiscountEditorProps) {
    const labels = storeLabels(UI_LANG);
    const kind = discount?.kind ?? "percent";
    return (
        <ActionForm id={formId} action={saveDiscount} track={readOnly ? undefined : (discount?.updatedAt ?? "new")} className="pfsd-editor">
            {discount ? <input type="hidden" name="discount" value={discount.id} /> : null}
            <fieldset className="pfsd-fieldset" disabled={readOnly}>
                <div className="pfc-cards">
                    <EditorCard id="d-details" title={T.details}>
                        <div className="pfsd-stack">
                            <Input label={T.name} name={F.name} hint={T.nameHint} defaultValue={discount?.name ?? ""} maxLength={DISCOUNT_LIMITS.name} required autoComplete="off" />
                            <Choice
                                name={F.how}
                                legend={T.how}
                                defaultValue={discount?.automatic ? "automatic" : "code"}
                                options={[
                                    { value: "code", label: T.withCode, help: T.withCodeHelp },
                                    { value: "automatic", label: labels.automatic, help: T.automaticHelp },
                                ]}
                            />
                            <div className="pfsd-when-code">
                                <Input label={T.code} name={F.code} hint={T.codeHint} defaultValue={discount?.code ?? ""} maxLength={DISCOUNT_LIMITS.code} autoComplete="off" spellCheck={false} autoCapitalize="characters" className="pfsd-code" />
                            </div>
                        </div>
                    </EditorCard>

                    <EditorCard id="d-value" title={T.discount}>
                        <div className="pfsd-stack">
                            <Choice
                                name={F.kind}
                                legend={T.kind}
                                defaultValue={kind}
                                options={[
                                    { value: "percent", label: labels.discountKind.percent },
                                    { value: "amount", label: labels.discountKind.amount },
                                    { value: "free_shipping", label: labels.discountKind.free_shipping },
                                ]}
                            />
                            <div className="pfsd-when-percent pfsd-narrow">
                                <Input label={T.percent} name={F.percent} hint={T.percentHint} defaultValue={kind === "percent" && discount ? String(discount.value) : ""} inputMode="numeric" pattern="%?\s*\d{1,3}\s*%?" autoComplete="off" />
                            </div>
                            <div className="pfsd-when-amount pfsd-narrow">
                                <MoneyInput name={F.amount} currency={currency} label={T.amount} hint={T.amountHint} defaultMinor={kind === "amount" && discount ? discount.value : null} />
                            </div>
                            <p className="pfsd-when-free pfc-help">{T.freeHint}</p>
                            <p className="pfc-help">{T.oneRule}</p>
                        </div>
                    </EditorCard>

                    <EditorCard id="d-scope" title={T.appliesTo}>
                        <div className="pfsd-stack">
                            <Choice
                                name={F.scope}
                                legend={T.scope}
                                defaultValue={discount?.scope.type ?? "order"}
                                options={[
                                    { value: "order", label: labels.discountScope.order },
                                    { value: "products", label: labels.discountScope.products },
                                    { value: "categories", label: labels.discountScope.categories },
                                ]}
                            />
                            <div className="pfsd-when-products">
                                <ProductPicker name={F.productIds} initial={products} max={DISCOUNT_LIMITS.products} currency={currency} disabled={readOnly} />
                            </div>
                            <div className="pfsd-when-categories">
                                <CategoryPicker name={F.categoryIds} categories={categories} initial={discount?.scope.categoryIds ?? []} disabled={readOnly} />
                            </div>
                        </div>
                    </EditorCard>

                    <EditorCard id="d-conditions" title={T.conditions}>
                        <div className="pfsd-stack">
                            <div className="pfsd-pair">
                                <MoneyInput name={F.minSubtotal} currency={currency} label={T.minSubtotal} hint={T.minSubtotalHint} defaultMinor={discount?.minSubtotalMinor ?? null} />
                                <Input
                                    label={T.usageLimit}
                                    name={F.usageLimit}
                                    hint={discount ? `${T.usageLimitHint} ${T.used(discount.usedCount)}` : T.usageLimitHint}
                                    defaultValue={discount?.usageLimit != null ? String(discount.usageLimit) : ""}
                                    inputMode="numeric"
                                    pattern="\d{1,10}"
                                    autoComplete="off"
                                />
                            </div>
                            <Check name={F.oncePerCustomer} label={T.once} help={T.onceHelp} defaultChecked={discount?.oncePerCustomer ?? false} />
                        </div>
                    </EditorCard>

                    <EditorCard id="d-dates" title={T.dates}>
                        <div className="pfsd-stack">
                            <div className="pfsd-pair">
                                <Input label={T.startsAt} name={F.startsAt} hint={T.startsAtHint} type="datetime-local" defaultValue={localInputFromIso(discount?.startsAt, STORE_TIME_ZONE)} />
                                <Input label={T.endsAt} name={F.endsAt} hint={T.endsAtHint} type="datetime-local" defaultValue={localInputFromIso(discount?.endsAt, STORE_TIME_ZONE)} />
                            </div>
                            <p className="pfc-help">{T.zone(STORE_TIME_ZONE)}</p>
                        </div>
                    </EditorCard>

                    <EditorCard id="d-state" title={T.state} action={discount ? <StoreChip kind="discountStatus" value={discount.status} /> : undefined}>
                        <Check name={F.enabled} label={T.enabled} help={T.enabledHelp} defaultChecked={discount?.enabled ?? true} />
                    </EditorCard>
                </div>
            </fieldset>
        </ActionForm>
    );
}

/** Bir indirimin değeri, listede ve özette: "%20" / "20%", "₺50,00", "Ücretsiz gönderim" */
export const discountValueText = (discount: Pick<StoreDiscount, "kind" | "value">, currency: string): string => {
    if (discount.kind === "percent") return UI_LANG === "en" ? `${formatNumber(discount.value)}%` : `%${formatNumber(discount.value)}`;
    if (discount.kind === "amount") return currency ? money(discount.value, currency) : formatNumber(discount.value);
    return storeLabels(UI_LANG).discountKind.free_shipping;
};
