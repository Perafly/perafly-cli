/*
 * Uzantılar ekranlarının sunucuda çizilen parçaları (../../../next/settings/extensions/*, ../../../next/settings/assistant.tsx,
 * ../../../next/store/selling-tools.tsx): katalog kartı ve ızgarası, fiyat satırı, satış araçlarının iki sütunlu kartı,
 * bağlı uzantının salt okunur bilgileri, ayar formunun alanlarının görünümü ve teslimler tablosu. Etkileşimli parçalar
 * kendi dosyalarındadır (./SettingsFields.tsx, ./SecretPanel.tsx, ./DismissStrip.tsx).
 *
 * Kart bir bağlantıdır ve uzantının sayfasını açar; bağlamak orada yapılır. Rozet yalnız bağlı (ya da sorunlu) uzantıda
 * görünür.
 */
import type { ReactNode } from "react";
import type { Extension, ExtensionDelivery } from "@perafly/site";
import { Link } from "../../../editor/shell/Link";
import { UI_LANG, formatNumber, texts } from "../../../i18n";
import { DataTable } from "../../components/DataTable";
import { StoreChip } from "../../components/StoreChip";
import { CopyField } from "../../components/StoreInputs";
import { labelOf, storeLabels } from "../../lib/storeLabels";
import { storeDate } from "../../lib/storeFormat";
import { storeItemHref } from "../../shell/model";
import { formFields, infoEntries, resultErrorText, settingDefault, settingInput, type InfoEntry } from "./catalog";
import { ExtensionGlyph } from "./Glyph";
import type { SettingsFieldView } from "./SettingsFields";
import { localized } from "./text";
import "./extensions.css";

const T = texts({
    tr: {
        free: "Ücretsiz",
        inPlan: "Paketinizde var",
        notInPlan: "Üst paketlerde var",
        info: {
            mcpUrl: "MCP adresi",
            feedUrl: "Akışın adresi",
            secretLast4: "İmza sırrı",
            nextRunAt: "Sonraki gönderim",
            lastRunAt: "Son gönderim",
        } as Record<string, string>,
        infoHint: {
            mcpUrl: "Asistanınızın bağlantı ayarlarına bu adresi yapıştırın.",
            feedUrl: "Ürün listesi isteyen hizmetlere bu adresi verin; her istekte güncel ürünleri okur.",
        } as Record<string, string>,
        secretHint: "Sırrın yalnız son dört hanesi saklanır. Kaybettiyseniz yenisini oluşturun.",
        empty: "—",
        deliveries: "Teslimler",
        event: "Olay",
        status: "Durum",
        response: "Cevap",
        attempts: "Deneme",
        created: "Oluşturuldu",
        delivered: "Teslim",
        noDeliveries: "Henüz teslim yok",
        noDeliveriesText: "Uzantı bir olay gönderince burada görünür. Bir deneme teslimi gönderip bağlantıyı sınayabilirsiniz.",
        attemptsCount: (count: number) => formatNumber(count),
    },
    en: {
        free: "Free",
        inPlan: "Included in your plan",
        notInPlan: "On higher plans",
        info: {
            mcpUrl: "MCP address",
            feedUrl: "Feed address",
            secretLast4: "Signing secret",
            nextRunAt: "Next send",
            lastRunAt: "Last send",
        } as Record<string, string>,
        infoHint: {
            mcpUrl: "Paste this address into your assistant's connector settings.",
            feedUrl: "Give this address to services that ask for a product list; each request reads the current products.",
        } as Record<string, string>,
        secretHint: "Only the last four characters are kept. If you've lost the secret, create a new one.",
        empty: "—",
        deliveries: "Deliveries",
        event: "Event",
        status: "Status",
        response: "Response",
        attempts: "Attempts",
        created: "Created",
        delivered: "Delivered",
        noDeliveries: "No deliveries yet",
        noDeliveriesText: "They show up here once the extension sends an event. Send a test delivery to try the connection.",
        attemptsCount: (count: number) => formatNumber(count),
    },
});

/** Fiyat satırı: ücretsiz, paketinizde ya da üst paketlerde */
export const pricingLine = (extension: Pick<Extension, "pricing" | "available">): string =>
    extension.pricing?.kind === "plan" ? (extension.available ? T.inPlan : T.notInPlan) : T.free;

/** Kartın rozeti: bağlı ya da sorunlu uzantıda; bağlı olmayanda yok */
function StatusBadge({ extension }: { extension: Pick<Extension, "connected" | "status"> }) {
    if (!extension.connected && extension.status !== "error") return null;
    return <StoreChip kind="extensionStatus" value={extension.status === "error" ? "error" : "connected"} />;
}

/** Katalog kartı: ad, sağ üstte yuvarlak simge, fiyat satırı, üç satıra kırpılmış kısa açıklama, rozetler */
export function ExtensionCard({ extension }: { extension: Extension }) {
    const labels = storeLabels(UI_LANG);
    return (
        <article className="pfd-card">
            <div className="pfd-card-top">
                <h3 className="pfd-card-name">
                    <Link className="pfd-card-link" href={storeItemHref("extension", extension.slug)}>
                        {localized(extension.name)}
                    </Link>
                </h3>
                <ExtensionGlyph icon={extension.icon} slug={extension.slug} size={40} />
            </div>
            <p className="pfd-card-price">{pricingLine(extension)}</p>
            <p className="pfd-card-text">{localized(extension.tagline)}</p>
            <div className="pfd-card-chips">
                <StatusBadge extension={extension} />
                <span className="pfd-tag">{labelOf(labels.extensionCategory, extension.category)}</span>
            </div>
        </article>
    );
}

