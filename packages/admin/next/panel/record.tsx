import { createHash } from "node:crypto";
import type { Metadata } from "next";
import { Link } from "../../editor/shell/Link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { SINGLE, can, canMedia, type Collection, type Field, type Fields } from "@perafly/site";
import { submitRecord } from "../../actions/actions";
import { formGroups } from "../../core/admin";
import { Icon } from "../../editor/icons";
import { Notice, Tooltip } from "../../editor/shell/ui";
import { PAGES, SETTINGS, SETTINGS_BUILDER_FIELDS } from "../../pages/admin";
import { builderEnabled } from "../../pages/enabled";
import { ActionForm, SubmitButton } from "../../panel/components/ActionForm";
import { ConfirmIconSubmit, ConfirmSubmit } from "../../panel/components/ConfirmSubmit";
import { FieldInput, type RelationOption } from "../../panel/components/FieldInput";
import { STATUS_LINE } from "../../panel/components/Status";
import { AnchorNav, type Anchor } from "../../panel/content/AnchorNav";
import { dateLabel, fieldLabel, formValues, isEditable, recordTitle } from "../../panel/lib/fields";
import { found, readableCollection, readableCollections, storeSettings } from "../../panel/lib/load";
import { requireSession } from "../../panel/lib/session";
import { adminNav, viewOf } from "../../panel/lib/site";
import { ORDER_SYSTEM_FIELDS, isMoneyField, isStoreOrders } from "../../panel/lib/store";
import { storeHasOrder, storeSetUp } from "../../panel/lib/storeAccess";
import { STORE_HREF, storeItemHref } from "../../panel/shell/model";
import { tolerate } from "../../panel/shell/data";
import { Sheet } from "../../panel/shell/Sheet";
import { OrderSummary } from "../../panel/store/OrderSummary";
import { publicPath, quickLinks } from "@site/config";
import { UI_LANG, texts } from "../../i18n";
import "../../panel/styles/record.css";

const T = texts({
    tr: {
        empty: "Boş",
        items: (count: number) => `${count} öge`,
        filled: "Dolu",
        newTab: (label: string) => `${label} (yeni sekmede açılır)`,
        newRecord: "Yeni kayıt",
        stateNew: "Yeni",
        lastChange: (date: string) => `Son değişiklik: ${date}`,
        deleteText: (live: boolean) => `Kayıt kalıcı olarak silinir${live ? " ve siteden kalkar" : ""}. Bu işlem geri alınamaz.`,
        deleteQuestion: (title: string, text: string) => `"${title}" silinsin mi? ${text}`,
        shortcuts: "Kısa yollar",
        record: "Kayıt",
        save: "Kaydet",
        cancel: "İptal",
        close: "Kapat",
        delete: "Sil",
        viewLive: "Sitede gör",
        previewDraft: "Taslağı önizle",
        saveDraft: "Taslağı kaydet",
        publish: "Yayınla",
        cards: "Kartlar",
        readOnly: "Rolünüz bu kaydı okuyabilir ama değiştiremez.",
        notEditable: "Bu türdeki alan panelde düzenlenemez; kayıt onu olduğu gibi bırakır.",
        created: "Oluşturuldu",
        updated: "Son değişiklik",
        unpublishTitle: "Yayından kaldır.",
        unpublishText: "Kayıt siteden kalkar, taslak olarak durur.",
        unpublish: "Yayından kaldır",
        deleteTitle: "Sil.",
        deleteRecord: "Bu kaydı sil",
        order: "Sipariş",
        orderTitle: (number: number) => `Sipariş #${number}`,
    },
    en: {
        empty: "Empty",
        items: (count: number) => (count === 1 ? "1 item" : `${count} items`),
        filled: "Filled",
        newTab: (label: string) => `${label} (opens in a new tab)`,
        newRecord: "New record",
        stateNew: "New",
        lastChange: (date: string) => `Last changed: ${date}`,
        deleteText: (live: boolean) => `The record will be deleted permanently${live ? " and removed from the site" : ""}. This can't be undone.`,
        deleteQuestion: (title: string, text: string) => `Delete "${title}"? ${text}`,
        shortcuts: "Shortcuts",
        record: "Record",
        save: "Save",
        cancel: "Cancel",
        close: "Close",
        delete: "Delete",
        viewLive: "View on site",
        previewDraft: "Preview draft",
        saveDraft: "Save draft",
        publish: "Publish",
        cards: "Cards",
        readOnly: "Your role can read this record but can't change it.",
        notEditable: "This type of field can't be edited in the panel; saving the record leaves it unchanged.",
        created: "Created",
        updated: "Last changed",
        unpublishTitle: "Unpublish.",
        unpublishText: "The record is removed from the site and kept as a draft.",
        unpublish: "Unpublish",
        deleteTitle: "Delete.",
        deleteRecord: "Delete this record",
        order: "Order",
        orderTitle: (number: number) => `Order #${number}`,
    },
});

