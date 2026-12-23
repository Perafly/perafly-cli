/*
 * Bir uzantının sayfası (`/admin/settings/extensions/[extension]`). Solda uzantının kimliği: yuvarlak simge, ad, kısa
 * açıklama, durum, "Bağla" ya da "Ayır" ve fiyat bloğu. Sağda: temel özellikler, hakkında, ayarlar (şemadan çizilen form),
 * bağlıysa salt okunur bilgiler (akış adresi, MCP adresi, sırrın son dört hanesi…), işlemler (deneme teslimi, sırrı
 * yenileme), olay gönderen uzantıda (`hasDeliveries`) sayfalı son teslimler (`?page=`, `?size=`), destek bağlantısı ve aynı kategorideki öteki uzantılar.
 *
 * Ayar formu bağlamak ve kaydetmek için tektir (`connectExtension`, PUT): soldaki "Bağla" düğmesi `form=` ile onu
 * gönderir, JavaScript'siz de. Bağlanınca ya da sır yenilenince API'nin bir kez verdiği sır o formun cevabında görünür
 * (../../../panel/store/extensions/SecretPanel.tsx); formlar sayfa tazelenince yerinde kalsın diye ağaçtaki yerleri
 * bağlı olsun olmasın aynıdır (yoksa React formu yeniden kurar ve cevap kaybolur).
 *
 * Yönetmek (bağlamak, kaydetmek, ayırmak, işlemler, teslimler) uzantıya göre değişen izinler ister: kullanıcıları
 * yönetme izni ve uzantının dışarı gönderdiği verinin mağaza izinleri (backend docs/API.md §25.6). Buna API karar verir
 * ve uzantının `manageable` alanında söyler; sayfa rolü kendi hesaplamaz. Yönetemeyen kişi kataloğu, durumu ve herkese
 * açık adresleri görür: ayarları, son hatayı ve teslimleri API ona vermez, sayfa da sormaz.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { canManageUsers, isPeraflyError, type Extension, type ExtensionDelivery, type StoreList } from "@perafly/site";
import { connectExtension, disconnectExtension, runExtensionAction } from "../../../actions/storeExtensions";
import { Link } from "../../../editor/shell/Link";
import { LinkButton, Notice } from "../../../editor/shell/ui";
import { UI_LANG, texts } from "../../../i18n";
import { ActionForm, SubmitButton } from "../../../panel/components/ActionForm";
import { ConfirmSubmit } from "../../../panel/components/ConfirmSubmit";
import { Pager } from "../../../panel/components/ListChrome";
import { StoreChip } from "../../../panel/components/StoreChip";
import { parseList } from "../../../panel/lib/listState";
import { labelOf, storeLabels } from "../../../panel/lib/storeLabels";
import { requireSession } from "../../../panel/lib/session";
import { storeSetUp } from "../../../panel/lib/storeAccess";
import { storeDate } from "../../../panel/lib/storeFormat";
import { STORE_HREF, storeItemHref } from "../../../panel/shell/model";
import { SETTINGS_HOME, SettingsCrumbs } from "../../../panel/settings/parts";
import { DELIVERY_LIST, confirmsAction, deliveriesQuery, isExtensionSlug, relatedTo, resultErrorText } from "../../../panel/store/extensions/catalog";
import { ExtensionGlyph } from "../../../panel/store/extensions/Glyph";
import { DeliveriesTable, ExtensionGrid, InfoList, hasInfo, pricingLine, settingsFieldViews } from "../../../panel/store/extensions/parts";
import { SecretPanel } from "../../../panel/store/extensions/SecretPanel";
import { SettingsFields } from "../../../panel/store/extensions/SettingsFields";
import { localized } from "../../../panel/store/extensions/text";
import "../../../panel/store/extensions/extensions.css";

/** Ayırınca silinenler (backend docs/API.md §25.2): ayar belgesi, sır, teslim kayıtları; asistanda bütün bağlantılar */
interface Lost {
    settings: boolean;
    secret: boolean;
    deliveries: boolean;
    assistant: boolean;
}

