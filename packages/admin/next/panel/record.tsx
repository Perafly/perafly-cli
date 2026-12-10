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
import { found, readableCollection, readableCollections } from "../../panel/lib/load";
import { requireSession } from "../../panel/lib/session";
import { adminNav, viewOf } from "../../panel/lib/site";
import { Sheet } from "../../panel/shell/Sheet";
import { publicPath, quickLinks } from "@site/config";
import "../../panel/styles/record.css";

type Props = { params: Promise<{ collection: string; record: string }> };

/** Kaydın formu; baş satırındaki gönder düğmeleri ona `form` özelliğiyle bağlanır */
const FORM = "record-form";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const collection = await readableCollection((await params).collection);
    return { title: collection.label || collection.name };
}

/** Panelin tanımadığı türde bir alanın ne tuttuğu, birkaç sözcükle */
const summary = (value: unknown): string => {
    if (value === undefined || value === null) return "Boş";
    if (Array.isArray(value)) return `${value.length} öge`;
    return "Dolu";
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
            <a className="pfs-ibtn" href={href} target="_blank" rel="noopener noreferrer" aria-label={`${label} (yeni sekmede açılır)`}>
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

    const title = single ? label : record ? recordTitle(collection, record) : "Yeni kayıt";
    const state = !record ? "Yeni" : status ? STATUS_LINE[status] : `Son değişiklik: ${dateLabel(record.updatedAt)}`;
    const deleteText = `Kayıt kalıcı olarak silinir${status && status !== "draft" ? " ve siteden kalkar" : ""}. Bu işlem geri alınamaz.`;
    const deleteQuestion = `"${title}" silinsin mi? ${deleteText}`;

    // Sayfa düzenleyicisinin sakladığı alanlar (menü, üst ve alt bilgi, tema) ve sitenin gizlediği alanlar formda yoktur:
    // gönderilmedikleri için kayıt onlara dokunmaz
    const hidden = new Set([...(collection.name === SETTINGS ? SETTINGS_BUILDER_FIELDS : []), ...(view.hidden ?? [])]);
    const shown = collection.fields.filter((field) => !hidden.has(field.name));
    const byName = new Map(shown.map((field) => [field.name, field]));
    const groups = formGroups(shown, view).map((group, index) => ({
        id: `g-${index}`,
        label: group.label,
        fields: group.fields.flatMap((field) => byName.get(field) ?? [])
    }));
    const anchors: Anchor[] = [...(shortcuts.length ? [{ id: "g-links", label: "Kısa yollar" }] : []), ...groups.map(({ id, label }) => ({ id, label })), ...(record ? [{ id: "g-record", label: "Kayıt" }] : [])];

    const head = (
        <div className="pfc-head">
            {/* İşlem sürerken o da kapalıdır: art arda Enter ikinci bir kayıt başlatmaz */}
            {mayWrite ? (
                <SubmitButton form={FORM} name="intent" value="save" className="pfc-default" tabIndex={-1} aria-hidden="true">
                    Kaydet
                </SubmitButton>
            ) : null}
            <Link className="pfc-head-close" href={close}>
                {mayWrite ? "İptal" : "Kapat"}
            </Link>
            <div className="pfc-head-titles">
                <h1 className="pfc-head-title">{title}</h1>
                <p className="pfc-head-state">{state}</p>
            </div>
            <div className="pfc-head-actions">
                {mayDelete ? <ConfirmIconSubmit form={FORM} name="intent" value="delete" formNoValidate icon="trash" label="Sil" message={deleteQuestion} /> : null}
                {live && page ? <HeadLink href={page} icon="external" label="Sitede gör" /> : null}
                {/* Uç çerez yazıp yönlendirir: gerçek bir gezinme olmalıdır */}
                {draft ? <HeadLink href={`/admin/preview?collection=${encodeURIComponent(collection.name)}&record=${encodeURIComponent(ref)}`} icon="eye" label="Taslağı önizle" /> : null}
                {mayWrite || publishOnly ? (
                    <div className="pfc-head-submit">
                        {mayWrite ? (
                            collection.drafts ? (
                                <>
                                    <SubmitButton form={FORM} name="intent" value="save" variant="outline">
                                        Taslağı kaydet
                                    </SubmitButton>
                                    {mayPublish ? (
                                        <SubmitButton form={FORM} name="intent" value="publish">
                                            Yayınla
                                        </SubmitButton>
                                    ) : null}
                                </>
                            ) : (
                                <SubmitButton form={FORM} name="intent" value="save">
                                    Kaydet
                                </SubmitButton>
                            )
                        ) : (
                            <SubmitButton form={FORM} name="intent" value="publish">
                                Yayınla
                            </SubmitButton>
                        )}
                    </div>
                ) : null}
            </div>
        </div>
    );

    return (
        <Sheet label={`${label}: ${title}`} layout="editor" head={head} aside={<AnchorNav anchors={anchors} label="Kartlar" />}>
            <div className="pfa-sheet-col">
                {/* Anahtar her kayda kendi form durumunu verir */}
                <ActionForm id={FORM} action={submitRecord} className="pfc-form" key={`${collection.name}/${ref}`}>
                    <input type="hidden" name="collection" value={collection.name} />
                    <input type="hidden" name="record" value={ref} />
                    <div className="pfc-cards">
                        {shortcuts.length ? (
                            <Card id="g-links" title="Kısa yollar">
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
                                {index === 0 && !mayWrite ? <Notice kind="info">Rolünüz bu kaydı okuyabilir ama değiştiremez.</Notice> : null}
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
                                        />
                                    ) : (
                                        <div className="pfc-field" key={field.name}>
                                            {named ? null : <span className="pfc-label">{fieldLabel(field)}</span>}
                                            <p className="pfc-studio">{summary(record?.[field.name])}. Bu türdeki alan panelde düzenlenemez; kayıt onu olduğu gibi bırakır.</p>
                                            {field.help ? <p className="pfc-help">{field.help}</p> : null}
                                        </div>
                                    );
                                })}
                            </Card>
                        ))}
                        {record ? (
                            <Card id="g-record" title="Kayıt">
                                <dl className="pfc-meta">
                                    <div>
                                        <dt>Oluşturuldu</dt>
                                        <dd>
                                            <time dateTime={record.createdAt}>{dateLabel(record.createdAt)}</time>
                                        </dd>
                                    </div>
                                    <div>
                                        <dt>Son değişiklik</dt>
                                        <dd>
                                            <time dateTime={record.updatedAt}>{dateLabel(record.updatedAt)}</time>
                                        </dd>
                                    </div>
                                </dl>
                                {/* `formNoValidate`: kaydı yayından ya da tümden kaldırmak alanlarının ne tuttuğuna bağlı değildir */}
                                {mayUnpublish ? (
                                    <div className="pfc-zone">
                                        <p className="pfc-zone-text">
                                            <span className="pfc-zone-title">Yayından kaldır.</span> Kayıt siteden kalkar, taslak olarak durur.
                                        </p>
                                        <SubmitButton name="intent" value="unpublish" variant="outline" formNoValidate>
                                            Yayından kaldır
                                        </SubmitButton>
                                    </div>
                                ) : null}
                                {mayDelete ? (
                                    <div className="pfc-zone">
                                        <p className="pfc-zone-text">
                                            <span className="pfc-zone-title">Sil.</span> {deleteText}
                                        </p>
                                        <ConfirmSubmit name="intent" value="delete" solid formNoValidate message={deleteQuestion}>
                                            Bu kaydı sil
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
