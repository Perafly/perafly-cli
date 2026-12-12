"use client";

/*
 * Yapılı bir alanın düzenleyicisi: nesne, blok listesi ve öğeleri tek değer olmayan liste (görselli kartlar, iç içe
 * listeler). Alanın şemasındaki her tür burada da düzenlenir; iç içe derinlik API'nin sınırı kadardır.
 *
 * Değer bir ağaç olarak durumda tutulur ve forma tek bir gizli girdiyle JSON olarak gider. Girdilerin ara hâlleri de
 * (yazılmakta olan sayı, boş bırakılan metin) JSON'da durabilir: sunucu onu şemaya göre sadeleştirir
 * (../lib/structured.ts). JavaScript yüklenmeden gönderilen formda gizli girdi kayıttaki değeri taşır: alan olduğu gibi
 * kalır. Formun değişiklik izlemesi gizli girdinin sadeleştirilmiş hâline bakar (`data-pfc-compare`, ./changes.ts):
 * yazıp geri silinen metin alanı değişmiş göstermez.
 *
 * Görünüş liste düzenleyicisiyle aynıdır (./ListEditor.tsx): girdiler gri dolgulu kutu, satır araçları simge düğmesi,
 * "Ekle" çerçeveli büyük harfli küçük düğme. Hatanın yeri API'nin yoludur (`sections[0].heading`): o yoldaki girdi
 * işaretlenir.
 */
import { useId, useRef, useState, useTransition, type ChangeEvent, type ReactNode } from "react";
import { uploadImage } from "../../actions/actions";
import { Icon } from "../../editor/icons";
import { Button, IconButton, cx } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import { MAX_UPLOAD_BYTES } from "../lib/upload";
import { BLOCK_TYPE, blankValue, structuredText, type ValueDef } from "../lib/structured";
import { useSignalChange } from "./changes";
import { shrink } from "./ImageInput";
import type { RelationOption } from "./FieldInput";
import { RichTextEditor } from "./RichTextEditor";
import "../styles/fields.css";

const T = texts({
    tr: {
        file: "public/belgeler/katalog.pdf",
        href: "/hakkimizda ya da https://…",
        hrefLabel: (label: string) => `${label}: adres`,
        linkText: "Bağlantı metni",
        linkTextLabel: (label: string) => `${label}: bağlantı metni`,
        newTab: "Yeni sekmede açılsın",
        required: " (zorunlu)",
        unknownBlock: (type: string) => `Bilinmeyen blok (${type}): kaydedilince atılır`,
        item: (label: string, position: number) => `${label}, ${position}. öge`,
        up: (position: number) => `${position}. ögeyi yukarı taşı`,
        down: (position: number) => `${position}. ögeyi aşağı taşı`,
        remove: (position: number) => `${position}. ögeyi sil`,
        empty: "Henüz öge yok.",
        blockType: "Eklenecek blok türü",
        add: "Ekle",
        tooBig: (limit: number) => `Görsel en çok ${limit} MB olabilir.`,
        failed: "Görsel yüklenemedi. Yeniden deneyin.",
        offline: "Görsel yüklenemedi. Bağlantınızı denetleyip yeniden deneyin.",
        noImage: "Görsel yok",
        src: "/images/… ya da https://…",
        alt: "Alternatif metin",
        altLabel: (label: string) => `${label}: alternatif metin`,
        uploading: "Yükleniyor…",
        upload: "Görsel yükle",
        badJson: "Geçerli bir JSON değil: düzeltilene dek eski değer kalır.",
    },
    en: {
        file: "public/documents/catalog.pdf",
        href: "/about or https://…",
        hrefLabel: (label: string) => `${label}: URL`,
        linkText: "Link text",
        linkTextLabel: (label: string) => `${label}: link text`,
        newTab: "Open in a new tab",
        required: " (required)",
        unknownBlock: (type: string) => `Unknown block (${type}): removed when saved`,
        item: (label: string, position: number) => `${label}, item ${position}`,
        up: (position: number) => `Move item ${position} up`,
        down: (position: number) => `Move item ${position} down`,
        remove: (position: number) => `Delete item ${position}`,
        empty: "No items yet.",
        blockType: "Block type to add",
        add: "Add",
        tooBig: (limit: number) => `Images can be at most ${limit} MB.`,
        failed: "The image couldn't be uploaded. Try again.",
        offline: "The image couldn't be uploaded. Check your connection and try again.",
        noImage: "No image",
        src: "/images/… or https://…",
        alt: "Alt text",
        altLabel: (label: string) => `${label}: alt text`,
        uploading: "Uploading…",
        upload: "Upload image",
        badJson: "Not valid JSON: the previous value stays until it's fixed.",
    },
});