export function ExtensionGrid({ extensions, label }: { extensions: readonly Extension[]; label?: string }) {
    return (
        <ul className="pfd-grid" aria-label={label}>
            {extensions.map((extension) => (
                <li key={extension.slug}>
                    <ExtensionCard extension={extension} />
                </li>
            ))}
        </ul>
    );
}

/** Satış araçlarının kartı: solda çizim, sağda kalın başlık ve açıklama; bütün kart bir bağlantıdır */
export function ToolCard({ href, icon, slug, name, text, badge }: { href: string; icon?: string; slug?: string; name: string; text: string; badge?: ReactNode }) {
    return (
        <article className="pfd-tool">
            <span className="pfd-tool-art">
                <ExtensionGlyph icon={icon} slug={slug} size={56} />
            </span>
            <span className="pfd-tool-body">
                <h3 className="pfd-tool-name">
                    <Link className="pfd-card-link" href={href}>
                        {name}
                    </Link>
                </h3>
                <span className="pfd-tool-text">{text}</span>
                {badge ? <span className="pfd-card-chips">{badge}</span> : null}
            </span>
        </article>
    );
}

export function ToolBadge({ extension }: { extension: Pick<Extension, "connected" | "status"> }) {
    return <StatusBadge extension={extension} />;
}

/* ─── Ayar formu ─── */

/** Şemanın çizilebilen alanları, arayüzün dilinde ve kayıtlı değerleriyle */
export const settingsFieldViews = (extension: Extension): SettingsFieldView[] =>
    formFields(extension.settingsSchema ?? []).map((field) => ({
        input: settingInput(field.name),
        type: field.type,
        label: localized(field.label) || field.name,
        help: field.help ? localized(field.help) || undefined : undefined,
        required: field.required === true,
        options: (field.options ?? []).map((option) => ({ value: option.value, label: localized(option.label) || option.value })),
        initial: settingDefault(field, extension.settings, extension.slug),
    }));

/* ─── Salt okunur bilgiler ─── */

const infoLabel = (key: string): string => T.info[key] ?? key;

function InfoValue({ entry }: { entry: InfoEntry }) {
    if (entry.kind === "url") return <CopyField value={entry.value} label={infoLabel(entry.key)} hint={T.infoHint[entry.key]} />;
    const value = entry.kind === "secret" ? `•••• ${entry.value}` : entry.kind === "date" ? storeDate(entry.value, true) || entry.value : entry.value;
    return (
        <div className="pfc-field">
            <span className="pfc-label">{infoLabel(entry.key)}</span>
            <span className="pfd-info-value">{value}</span>
            {entry.kind === "secret" ? <span className="pfc-help">{T.secretHint}</span> : null}
        </div>
    );
}

/** Bağlı uzantının bilgileri (`info`): adresler kopyalanır, sırrın son dört hanesi, zamanlar */
export function InfoList({ info }: { info: Extension["info"] }) {
    const entries = infoEntries(info);
    if (!entries.length) return null;
    return (
        <div className="pfd-fields">
            {entries.map((entry) => (
                <InfoValue key={entry.key} entry={entry} />
            ))}
        </div>
    );
}

export const hasInfo = (info: Extension["info"]): boolean => infoEntries(info).length > 0;

/* ─── Teslimler ─── */

/** Olay gönderen uzantının son teslimleri, en yenisi başta */
export function DeliveriesTable({ deliveries }: { deliveries: readonly ExtensionDelivery[] }) {
    return (
        <DataTable
            label={T.deliveries}
            columns={[
                { key: "event", label: T.event },
                { key: "status", label: T.status },
                { key: "response", label: T.response, end: true, narrow: true },
                { key: "attempts", label: T.attempts, end: true, narrow: true },
                { key: "created", label: T.created },
                { key: "delivered", label: T.delivered, narrow: true },
            ]}
            rows={deliveries.map((delivery) => ({
                id: delivery.id,
                name: delivery.event,
                cells: [
                    <code key="event" className="pfd-code">
                        {delivery.event}
                    </code>,
                    <span key="status" className="pfd-cell-stack">
                        <StoreChip kind="deliveryStatus" value={delivery.status} />
                        {delivery.error ? <span className="pfd-cell-sub">{resultErrorText(delivery.error, UI_LANG)}</span> : null}
                    </span>,
                    delivery.responseStatus === null ? T.empty : String(delivery.responseStatus),
                    T.attemptsCount(delivery.attempts),
                    storeDate(delivery.createdAt, true),
                    delivery.deliveredAt ? storeDate(delivery.deliveredAt, true) : T.empty,
                ],
            }))}
            empty={
                <div className="pfc-empty pfd-empty">
                    <p className="pfc-empty-title">{T.noDeliveries}</p>
                    <p className="pfc-empty-text">{T.noDeliveriesText}</p>
                </div>
            }
        />
    );
}