type Props = { params: Promise<{ collection: string; record: string }> };

/** Kaydın formu; baş satırındaki gönder düğmeleri ona `form` özelliğiyle bağlanır */
const FORM = "record-form";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const collection = await readableCollection((await params).collection);
    return { title: collection.label || collection.name };
}

/** Panelin tanımadığı türde bir alanın ne tuttuğu, birkaç sözcükle */
const summary = (value: unknown): string => {
    if (value === undefined || value === null) return T.empty;
    if (Array.isArray(value)) return T.items(value.length);
    return T.filled;
};

/** Alanın ve iç içe alanlarının gösterdiği koleksiyonlar (ilişki alanlarının seçenekleri bunlardan yüklenir) */
const relationTargets = (fields: readonly Field[]): string[] => {
    const out = new Set<string>();
    const walk = (def: { type: string; collection?: string; fields?: readonly Field[]; item?: { type: string; collection?: string; fields?: Field[] }; blocks?: readonly { fields: readonly Field[] }[] }) => {
        if (def.type === "relation" && def.collection) out.add(def.collection);
        def.fields?.forEach(walk);
        if (def.item) walk(def.item);
        def.blocks?.forEach((block) => block.fields.forEach(walk));
    };
    fields.forEach(walk);
    return [...out];
};

/** Baş satırındaki simge bağlantısı (yeni sekmede açılır). Düz `<a>`: hedefleri ayrı bir belgedir, önceden yüklenmez */
function HeadLink({ href, icon, label }: { href: string; icon: "external" | "eye"; label: string }) {
    return (
        <Tooltip label={label} side="bottom">
            <a className="pfs-ibtn" href={href} target="_blank" rel="noopener noreferrer" aria-label={T.newTab(label)}>
                <Icon name={icon} size={18} />
            </a>
        </Tooltip>
    );
}

function Card({ id, title, children }: { id: string; title: string; children: ReactNode }) {
    return (
        <section className="pfc-card" id={id} aria-labelledby={`${id}-title`}>
            <h2 className="pfc-card-title" id={`${id}-title`}>
                {title}
            </h2>
            <div className="pfc-card-body">{children}</div>
        </section>
    );
}

/*
 * Tek bir kaydın düzenleyicisi: var olan bir kayıt (`rec_…`), tekil koleksiyonun tek kaydı (`single`) ya da yeni bir
 * kayıt (`new`). Panelin üstüne açılan tam ekran sayfadır (../../docs/reference.md §8): baş satırında iptal, başlık ve
 * durum, sil · sitede gör · önizle ve kaydet; solda kartların çapa listesi; ortada kartlar. Kartlar koleksiyonun
 * alanlarından çizilir (`formGroups`: sitenin tarifi ya da alan türleri), yani şemayı izler.
 *
 * Kayda yapılabilecek her şey tek formdur; ne yapılacağını basılan düğme söyler (`intent`). Baş satırındaki düğmeler
 * formun dışındadır ve ona `form` özelliğiyle bağlanır: JavaScript'siz de çalışırlar. Enter tuşu formun ilk gönder
 * düğmesine basar; ilk düğme bu yüzden gizli bir "kaydet"tir, "Sil" değil.
 *
 * Yazabilen rolde form değişikliklerini izler (../../panel/components/ActionForm.tsx `track`): kaydetme düğmeleri
 * yalnız kayıttan farklı bir şey varken açıktır (gizli "kaydet" de: değişiklik yokken Enter bir şey göndermez), fark
 * varken çıkmak (kapat, sayfadaki bağlantılar, tarayıcının geri düğmesi ve yenileme) önce sorulur. "Yayınla" hep açıktır:
 * kayıtlı taslak değişiklik olmadan da yayınlanır. İzlemenin başlangıcı kaydın formdaki değerleridir; kayıt
 * kaydedilince imzası değişir ve formun yeni hâli başlangıç olur.
 *
 * İlk mağaza sürümünün siparişinde (../../panel/lib/store.ts `isStoreOrders`) mağaza kurulduysa sayfa mağazanın aynı
 * kimlikli siparişine yönlenir (API §24.11: aktarılan sipariş `rec_…` kimliğini korur; eski kayıt artık kaynak değildir),
 * "yeni kayıt" sayfası mağazanın sipariş listesine. Kurulmadıysa, bilinmiyorsa ya da kayıt aktarılamadıysa (mağazada
 * karşılığı yok: ../../panel/lib/storeAccess.ts `storeHasOrder`) kartların üstünde salt okunur özet
 * durur (../../panel/store/OrderSummary.tsx: satırlar, tutarlar, müşteri, adres, durum); ödeme anında yazılan alanlar
 * formda yoktur. Mağaza koleksiyonlarının tutar alanları kuruş girilir, altlarında para olarak yazılışı görünür.
 */