interface Props {
    id: string;
    field: ValueDef & { name: string };
    /** Gizli girdinin adı (`f.<alan>`) */
    name: string;
    /** Gizli girdinin değeri: kayıttaki değerin JSON'u (`formValues`) ya da son gönderilen */
    value: string;
    disabled: boolean;
    /** Hatanın API'deki yolu (`sections[0].heading`), alan bu alansa */
    invalidPath?: string;
    describedBy?: string;
    /** İlişki alanlarının seçenekleri: koleksiyon adı → kayıtlar (bu oturum okuyabiliyorsa) */
    relations: Readonly<Record<string, readonly RelationOption[]>>;
    mayUpload: boolean;
}

type Plain = Record<string, unknown>;

const isPlain = (value: unknown): value is Plain => typeof value === "object" && value !== null && !Array.isArray(value);

const asText = (value: unknown): string => (typeof value === "string" ? value : typeof value === "number" && Number.isFinite(value) ? String(value) : "");

/** Alanın insanlar için adı */
const nameOf = (def: ValueDef): string => def.label || def.name || "";

/** Bu uzunluğa kadar metin tek satırlık girdi alır */
const ONE_LINE = 200;

const parse = (raw: string): unknown => {
    try {
        return JSON.parse(raw || "null");
    } catch {
        return null;
    }
};

/** Düzenleyicinin bütün katmanlarının paylaştığı */
interface Context {
    base: string;
    disabled: boolean;
    invalidPath?: string;
    relations: Props["relations"];
    mayUpload: boolean;
}

/** Yolun girdi kimliğindeki hâli: `sections[0].heading` → `sections-0-heading` */
const idOf = (context: Context, path: string): string => `${context.base}-${path.replace(/[^A-Za-z0-9_]+/g, "-").replace(/-+$/, "")}`;

export function StructuredEditor({ id, field, name, value, disabled, invalidPath, describedBy, relations, mayUpload }: Props) {
    const [data, setData] = useState<unknown>(() => parse(value));
    const hidden = useRef<HTMLInputElement>(null);
    const json = JSON.stringify(data ?? null);
    useSignalChange(hidden, json);
    const context: Context = { base: id, disabled, invalidPath, relations, mayUpload };
    return (
        <div className="pfc-struct" id={id} role="group" aria-label={nameOf(field)} aria-describedby={describedBy}>
            <input ref={hidden} type="hidden" name={name} value={json} data-pfc-compare={structuredText(field, data)} disabled={disabled} />
            <ValueEditor def={field} value={data} onChange={setData} path={field.name} context={context} label={nameOf(field)} labelled={false} />
        </div>
    );
}

interface EditorProps {
    def: ValueDef;
    value: unknown;
    onChange: (value: unknown) => void;
    /** API'nin yol biçiminde yer: `cards[1].cover` */
    path: string;
    context: Context;
    /** Erişilebilir ad */
    label: string;
    /** Görünür bir etiket girdiyi zaten adlandırıyor mu (`htmlFor`) */
    labelled: boolean;
}