/** "a, b ve c" / "a, b and c" */
const listText = (parts: readonly string[], and: string): string => (parts.length > 1 ? `${parts.slice(0, -1).join(", ")} ${and} ${parts[parts.length - 1]}` : (parts[0] ?? ""));

const T = texts({
    tr: {
        extensions: "Uzantılar",
        extension: "Uzantı",
        connect: "Bağla",
        save: "Kaydet",
        disconnect: "Ayır",
        disconnectQuestion: (name: string, lost: Lost) => {
            const parts = [lost.settings && "ayarları", lost.secret && "imza sırrı", lost.deliveries && "teslim geçmişi", lost.assistant && "bütün asistan bağlantıları ve belirteçleri"].filter(
                (part): part is string => Boolean(part)
            );
            return parts.length ? `${name} ayrılsın mı? Hemen durur; ${listText(parts, "ve")} silinir.` : `${name} ayrılsın mı? Hemen durur.`;
        },
        connectedOn: (when: string) => `${when} tarihinde bağlandı`,
        pricing: "Fiyatlandırma",
        free: "Bu uzantı bütün paketlerde ücretsizdir.",
        inPlan: "Bu uzantı projenizin paketinde var; ek ücret yok.",
        notInPlan: "Bu uzantı projenizin paketinde yok. Paketi yükselttiğinizde bağlanabilir.",
        features: "Temel özellikler",
        about: "Hakkında",
        settings: "Ayarlar",
        settingsFirst: "Bu alanları doldurun, sonra uzantıyı bağlayın.",
        details: "Bilgiler",
        actions: "İşlemler",
        rotateQuestion: "İmza sırrı yenilensin mi? Eski sır hemen geçersiz olur; alıcı tarafı yeni sırla güncellemeniz gerekir.",
        deliveries: "Son teslimler",
        deliveriesHint: "En yeniden eskiye. Teslimler 30 gün saklanır.",
        deliveriesFailed: "Teslimler şu an okunamadı. Sayfayı biraz sonra yenileyin.",
        support: "Destek",
        docs: "Kullanım kılavuzu",
        related: "İlgili uzantılar",
        manage: "Rolünüz bu uzantıyı bağlayamaz, ayarlarını değiştiremez ve ayıramaz.",
        manageNeeds: {
            assistant: "Açmak ve kapatmak için kullanıcıları ve rolleri yönetme izni gerekir.",
            webhooks:
                "Bu uzantı sipariş ve müşteri bilgilerini dış bir adrese gönderir. Yönetmek için şu izinlerin hepsi gerekir: kullanıcıları yönetme, mağaza ayarlarını değiştirme, siparişleri ve müşterileri görme.",
            "product-feed":
                "Bu uzantı ürün bilgilerini herkese açık bir adreste yayınlar. Yönetmek için şu izinlerin hepsi gerekir: kullanıcıları yönetme, mağaza ayarlarını değiştirme ve ürünleri görme.",
            "order-report":
                "Bu uzantı satış özetini bir e-posta adresine gönderir. Yönetmek için şu izinlerin hepsi gerekir: kullanıcıları yönetme, mağaza ayarlarını değiştirme ve siparişleri görme.",
        } as Record<string, string>,
        manageHidden: "Ayarlarını ve teslimlerini yalnız uzantıyı yönetebilenler görür.",
        unavailable: "Paketiniz bu uzantıyı içermiyor.",
        needsStore: "Bu uzantı mağazayla çalışır; önce mağazayı kurun.",
        goStore: "Mağazaya git",
        assistantPage: "Asistan bağlantılarını yönet",
        error: "Uzantı şu an çalışmıyor",
    },
    en: {
        extensions: "Extensions",
        extension: "Extension",
        connect: "Connect",
        save: "Save",
        disconnect: "Disconnect",
        disconnectQuestion: (name: string, lost: Lost) => {
            const parts = [lost.settings && "its settings", lost.secret && "its signing secret", lost.deliveries && "its delivery history", lost.assistant && "every assistant connection and its tokens"].filter(
                (part): part is string => Boolean(part)
            );
            return parts.length ? `Disconnect ${name}? It stops at once, and disconnecting deletes ${listText(parts, "and")}.` : `Disconnect ${name}? It stops at once.`;
        },
        connectedOn: (when: string) => `Connected on ${when}`,
        pricing: "Pricing",
        free: "This extension is free on every plan.",
        inPlan: "This extension is included in your project's plan at no extra cost.",
        notInPlan: "Your project's plan doesn't include this extension. You can connect it after upgrading.",
        features: "Key features",
        about: "About",
        settings: "Settings",
        settingsFirst: "Fill in these fields, then connect the extension.",
        details: "Details",
        actions: "Actions",
        rotateQuestion: "Create a new signing secret? The old one stops working at once, so the receiving side must be updated with the new one.",
        deliveries: "Recent deliveries",
        deliveriesHint: "Newest first. Deliveries are kept for 30 days.",
        deliveriesFailed: "Deliveries couldn't be loaded right now. Reload the page in a moment.",
        support: "Support",
        docs: "How to use it",
        related: "Related extensions",
        manage: "Your role can't connect this extension, change its settings or disconnect it.",
        manageNeeds: {
            assistant: "Turning it on or off needs permission to manage users and roles.",
            webhooks:
                "This extension sends order and customer details to an outside address. Managing it needs all of these permissions: manage users, change store settings, view orders and view customers.",
            "product-feed":
                "This extension publishes product details at a public address. Managing it needs all of these permissions: manage users, change store settings and view products.",
            "order-report":
                "This extension emails a sales summary to an address. Managing it needs all of these permissions: manage users, change store settings and view orders.",
        } as Record<string, string>,
        manageHidden: "Only people who can manage the extension see its settings and deliveries.",
        unavailable: "Your plan doesn't include this extension.",
        needsStore: "This extension works with the store; set up the store first.",
        goStore: "Go to the store",
        assistantPage: "Manage assistant connections",
        error: "The extension isn't working right now",
    },
});

