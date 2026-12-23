/*
 * Ayarlar → Yapay zekâ asistanı (`/admin/settings/assistant`): kişinin kendi yapay zekâ asistanını siteye bağlaması.
 * Asistan uzantısıyla açılır (`assistant`; kullanıcıları yönetebilen buradan da açar). Açıkken sitenin MCP adresi
 * (kopyalanır) ve üç adım: asistanın bağlantı ayarlarını açın, bu adresle özel bir bağlantı ekleyin, site hesabınızla
 * oturum açıp onaylayın. Oturum açma ve onay Perafly'ın sayfasında olur, panelde değil.
 *
 * Altta bağlı asistanlar: asistanın adı ve adresi, onaylayan kullanıcı, bağlandığı ve son kullanıldığı gün, "Bağlantıyı
 * kes" (onay sorulur; belirteçleri hemen durur). Kişi kendi bağlantılarını görür; kullanıcıları yönetebilen herkesinkini
 * (API öyle verir). Bir asistan onu onaylayan site kullanıcısı olarak, o kullanıcının rolüyle çalışır.
 */
import type { Metadata } from "next";
import { canManageUsers } from "@perafly/site";
import { connectExtension, revokeAssistantConnection } from "../../actions/storeExtensions";
import { LinkButton } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import { ActionForm, SubmitButton } from "../../panel/components/ActionForm";
import { ConfirmSubmit } from "../../panel/components/ConfirmSubmit";
import { DataTable } from "../../panel/components/DataTable";
import { StoreChip } from "../../panel/components/StoreChip";
import { CopyField } from "../../panel/components/StoreInputs";
import { requireSession } from "../../panel/lib/session";
import { storeDate } from "../../panel/lib/storeFormat";
import { STORE_HREF, storeItemHref } from "../../panel/shell/model";
import { SETTINGS_HOME, SettingsColumn, SettingsHead, SettingsSection } from "../../panel/settings/parts";
import { ExtensionGlyph } from "../../panel/store/extensions/Glyph";
import "../../panel/store/extensions/extensions.css";

const T = texts({
    tr: {
        title: "Yapay zekâ asistanı",
        extensions: "Uzantılar",
        description: "Kendi yapay zekâ asistanınızı sitenize bağlayın: içeriği ve mağazayı sizin hesabınızla ve izinlerinizle okur ve düzenler.",
        status: "Durum",
        offTitle: "Asistan bağlantıları kapalı",
        offText: "Açtığınızda sitenin kullanıcıları kendi asistanlarını kendi hesaplarıyla bağlayabilir.",
        turnOn: "Asistan bağlantılarını aç",
        askManager: "Açmak için kullanıcıları ve rolleri yönetebilen birine başvurun.",
        about: "Uzantıyı görüntüle",
        address: "Sitenin MCP adresi",
        addressHint: "Bu adresi asistanınızın bağlantı ayarlarına yapıştırın.",
        steps: "Nasıl bağlanır",
        step1: "Yapay zekâ asistanınızın bağlantı (connector) ayarlarını açın.",
        step2: "Özel bir bağlantı ekleyin ve adres olarak yukarıdaki MCP adresini yapıştırın.",
        step3: "Açılan sayfada bu sitenin hesabınızla oturum açın ve asistana izin verin.",
        limits: "Asistan sizin rolünüzle çalışır; ama kullanıcıları ve rolleri, iadeleri, mağaza ayarlarını, uzantıları, dışa aktarmayı ve silmeyi yapamaz.",
        connections: "Bağlı asistanlar",
        ownOnly: "Yalnız kendi bağladığınız asistanları görüyorsunuz.",
        assistant: "Asistan",
        user: "Kullanıcı",
        connectedAt: "Bağlandı",
        lastUsed: "Son kullanım",
        actions: "İşlemler",
        never: "Henüz kullanılmadı",
        you: "siz",
        revoke: "Bağlantıyı kes",
        revokeLabel: (name: string) => `Bağlantıyı kes: ${name}`,
        revokeQuestion: (name: string) => `${name} bağlantısı kesilsin mi? Asistan siteye hemen erişemez olur.`,
        none: "Bağlı asistan yok",
        noneText: "Bir asistan bu sitenin adresiyle bağlanıp onay aldığında burada görünür.",
    },
    en: {
        title: "AI assistant",
        extensions: "Extensions",
        description: "Connect your own AI assistant to your site: it reads and edits content and the store with your account and your permissions.",
        status: "Status",
        offTitle: "Assistant connections are off",
        offText: "Once they're on, the site's users can connect their own assistants with their own accounts.",
        turnOn: "Turn on assistant connections",
        askManager: "To turn them on, ask someone who can manage users and roles.",
        about: "View the extension",
        address: "The site's MCP address",
        addressHint: "Paste this address into your assistant's connector settings.",
        steps: "How to connect",
        step1: "Open your AI assistant's connector settings.",
        step2: "Add a custom connector and paste the MCP address above as its address.",
        step3: "On the page that opens, sign in with your account on this site and allow the assistant.",
        limits: "The assistant works with your role, but it can't manage users and roles, refunds, store settings or extensions, export data or delete anything.",
        connections: "Connected assistants",
        ownOnly: "You see only the assistants you connected yourself.",
        assistant: "Assistant",
        user: "User",
        connectedAt: "Connected",
        lastUsed: "Last used",
        actions: "Actions",
        never: "Not used yet",
        you: "you",
        revoke: "Disconnect",
        revokeLabel: (name: string) => `Disconnect ${name}`,
        revokeQuestion: (name: string) => `Disconnect ${name}? The assistant loses access to the site at once.`,
        none: "No assistants connected",
        noneText: "An assistant shows up here once it connects with this site's address and is approved.",
    },
});