/** Bir değerin düzenleyicisi: türüne göre tek girdi ya da iç içe nesne, liste, blok listesi */
function ValueEditor({ def, value, onChange, path, context, label, labelled }: EditorProps) {
    const id = idOf(context, path);
    const invalid = context.invalidPath === path;
    const { disabled } = context;
    const shared = { id, disabled, className: "pfs-input", "aria-label": labelled ? undefined : label, "aria-invalid": invalid || undefined };
    const box = (multiline = false) => cx("pfs-field", multiline ? "pfs-field-multi" : "pfs-field-sm", invalid && "is-invalid", disabled && "is-disabled");
    const select = (options: readonly { value: string; label: string }[]) => {
        const current = asText(value);
        return (
            <span className="pfs-select-wrap is-block">
                <select {...shared} className="pfs-select" value={current} onChange={(event) => onChange(event.target.value)}>
                    <option value="">—</option>
                    {/* Şemadan ya da listeden çıkmış bir değer kayıtta duruyorsa yerini korur */}
                    {current && !options.some((option) => option.value === current) ? <option value={current}>{current}</option> : null}
                    {options.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
                <Icon name="chevronDown" size={14} />
            </span>
        );
    };

    switch (def.type) {
        case "object":
            return <ObjectEditor fields={def.fields ?? []} value={value} onChange={onChange} path={path} context={context} />;
        case "list":
            return def.item ? <ItemList def={def} value={value} onChange={onChange} path={path} context={context} label={label} /> : null;
        case "blocks":
            return <ItemList def={def} value={value} onChange={onChange} path={path} context={context} label={label} />;
        case "richtext":
            return <RichTextEditor id={id} value={asText(value)} onChange={onChange} disabled={disabled} invalid={invalid} labelledBy={`${id}-label`} maxLength={def.maxLength} />;
        case "number":
            // Metin girdisi: virgüllü ondalık da yazılabilsin, fare tekeri değeri değiştirmesin (sunucu sayıya çevirir)
            return (
                <div className={box()}>
                    <input {...shared} type="text" inputMode={def.integer ? "numeric" : "decimal"} value={asText(value)} onChange={(event) => onChange(event.target.value)} />
                </div>
            );
        case "boolean":
            return (
                <span className="pfc-check">
                    <input {...shared} className={undefined} type="checkbox" checked={value === true} onChange={(event) => onChange(event.target.checked)} />
                </span>
            );
        case "date": {
            const current = asText(value).match(/^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.0+)?Z$/)?.[1] ?? asText(value);
            const day = current === "" || /^\d{4}-\d{2}-\d{2}$/.test(current);
            return (
                <div className={box()}>
                    {day ? (
                        <input {...shared} type="date" value={current} onChange={(event) => onChange(event.target.value)} />
                    ) : (
                        <input {...shared} type="text" value={current} placeholder="2026-03-04T10:30:00Z" onChange={(event) => onChange(event.target.value)} />
                    )}
                </div>
            );
        }
        case "select":
            return select((def.options ?? []).map((option) => ({ value: option, label: option })));
        case "relation": {
            const options = def.collection ? context.relations[def.collection] : undefined;
            return options ? (
                select(options.map((option) => ({ value: option.id, label: option.title })))
            ) : (
                <div className={box()}>
                    <input {...shared} type="text" value={asText(value)} placeholder="rec_…" onChange={(event) => onChange(event.target.value)} />
                </div>
            );
        }
        case "file":
            return (
                <div className={box()}>
                    <input {...shared} type="text" value={asText(value)} placeholder={T.file} onChange={(event) => onChange(event.target.value)} />
                </div>
            );
        case "image":
            return <ImageParts value={value} onChange={onChange} id={id} invalid={invalid} context={context} label={label} />;
        case "link": {
            const link = isPlain(value) ? value : {};
            const set = (part: string, next: unknown) => onChange({ ...link, [part]: next });
            return (
                <div className="pfc-parts">
                    <div className={box()}>
                        <input {...shared} type="text" value={asText(link.href)} placeholder={T.href} aria-label={T.hrefLabel(label)} onChange={(event) => set("href", event.target.value)} />
                    </div>
                    <div className={cx("pfs-field", "pfs-field-sm", disabled && "is-disabled")}>
                        <input className="pfs-input" type="text" value={asText(link.label)} placeholder={T.linkText} aria-label={T.linkTextLabel(label)} disabled={disabled} onChange={(event) => set("label", event.target.value)} />
                    </div>
                    <label className="pfc-check">
                        <input type="checkbox" checked={link.newTab === true} disabled={disabled} onChange={(event) => set("newTab", event.target.checked)} />
                        <span className="pfc-check-label">{T.newTab}</span>
                    </label>
                </div>
            );
        }
        case "json":
            return <JsonText value={value} onChange={onChange} id={id} invalid={invalid} disabled={disabled} label={label} labelled={labelled} />;
        default:
            return (def.maxLength ?? Infinity) > ONE_LINE ? (
                <div className={box(true)}>
                    <textarea {...shared} rows={3} value={asText(value)} maxLength={def.maxLength} onChange={(event) => onChange(event.target.value)} />
                </div>
            ) : (
                <div className={box()}>
                    <input {...shared} type="text" value={asText(value)} maxLength={def.maxLength} onChange={(event) => onChange(event.target.value)} />
                </div>
            );
    }
}