type Props = { params: Promise<{ extension: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> };

/** Uzantı, istek başına bir kez (başlık ve sayfa aynı cevabı paylaşır) */
const load = cache(async (slug: string): Promise<Extension> => {
    if (!isExtensionSlug(slug)) notFound();
    const { perafly } = await requireSession();
    try {
        return await perafly.extensions.get(slug);
    } catch (error) {
        if (isPeraflyError(error) && (error.status === 404 || error.status === 400)) notFound();
        throw error;
    }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    try {
        return { title: localized((await load((await params).extension)).name) };
    } catch (error) {
        if (isPeraflyError(error)) return { title: T.extension };
        throw error;
    }
}

const SETTINGS_FORM = "pfd-extension-settings";
const DISCONNECT_FORM = "pfd-extension-disconnect";

export default async function ExtensionPage({ params, searchParams }: Props) {
    const { perafly, session } = await requireSession();
    const extension = await load((await params).extension);
    const base = storeItemHref("extension", extension.slug);
    const deliveryState = parseList((await searchParams) ?? {}, DELIVERY_LIST);
    const name = localized(extension.name);
    // Yönetebilir mi: API söyler. Alanı vermeyen eski bir API'de kullanıcıları yönetme iznine düşülür (API yine denetler)
    const manages = typeof extension.manageable === "boolean" ? extension.manageable : canManageUsers(session.grants);
    const labels = storeLabels(UI_LANG);
    const fields = settingsFieldViews(extension);
    const connected = extension.connected;
    // Formu yalnız bağlayabilen ya da bağlı uzantıyı yönetebilen görür
    const canEdit = manages && (connected || extension.available);

    const [storeReady, catalog, deliveries] = await Promise.all([
        extension.needsStore && !connected ? storeSetUp() : Promise.resolve(null),
        perafly.extensions.list().catch((error: unknown) => {
            if (isPeraflyError(error)) return [] as Extension[];
            throw error;
        }),
        // Teslimleri yalnız yönetebilen okur (ötekine API 403 verir): sormadan atlanır
        manages && connected && extension.hasDeliveries
            ? perafly.extensions.deliveries(extension.slug, deliveriesQuery(deliveryState)).catch((error: unknown) => {
                  if (isPeraflyError(error)) return null;
                  throw error;
              })
            : Promise.resolve(undefined as StoreList<ExtensionDelivery> | null | undefined),
    ]);
    const related = relatedTo(catalog, extension);
    const pricingText = extension.pricing?.kind === "plan" ? (extension.available ? T.inPlan : T.notInPlan) : T.free;
    const actions = extension.actions ?? [];

    return (
        <div className="pfa-sheet-col pft-col pfd-wide">
            <SettingsCrumbs crumbs={[SETTINGS_HOME, { label: T.extensions, href: STORE_HREF.extensions }, { label: name }]} />
            <div className="pfd-detail">
                <aside className="pfd-hero" aria-label={name}>
                    <ExtensionGlyph icon={extension.icon} slug={extension.slug} size={64} />
                    <h1 className="pft-title pfd-hero-name">{name}</h1>
                    <p className="pft-desc">{localized(extension.tagline)}</p>
                    <div className="pfd-card-chips">
                        <StoreChip kind="extensionStatus" value={extension.status} />
                        <span className="pfd-tag">{labelOf(labels.extensionCategory, extension.category)}</span>
                    </div>
                    {connected && extension.connectedAt ? <p className="pfd-hero-note">{T.connectedOn(storeDate(extension.connectedAt))}</p> : null}
                    {extension.status === "error" ? (
                        <Notice kind="error">
                            <strong>{T.error}</strong>
                            {extension.lastError ? <> · {resultErrorText(extension.lastError, UI_LANG)}</> : null}
                        </Notice>
                    ) : null}
                    {!extension.available && !connected ? <Notice kind="info">{T.unavailable}</Notice> : null}
                    {storeReady === false ? (
                        <Notice kind="info">
                            {T.needsStore} <Link href={STORE_HREF.home}>{T.goStore}</Link>
                        </Notice>
                    ) : null}
                    {!manages ? (
                        <p className="pfd-hero-note">
                            {T.manageNeeds[extension.slug] ?? T.manage}
                            {connected && (fields.length || extension.hasDeliveries) ? <> {T.manageHidden}</> : null}
                        </p>
                    ) : null}
                    {manages ? (
                        <ActionForm id={DISCONNECT_FORM} action={disconnectExtension} className="pfd-hero-actions">
                            <input type="hidden" name="extension" value={extension.slug} />
                            {!connected && extension.available ? (
                                <SubmitButton form={SETTINGS_FORM} variant="dark" upper>
                                    {T.connect}
                                </SubmitButton>
                            ) : null}
                            {connected ? <ConfirmSubmit message={T.disconnectQuestion(name, { settings: fields.length > 0, secret: extension.hasSecret, deliveries: extension.hasDeliveries, assistant: extension.slug === "assistant" })}>{T.disconnect}</ConfirmSubmit> : null}
                        </ActionForm>
                    ) : null}
                    <div className="pfd-pricing">
                        <h2 className="pft-label">{T.pricing}</h2>
                        <p className="pfd-pricing-line">{pricingLine(extension)}</p>
                        <p className="pfd-hero-note">{pricingText}</p>
                    </div>
                </aside>

                <div className="pfd-body">
                    {extension.features?.length ? (
                        <section className="pfd-section" aria-labelledby="pfd-features">
                            <h2 className="pfd-section-title" id="pfd-features">
                                {T.features}
                            </h2>
                            <ul className="pfd-features">
                                {extension.features.map((feature, index) => (
                                    <li key={index}>{localized(feature)}</li>
                                ))}
                            </ul>
                        </section>
                    ) : null}
                    {localized(extension.description) ? (
                        <section className="pfd-section" aria-labelledby="pfd-about">
                            <h2 className="pfd-section-title" id="pfd-about">
                                {T.about}
                            </h2>
                            <p className="pfd-prose">{localized(extension.description)}</p>
                        </section>
                    ) : null}

                    {/* Ayar formu: bağlı olsun olmasın aynı yerde (cevabı ve bir kez gösterilen sır tazelenince kaybolmasın) */}
                    {canEdit ? (
                        <section className="pfd-section" aria-labelledby={fields.length ? "pfd-settings" : undefined} aria-label={fields.length ? undefined : T.settings}>
                            {fields.length ? (
                                <h2 className="pfd-section-title" id="pfd-settings">
                                    {T.settings}
                                </h2>
                            ) : null}
                            {fields.length && !connected ? <p className="pfd-section-hint">{T.settingsFirst}</p> : null}
                            <ActionForm id={SETTINGS_FORM} action={connectExtension} track={connected ? JSON.stringify(extension.settings ?? {}) : undefined} className="pfd-form">
                                <input type="hidden" name="extension" value={extension.slug} />
                                {extension.hasSecret ? <SecretPanel /> : null}
                                {fields.length ? <SettingsFields fields={fields} /> : null}
                                {fields.length ? (
                                    <div className="pfd-form-foot">
                                        <SubmitButton variant="dark" upper whenChanged={connected}>
                                            {connected ? T.save : T.connect}
                                        </SubmitButton>
                                    </div>
                                ) : null}
                            </ActionForm>
                        </section>
                    ) : null}

                    {connected && (hasInfo(extension.info) || extension.slug === "assistant") ? (
                        <section className="pfd-section" aria-labelledby="pfd-details">
                            <h2 className="pfd-section-title" id="pfd-details">
                                {T.details}
                            </h2>
                            <InfoList info={extension.info} />
                            {extension.slug === "assistant" ? (
                                <p className="pfd-section-link">
                                    <LinkButton href={STORE_HREF.assistant} variant="outline" upper>
                                        {T.assistantPage}
                                    </LinkButton>
                                </p>
                            ) : null}
                        </section>
                    ) : null}

                    {manages && connected && actions.length ? (
                        <section className="pfd-section" aria-labelledby="pfd-actions">
                            <h2 className="pfd-section-title" id="pfd-actions">
                                {T.actions}
                            </h2>
                            <ActionForm action={runExtensionAction} className="pfd-form">
                                <input type="hidden" name="extension" value={extension.slug} />
                                {extension.hasSecret ? <SecretPanel /> : null}
                                <div className="pfd-action-row">
                                    {actions.map((action) =>
                                        confirmsAction(action.name) ? (
                                            <ConfirmSubmit key={action.name} name="action" value={action.name} message={T.rotateQuestion} variant="outline">
                                                {localized(action.label) || action.name}
                                            </ConfirmSubmit>
                                        ) : (
                                            <SubmitButton key={action.name} name="action" value={action.name} variant="outline" upper>
                                                {localized(action.label) || action.name}
                                            </SubmitButton>
                                        )
                                    )}
                                </div>
                            </ActionForm>
                        </section>
                    ) : null}

                    {deliveries !== undefined ? (
                        <section className="pfd-section" aria-labelledby="pfd-deliveries">
                            <h2 className="pfd-section-title" id="pfd-deliveries">
                                {T.deliveries}
                            </h2>
                            <p className="pfd-section-hint">{T.deliveriesHint}</p>
                            {deliveries === null ? (
                                <Notice kind="error">{T.deliveriesFailed}</Notice>
                            ) : (
                                <>
                                    <DeliveriesTable deliveries={deliveries.data} />
                                    {deliveries.total > 0 ? <Pager base={base} state={deliveryState} spec={DELIVERY_LIST} total={deliveries.total} shown={deliveries.data.length} /> : null}
                                </>
                            )}
                        </section>
                    ) : null}

                    {extension.docsUrl && /^https:\/\//i.test(extension.docsUrl) ? (
                        <section className="pfd-section" aria-labelledby="pfd-support">
                            <h2 className="pfd-section-title" id="pfd-support">
                                {T.support}
                            </h2>
                            <p className="pfd-prose">
                                <a href={extension.docsUrl} target="_blank" rel="noreferrer" className="pfd-ext-link">
                                    {T.docs}
                                    <span aria-hidden="true"> ↗</span>
                                </a>
                            </p>
                        </section>
                    ) : null}

                    {related.length ? (
                        <section className="pfd-section" aria-labelledby="pfd-related">
                            <h2 className="pfd-section-title" id="pfd-related">
                                {T.related}
                            </h2>
                            <ExtensionGrid extensions={related} />
                        </section>
                    ) : null}
                </div>
            </div>
        </div>
    );
}