export const metadata: Metadata = { title: T.title };

export default async function AssistantPage() {
    const { perafly, session } = await requireSession();
    const connections = await perafly.assistant.connections();
    const manages = canManageUsers(session.grants);
    const data = connections.data ?? [];

    const columns = [
        { key: "assistant", label: T.assistant },
        ...(manages ? [{ key: "user", label: T.user }] : []),
        { key: "connected", label: T.connectedAt, narrow: true },
        { key: "used", label: T.lastUsed },
        { key: "actions", label: T.actions, hidden: true, end: true },
    ];

    return (
        <SettingsColumn>
            <SettingsHead crumbs={[SETTINGS_HOME, { label: T.extensions, href: STORE_HREF.extensions }, { label: T.title }]} title={T.title} description={T.description} />

            <SettingsSection title={T.status} id="pfd-assistant-status">
                {/* Açma formu açıkken de yerinde durur: cevabı ("Uzantı bağlandı") sayfa tazelenince kaybolmasın */}
                {manages ? (
                    <ActionForm action={connectExtension} className="pfd-assistant-on">
                        <input type="hidden" name="extension" value="assistant" />
                        {connections.enabled ? null : (
                            <div className="pfd-off">
                                <ExtensionGlyph slug="assistant" size={44} />
                                <div className="pfd-off-text">
                                    <p className="pfd-off-title">{T.offTitle}</p>
                                    <p className="pft-desc">{T.offText}</p>
                                    <div className="pfd-off-actions">
                                        <SubmitButton variant="dark" upper>
                                            {T.turnOn}
                                        </SubmitButton>
                                        <LinkButton href={storeItemHref("extension", "assistant")} variant="ghost" upper>
                                            {T.about}
                                        </LinkButton>
                                    </div>
                                </div>
                            </div>
                        )}
                    </ActionForm>
                ) : connections.enabled ? null : (
                    <div className="pfd-off">
                        <ExtensionGlyph slug="assistant" size={44} />
                        <div className="pfd-off-text">
                            <p className="pfd-off-title">{T.offTitle}</p>
                            <p className="pft-desc">{T.askManager}</p>
                        </div>
                    </div>
                )}
                {connections.enabled ? (
                    <div className="pfd-fields">
                        <div className="pfd-card-chips">
                            <StoreChip kind="extensionStatus" value="connected" />
                        </div>
                        <CopyField value={connections.url} label={T.address} hint={T.addressHint} />
                    </div>
                ) : null}
            </SettingsSection>

            {connections.enabled ? (
                <SettingsSection title={T.steps} id="pfd-assistant-steps">
                    <ol className="pfd-steps">
                        <li>{T.step1}</li>
                        <li>{T.step2}</li>
                        <li>{T.step3}</li>
                    </ol>
                    <p className="pft-desc">{T.limits}</p>
                </SettingsSection>
            ) : null}

            <SettingsSection title={T.connections} id="pfd-assistant-connections">
                {!manages ? <p className="pfd-section-hint">{T.ownOnly}</p> : null}
                {/* Tek form: satırın düğmesi bağlantının kimliğini taşır; cevap satır silinince de görünür */}
                <ActionForm action={revokeAssistantConnection} className="pfd-form">
                    <DataTable
                        label={T.connections}
                        columns={columns}
                        rows={data.map((connection) => {
                            const name = connection.client?.name || T.assistant;
                            const person = connection.user?.name || connection.user?.email || "";
                            return {
                                id: connection.id,
                                name,
                                cells: [
                                    <span key="assistant" className="pfd-cell-stack">
                                        <span className="pfd-cell-main">{name}</span>
                                        {connection.client?.host ? <span className="pfd-cell-sub">{connection.client.host}</span> : null}
                                    </span>,
                                    ...(manages
                                        ? [
                                              <span key="user" className="pfd-cell-stack">
                                                  <span className="pfd-cell-main">
                                                      {person}
                                                      {connection.mine ? <span className="pfd-cell-sub"> ({T.you})</span> : null}
                                                  </span>
                                                  {connection.user?.name && connection.user.email ? <span className="pfd-cell-sub">{connection.user.email}</span> : null}
                                              </span>,
                                          ]
                                        : []),
                                    storeDate(connection.createdAt),
                                    connection.lastUsedAt ? storeDate(connection.lastUsedAt, true) : <span className="pfd-cell-sub">{T.never}</span>,
                                    <ConfirmSubmit
                                        key="revoke"
                                        name="connection"
                                        value={connection.id}
                                        message={T.revokeQuestion(name)}
                                        size="sm"
                                        aria-label={T.revokeLabel(name)}
                                    >
                                        {T.revoke}
                                    </ConfirmSubmit>,
                                ],
                            };
                        })}
                        empty={
                            <div className="pfc-empty pfd-empty">
                                <p className="pfc-empty-title">{T.none}</p>
                                <p className="pfc-empty-text">{T.noneText}</p>
                            </div>
                        }
                    />
                </ActionForm>
            </SettingsSection>
        </SettingsColumn>
    );
}