/** Bir alt alan: etiketi, girdisi, yardımı */
function SubField({ def, value, onChange, path, context }: { def: ValueDef; value: unknown; onChange: (value: unknown) => void; path: string; context: Context }) {
    const id = idOf(context, path);
    // İç içe yapılar kendi grubunu çizer; etiketleri düz başlıktır. Kutu etiketi yanında durur
    const nested = def.type === "object" || def.type === "list" || def.type === "blocks" || def.type === "richtext" || def.type === "image" || def.type === "link";
    const label = (
        <>
            {nameOf(def)}
            {def.required ? <span className="pfc-req">{T.required}</span> : null}
        </>
    );
    const control = <ValueEditor def={def} value={value} onChange={onChange} path={path} context={context} label={nameOf(def)} labelled={!nested} />;
    return (
        <div className={cx("pfc-sub", "pfc-struct-field", def.type === "boolean" && "is-inline")}>
            {def.type === "boolean" ? (
                <div className="pfc-check">
                    {control}
                    <label className="pfc-check-label" htmlFor={id}>
                        {label}
                    </label>
                </div>
            ) : (
                <>
                    {nested ? (
                        <span className="pfc-sublabel" id={`${id}-label`}>
                            {label}
                        </span>
                    ) : (
                        <label className="pfc-sublabel" id={`${id}-label`} htmlFor={id}>
                            {label}
                        </label>
                    )}
                    {control}
                </>
            )}
            {def.help ? <span className="pfc-help">{def.help}</span> : null}
        </div>
    );
}

/** Nesne: alt alanları alt alta */
function ObjectEditor({ fields, value, onChange, path, context }: { fields: readonly ValueDef[]; value: unknown; onChange: (value: unknown) => void; path: string; context: Context }) {
    const object = isPlain(value) ? value : {};
    return (
        <div className="pfc-object">
            {fields.map((sub) =>
                sub.name ? (
                    <SubField key={sub.name} def={sub} value={object[sub.name]} onChange={(next) => onChange({ ...object, [sub.name as string]: next })} path={`${path}.${sub.name}`} context={context} />
                ) : null
            )}
        </div>
    );
}

/**
 * Liste ve blok listesi: ögeler sırayla, her birinde taşıma ve silme; sonda "Ekle" (blok listesinde türü seçilerek).
 * Ögelerin anahtarları bileşenin içinde tutulur: sıra değişince iç içe girdilerin durumu karışmaz.
 */