export default async function RecordPage({ params }: Props) {
    const { perafly, session } = await requireSession();
    const { collection: name, record: ref } = await params;
    // Sayfalar form ile değil sayfa düzenleyicisiyle değişir; düzenleyici kapalıysa panelde yerleri yoktur
    if (name === PAGES) {
        if (!builderEnabled()) notFound();
        redirect("/admin/pages");
    }
    // Tek istek: bu kullanıcının okuyabildiği bütün koleksiyonların şeması (formun kendisi ve gösterdiği koleksiyonlar)
    const collections = await readableCollections();
    const collection = await readableCollection(name);
    // Kurulu mağazada eski sipariş kaydı bayattır: sipariş işleri mağazanın sayfasındadır. Aktarılamamış kayıt (mağazada
    // karşılığı yok) yerinde kalır: salt okunur özetiyle görünür, var olmayan bir sayfaya yönlenmez
    if (isStoreOrders(collection) && (await storeSetUp()) === true) {
        if (ref === "new") redirect(STORE_HREF.orders);
        if (await storeHasOrder(ref)) redirect(storeItemHref("order", ref));
    }
    const base = `/admin/content/${collection.name}`;
    const single = collection.kind === "single";
    if (single && ref !== SINGLE) redirect(`${base}/${SINGLE}`);
    if (!single && ref === SINGLE) notFound();

    const records = perafly.collection<Fields>(collection.name);
    const record = ref === "new" ? null : await found(records.get(ref, { draft: collection.drafts }));
    if (!record && ref !== "new" && !single) notFound();

    const view = viewOf(collection.name);
    const label = collection.label || collection.name;
    const grants = session.grants;
    const mayWrite = record || single ? can(grants, collection.name, "update") : can(grants, collection.name, "create");
    // Ekleyemeyen rol için "yeni kayıt" sayfası yoktur: okuyacağı bir kayıt da, dolduracağı bir form da olmaz
    if (ref === "new" && !mayWrite) notFound();
    const mayPublish = collection.drafts && can(grants, collection.name, "publish");
    const status = collection.drafts ? record?._status : undefined;
    const mayUnpublish = mayPublish && (status === "published" || status === "changed");
    // Yalnız yayınlayabilen rol de taslağı yayınlar (alanları kapalıdır, formda yalnız yayın isteği gider)
    const publishOnly = !mayWrite && mayPublish && (status === "draft" || status === "changed");
    // API tekil koleksiyonun tek kaydını da silebilir (bir sonraki kayıt onu yeniden oluşturur). Panel bunu sunmaz:
    // boşalmış bir ayarlar kaydı, "sil" diyen birinin istediği şey nadiren olur
    const mayDelete = Boolean(record) && !single && can(grants, collection.name, "delete");
    const initial = formValues(collection.fields, record);

    // İlişki alanlarının gösterebileceği kayıtlar; bu kullanıcının okuyabildiği koleksiyonlar için
    const relations = new Map<string, RelationOption[]>();
    await Promise.all(
        relationTargets(collection.fields).flatMap((target) => {
            const related: Collection | undefined = collections.find((entry) => entry.name === target);
            if (!related) return [];
            relations.set(related.name, []);
            return [
                perafly.collection<Fields>(related.name).list({ limit: 100 }, { draft: related.drafts }).then((page) => {
                    relations.set(related.name, page.data.map((entry) => ({ id: entry.id, title: recordTitle(related, entry) })));
                })
            ];
        })
    );
    const relationOptions = Object.fromEntries(relations);

    // Kapat: liste koleksiyonunda listesi; tekilde Ayarlar'da duruyorsa Ayarlar, bir bölümdeyse ana sayfa
    const close = single ? ((await adminNav()).settings.some((item) => item.collection === collection.name) ? "/admin/settings" : "/admin") : base;

    // Kaydın sitedeki sayfası: yayındaysa doğrudan, taslağı varsa önizlemeyle
    const page = record ? publicPath(collection.name, record) : null;
    const live = page && (!collection.drafts || status === "published" || status === "changed");
    const draft = page && collection.drafts && (status === "draft" || status === "changed");
    const shortcuts = quickLinks(collection.name, record);

    // Mağazanın siparişi: üstte salt okunur özeti durur, ödeme anında yazılan alanları formda yoktur
    const order = record && isStoreOrders(collection) ? record : null;
    const orderNumber = order && typeof order.number === "number" && Number.isInteger(order.number) ? order.number : null;
    const title = single ? label : record ? (orderNumber !== null ? T.orderTitle(orderNumber) : recordTitle(collection, record)) : T.newRecord;
    const state = !record ? T.stateNew : status ? STATUS_LINE[status] : T.lastChange(dateLabel(record.updatedAt));
    const deleteText = T.deleteText(Boolean(status && status !== "draft"));
    const deleteQuestion = T.deleteQuestion(title, deleteText);

    // Sayfa düzenleyicisinin sakladığı alanlar (menü, üst ve alt bilgi, tema) ve sitenin gizlediği alanlar formda yoktur:
    // gönderilmedikleri için kayıt onlara dokunmaz
    const hidden = new Set([...(collection.name === SETTINGS ? SETTINGS_BUILDER_FIELDS : []), ...(order ? ORDER_SYSTEM_FIELDS : []), ...(view.hidden ?? [])]);
    const shown = collection.fields.filter((field) => !hidden.has(field.name));
    // Mağazanın tutar alanları kuruş girilir; altlarında para olarak yazılışı görünür. Siparişin para birimi kendisindedir,
    // öteki mağaza koleksiyonlarınınki mağazanın ayarındadır (okunamazsa API'nin varsayılanı)
    const money = shown.some((field) => isMoneyField(collection, field))
        ? isStoreOrders(collection) && typeof record?.currency === "string" && record.currency
            ? record.currency
            : ((await tolerate(storeSettings(), null))?.currency ?? "TRY")
        : undefined;
    const byName = new Map(shown.map((field) => [field.name, field]));
    const groups = formGroups(shown, view, UI_LANG).map((group, index) => ({
        id: `g-${index}`,
        label: group.label,
        fields: group.fields.flatMap((field) => byName.get(field) ?? [])
    }));
    const anchors: Anchor[] = [
        ...(order ? [{ id: "g-order", label: T.order }] : []),
        ...(shortcuts.length ? [{ id: "g-links", label: T.shortcuts }] : []),
        ...groups.map(({ id, label }) => ({ id, label })),
        ...(record ? [{ id: "g-record", label: T.record }] : []),
    ];
    // Formun yüklendiği değerlerin imzası: değişiklik izlemesi kayıt kaydedilince (değerleri değişince) yeniden başlar
    const version = createHash("sha256").update(JSON.stringify(formValues(shown, record))).digest("base64url");

    const head = (
        <div className="pfc-head">
            {/* İşlem sürerken o da kapalıdır: art arda Enter ikinci bir kayıt başlatmaz */}
            {mayWrite ? (
                <SubmitButton form={FORM} name="intent" value="save" className="pfc-default" tabIndex={-1} aria-hidden="true" whenChanged>
                    {T.save}
                </SubmitButton>
            ) : null}
            <Link className="pfc-head-close" href={close}>
                {mayWrite ? T.cancel : T.close}
            </Link>
            <div className="pfc-head-titles">
                <h1 className="pfc-head-title">{title}</h1>
                <p className="pfc-head-state">{state}</p>
            </div>
            <div className="pfc-head-actions">
                {mayDelete ? <ConfirmIconSubmit form={FORM} name="intent" value="delete" formNoValidate icon="trash" label={T.delete} message={deleteQuestion} /> : null}
                {live && page ? <HeadLink href={page} icon="external" label={T.viewLive} /> : null}
                {/* Uç çerez yazıp yönlendirir: gerçek bir gezinme olmalıdır */}
                {draft ? <HeadLink href={`/admin/preview?collection=${encodeURIComponent(collection.name)}&record=${encodeURIComponent(ref)}`} icon="eye" label={T.previewDraft} /> : null}
                {mayWrite || publishOnly ? (
                    <div className="pfc-head-submit">
                        {mayWrite ? (
                            collection.drafts ? (
                                <>
                                    <SubmitButton form={FORM} name="intent" value="save" variant="outline" whenChanged>
                                        {T.saveDraft}
                                    </SubmitButton>
                                    {mayPublish ? (
                                        <SubmitButton form={FORM} name="intent" value="publish">
                                            {T.publish}
                                        </SubmitButton>
                                    ) : null}
                                </>
                            ) : (
                                <SubmitButton form={FORM} name="intent" value="save" whenChanged>
                                    {T.save}
                                </SubmitButton>
                            )
                        ) : (
                            <SubmitButton form={FORM} name="intent" value="publish">
                                {T.publish}
                            </SubmitButton>
                        )}
                    </div>
                ) : null}
            </div>
        </div>
    );

    return (
        <Sheet label={`${label}: ${title}`} layout="editor" head={head} aside={<AnchorNav anchors={anchors} label={T.cards} />}>
            <div className="pfa-sheet-col">
                {order ? <OrderSummary record={order} /> : null}
                {/* Anahtar her kayda kendi form durumunu verir */}
                <ActionForm id={FORM} action={submitRecord} className="pfc-form" key={`${collection.name}/${ref}`} track={mayWrite ? version : undefined}>
                    <input type="hidden" name="collection" value={collection.name} />
                    <input type="hidden" name="record" value={ref} />
                    <div className="pfc-cards">
                        {shortcuts.length ? (
                            <Card id="g-links" title={T.shortcuts}>
                                <div className="pfc-links">
                                    {shortcuts.map((link) => (
                                        <a key={link.href} className="pfs-btn pfs-btn-outline pfs-btn-upper" href={link.href} {...(link.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                                            <span className="pfs-btn-text">{link.label}</span>
                                        </a>
                                    ))}
                                </div>
                            </Card>
                        ) : null}
                        {groups.map((group, index) => (
                            <Card key={group.id} id={group.id} title={group.label}>
                                {index === 0 && !mayWrite ? <Notice kind="info">{T.readOnly}</Notice> : null}
                                {group.fields.map((field) => {
                                    // Kartın tek alanı kartın adını taşıyorsa ad yinelenmez ("Metin" kartında "Metin")
                                    const named = group.fields.length === 1 && !field.required && fieldLabel(field) === group.label;
                                    return isEditable(field) ? (
                                        <FieldInput
                                            key={field.name}
                                            field={field}
                                            initial={initial}
                                            relation={field.collection ? relations.get(field.collection) : undefined}
                                            relations={relationOptions}
                                            enforceRequired={!collection.drafts}
                                            disabled={!mayWrite}
                                            mayUpload={canMedia(grants, true)}
                                            labelHidden={named}
                                            money={money && isMoneyField(collection, field) ? money : undefined}
                                        />
                                    ) : (
                                        <div className="pfc-field" key={field.name}>
                                            {named ? null : <span className="pfc-label">{fieldLabel(field)}</span>}
                                            <p className="pfc-studio">
                                                {summary(record?.[field.name])}. {T.notEditable}
                                            </p>
                                            {field.help ? <p className="pfc-help">{field.help}</p> : null}
                                        </div>
                                    );
                                })}
                            </Card>
                        ))}
                        {record ? (
                            <Card id="g-record" title={T.record}>
                                <dl className="pfc-meta">
                                    <div>
                                        <dt>{T.created}</dt>
                                        <dd>
                                            <time dateTime={record.createdAt}>{dateLabel(record.createdAt)}</time>
                                        </dd>
                                    </div>
                                    <div>
                                        <dt>{T.updated}</dt>
                                        <dd>
                                            <time dateTime={record.updatedAt}>{dateLabel(record.updatedAt)}</time>
                                        </dd>
                                    </div>
                                </dl>
                                {/* `formNoValidate`: kaydı yayından ya da tümden kaldırmak alanlarının ne tuttuğuna bağlı değildir */}
                                {mayUnpublish ? (
                                    <div className="pfc-zone">
                                        <p className="pfc-zone-text">
                                            <span className="pfc-zone-title">{T.unpublishTitle}</span> {T.unpublishText}
                                        </p>
                                        <SubmitButton name="intent" value="unpublish" variant="outline" formNoValidate>
                                            {T.unpublish}
                                        </SubmitButton>
                                    </div>
                                ) : null}
                                {mayDelete ? (
                                    <div className="pfc-zone">
                                        <p className="pfc-zone-text">
                                            <span className="pfc-zone-title">{T.deleteTitle}</span> {deleteText}
                                        </p>
                                        <ConfirmSubmit name="intent" value="delete" solid formNoValidate message={deleteQuestion}>
                                            {T.deleteRecord}
                                        </ConfirmSubmit>
                                    </div>
                                ) : null}
                            </Card>
                        ) : null}
                    </div>
                </ActionForm>
            </div>
        </Sheet>
    );
}