function ItemList({ def, value, onChange, path, context, label }: { def: ValueDef; value: unknown; onChange: (value: unknown) => void; path: string; context: Context; label: string }) {
    const items = Array.isArray(value) ? value : [];
    const [keys, setKeys] = useState<{ list: number[]; next: number }>(() => ({ list: items.map((_, index) => index), next: items.length }));
    const blocks = def.type === "blocks" ? (def.blocks ?? []) : null;
    const [choice, setChoice] = useState(blocks?.[0]?.name ?? "");
    const choiceId = useId();
    // Ögeler dışarıdan değiştiyse (olmamalı: liste yalnız burada değişir) anahtarlar baştan sayılır
    const list = keys.list.length === items.length ? keys.list : items.map((_, index) => index);
    const max = def.maxItems ?? 50;
    const { disabled } = context;

    const commit = (nextItems: unknown[], nextKeys: number[], next = keys.next) => {
        setKeys({ list: nextKeys, next });
        onChange(nextItems);
    };
    const move = (index: number, by: -1 | 1) => {
        const target = index + by;
        if (target < 0 || target >= items.length) return;
        const nextItems = [...items];
        const nextKeys = [...list];
        [nextItems[index], nextItems[target]] = [nextItems[target], nextItems[index]];
        [nextKeys[index], nextKeys[target]] = [nextKeys[target], nextKeys[index]];
        commit(nextItems, nextKeys);
    };
    const remove = (index: number) => commit(items.filter((_, position) => position !== index), list.filter((_, position) => position !== index));
    const add = () => {
        const fresh = blocks ? blankValue(def, choice) : def.item ? blankValue(def.item) : "";
        commit([...items, fresh], [...list, keys.next], keys.next + 1);
    };
    const replace = (index: number, next: unknown) => onChange(items.map((entry, position) => (position === index ? next : entry)));

    return (
        <div className="pfc-list pfc-struct-list" role="group" aria-label={label}>
            {items.length ? (
                <ol className="pfc-list-items">
                    {items.map((entry, index) => {
                        const at = `${path}[${index}]`;
                        const block = blocks ? blocks.find((candidate) => isPlain(entry) && candidate.name === entry[BLOCK_TYPE]) : undefined;
                        const itemDef: ValueDef | undefined = blocks ? (block ? { type: "object", fields: block.fields } : undefined) : def.item;
                        const flat = itemDef !== undefined && itemDef.type !== "object" && itemDef.type !== "list" && itemDef.type !== "blocks" && itemDef.type !== "image" && itemDef.type !== "link";
                        return (
                            <li key={list[index]} className="pfc-list-item" data-kind={flat ? "scalar" : "object"} data-invalid={context.invalidPath?.startsWith(at) || undefined}>
                                <span className="pfc-list-num" aria-hidden="true">
                                    {index + 1}
                                </span>
                                <div className="pfc-struct-item">
                                    {blocks ? <p className="pfc-struct-kind">{block ? block.label || block.name : T.unknownBlock(asText(isPlain(entry) ? entry[BLOCK_TYPE] : ""))}</p> : null}
                                    {itemDef ? (
                                        <ValueEditor
                                            def={itemDef}
                                            value={entry}
                                            onChange={(next) => replace(index, blocks && block && isPlain(next) ? { ...next, [BLOCK_TYPE]: block.name } : next)}
                                            path={at}
                                            context={context}
                                            label={T.item(label, index + 1)}
                                            labelled={false}
                                        />
                                    ) : null}
                                </div>
                                {disabled ? null : (
                                    <div className="pfc-list-tools">
                                        <IconButton icon="arrowUp" size="sm" label={T.up(index + 1)} onClick={() => move(index, -1)} disabled={index === 0} />
                                        <IconButton icon="arrowDown" size="sm" label={T.down(index + 1)} onClick={() => move(index, 1)} disabled={index === items.length - 1} />
                                        <IconButton icon="trash" size="sm" tone="danger" label={T.remove(index + 1)} onClick={() => remove(index)} />
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ol>
            ) : (
                <p className="pfc-list-empty">{T.empty}</p>
            )}
            {disabled ? null : (
                <div className="pfc-list-foot">
                    {blocks && blocks.length > 1 ? (
                        <span className="pfs-select-wrap">
                            <select id={choiceId} className="pfs-select" value={choice} aria-label={T.blockType} onChange={(event) => setChoice(event.target.value)}>
                                {blocks.map((block) => (
                                    <option key={block.name} value={block.name}>
                                        {block.label || block.name}
                                    </option>
                                ))}
                            </select>
                            <Icon name="chevronDown" size={14} />
                        </span>
                    ) : null}
                    <Button variant="outline" upper icon="plus" onClick={add} disabled={items.length >= max || (blocks !== null && !choice)}>
                        {T.add}
                    </Button>
                    <span className="pfc-list-count">
                        {items.length} / {max}
                    </span>
                </div>
            )}
        </div>
    );
}

/** İç içe görsel: önizleme, adres, alternatif metin ve (rol yükleyebiliyorsa) bilgisayardan yükleme */
function ImageParts({ value, onChange, id, invalid, context, label }: { value: unknown; onChange: (value: unknown) => void; id: string; invalid: boolean; context: Context; label: string }) {
    const image = isPlain(value) ? value : {};
    const src = asText(image.src);
    const [message, setMessage] = useState<string | null>(null);
    const [busy, startUpload] = useTransition();
    const picker = useRef<HTMLInputElement>(null);
    const { disabled } = context;
    const set = (part: string, next: string) => onChange({ ...image, [part]: next });

    const onPick = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        setMessage(null);
        startUpload(async () => {
            const body = await shrink(file);
            if (body.size > MAX_UPLOAD_BYTES) {
                setMessage(T.tooBig(MAX_UPLOAD_BYTES / (1024 * 1024)));
                return;
            }
            const form = new FormData();
            form.set("file", body, file.name);
            try {
                const answer = await uploadImage(form);
                if (answer.src) onChange({ src: answer.src, alt: asText(image.alt) });
                else setMessage(answer.error ?? T.failed);
            } catch {
                setMessage(T.offline);
            }
        });
    };

    return (
        <div className="pfc-struct-image">
            <div className="pfc-struct-thumb">
                {/* Yazılan adres olduğu gibi gösterilir: herhangi bir https adresi olabilir */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {src.trim() ? <img src={src.trim()} alt="" /> : <span>{T.noImage}</span>}
            </div>
            <div className="pfc-parts">
                <div className={cx("pfs-field", "pfs-field-sm", invalid && "is-invalid", disabled && "is-disabled")}>
                    <input id={id} className="pfs-input" type="text" value={src} placeholder={T.src} aria-label={T.hrefLabel(label)} aria-invalid={invalid || undefined} disabled={disabled} onChange={(event) => set("src", event.target.value)} />
                </div>
                <div className={cx("pfs-field", "pfs-field-sm", disabled && "is-disabled")}>
                    <input className="pfs-input" type="text" value={asText(image.alt)} placeholder={T.alt} aria-label={T.altLabel(label)} disabled={disabled} onChange={(event) => set("alt", event.target.value)} />
                </div>
                {context.mayUpload && !disabled ? (
                    <div className="pfc-struct-upload">
                        <input ref={picker} type="file" accept="image/*" hidden onChange={onPick} />
                        <Button variant="outline" size="sm" upper icon="upload" onClick={() => picker.current?.click()} disabled={busy}>
                            {busy ? T.uploading : T.upload}
                        </Button>
                        {message ? (
                            <span className="pfc-error" role="alert">
                                {message}
                            </span>
                        ) : null}
                    </div>
                ) : null}
            </div>
        </div>
    );
}

/** İç içe JSON: metin olarak; geçerli olduğu her an değere yazılır, geçersizken eski değer kalır ve bu söylenir */
function JsonText({ value, onChange, id, invalid, disabled, label, labelled }: { value: unknown; onChange: (value: unknown) => void; id: string; invalid: boolean; disabled: boolean; label: string; labelled: boolean }) {
    const [draft, setDraft] = useState(() => (value === undefined || value === null ? "" : JSON.stringify(value, null, 2)));
    const [broken, setBroken] = useState(false);
    const note: ReactNode = broken ? <span className="pfc-error">{T.badJson}</span> : null;
    return (
        <>
            <div className={cx("pfs-field", "pfs-field-multi", (invalid || broken) && "is-invalid", disabled && "is-disabled")}>
                <textarea
                    id={id}
                    className="pfs-input pfc-json"
                    rows={4}
                    value={draft}
                    disabled={disabled}
                    spellCheck={false}
                    aria-label={labelled ? undefined : label}
                    aria-invalid={invalid || broken || undefined}
                    onChange={(event) => {
                        const next = event.target.value;
                        setDraft(next);
                        if (next.trim() === "") {
                            setBroken(false);
                            onChange(null);
                            return;
                        }
                        try {
                            onChange(JSON.parse(next));
                            setBroken(false);
                        } catch {
                            setBroken(true);
                        }
                    }}
                />
            </div>
            {note}
        </>
    );
}
