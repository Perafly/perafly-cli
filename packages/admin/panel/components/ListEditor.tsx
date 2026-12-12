"use client";

/*
 * Bir liste alanının düzenleyicisi: telefonlar, öne çıkanlar, sayaçlar, sık sorulan sorular.
 *
 * Görünen girdilerin adı yoktur; liste, forma tek bir gizli girdiyle JSON olarak gider (biçimi lib/admin/fields.ts
 * "Liste alanı" bölümünde). JavaScript yüklenmeden gönderilen formda o gizli girdi kayıttaki değeri taşır: liste
 * olduğu gibi kalır.
 *
 * Görünüş arayüz takımındandır: girdiler gri dolgulu kutu, satır araçları simge düğmesi, "Ekle" çerçeveli büyük harfli
 * küçük düğme (../../docs/reference.md §8).
 */
import { useRef, useState, type CSSProperties } from "react";
import type { Field } from "@perafly/site";
import { Icon } from "../../editor/icons";
import { Button, IconButton, cx } from "../../editor/shell/ui";
import { texts } from "../../i18n";
import { emptyListItem, fieldLabel, listShape, parseList, type ListItem } from "../lib/fields";
import { useSignalChange } from "./changes";
import "../styles/fields.css";

const T = texts({
    tr: {
        item: (label: string, position: number) => `${label}, ${position}. öge`,
        required: " (zorunlu)",
        up: (position: number) => `${position}. ögeyi yukarı taşı`,
        down: (position: number) => `${position}. ögeyi aşağı taşı`,
        remove: (position: number) => `${position}. ögeyi sil`,
        empty: "Henüz öge yok.",
        add: "Ekle",
    },
    en: {
        item: (label: string, position: number) => `${label}, item ${position}`,
        required: " (required)",
        up: (position: number) => `Move item ${position} up`,
        down: (position: number) => `Move item ${position} down`,
        remove: (position: number) => `Delete item ${position}`,
        empty: "No items yet.",
        add: "Add",
    },
});

interface Props {
    id: string;
    field: Field;
    /** Gizli girdinin adı (`f.<alan>`) */
    name: string;
    /** Listenin JSON'u (`formValues` ya da son gönderilen değer) */
    value: string;
    disabled: boolean;
    /** Hatanın bulunduğu öge (sıfırdan) ve alt alanı, varsa (lib/admin/fields.ts `listPosition`) */
    invalid?: { index: number; sub?: string };
    describedBy?: string;
}

interface Row {
    /** Sıra değişince girdilerin karışmaması için */
    key: number;
    value: ListItem;
}

/** Bu uzunluğa kadar metin tek satırlık girdi alır (bir soru, bir adres); daha uzunu çok satırlı */
const ONE_LINE = 300;

/** Bir satırdaki alanın eni en çok bu kadar karakterle orantılanır; daha uzun metin satırın kalanını alır */
const WIDEST = 40;

/**
 * Alt alanın yaklaşık kaç karakterlik yer istediği: satırdaki alanlar eni buna göre paylaşır (fields.css `--chars`).
 * Sayı ve kısa ek dar durur, açıklama geniş; hepsi eşit olsaydı kısa alan boş kalır, uzun metin kesilirdi.
 */
const chars = (sub: Field): number => {
    switch (sub.type) {
        case "number":
            return 8;
        case "date":
            return 12;
        case "boolean":
            return 6;
        case "select":
            return Math.min(28, Math.max(8, ...(sub.options ?? []).map((option) => option.length + 4)));
        default:
            return Math.min(WIDEST, Math.max(6, sub.maxLength ?? WIDEST));
    }
};

interface ControlProps {
    /** Ögenin kendisi ya da nesnenin bir alt alanı */
    definition: { type: string; maxLength?: number; integer?: boolean; min?: number; max?: number; options?: string[]; required?: boolean };
    value: string;
    onChange: (value: string) => void;
    disabled: boolean;
    label: string;
    /** Görünür etiket yoksa (tek değerli liste) erişilebilir ad */
    labelled: boolean;
    autoFocus: boolean;
    invalid: boolean;
    id: string;
}

/** Tek bir değerin girdisi: türüne göre metin, sayı, tarih, seçim ya da kutu */
function Control({ definition, value, onChange, disabled, label, labelled, autoFocus, invalid, id }: ControlProps) {
    const shared = { id, disabled, autoFocus, className: "pfs-input", "aria-label": labelled ? undefined : label, "aria-invalid": invalid || undefined };
    const box = (multiline: boolean) => cx("pfs-field", multiline ? "pfs-field-multi" : "pfs-field-sm", invalid && "is-invalid", disabled && "is-disabled");
    switch (definition.type) {
        case "number":
            // Sayı girdisi yerine metin: virgüllü ondalık da yazılabilsin, fare tekeri değeri değiştirmesin
            return (
                <div className={box(false)}>
                    <input {...shared} type="text" inputMode="decimal" value={value} onChange={(event) => onChange(event.target.value)} />
                </div>
            );
        case "date":
            return (
                <div className={box(false)}>
                    <input {...shared} type="date" value={value} onChange={(event) => onChange(event.target.value)} />
                </div>
            );
        case "select":
            return (
                <span className="pfs-select-wrap is-block">
                    <select {...shared} className="pfs-select" value={value} onChange={(event) => onChange(event.target.value)}>
                        <option value="">—</option>
                        {/* Şemadan çıkarılmış bir seçenek kayıtta duruyorsa yerini korur */}
                        {value && !(definition.options ?? []).includes(value) ? <option value={value}>{value}</option> : null}
                        {(definition.options ?? []).map((option) => (
                            <option key={option} value={option}>
                                {option}
                            </option>
                        ))}
                    </select>
                    <Icon name="chevronDown" size={14} />
                </span>
            );
        case "boolean":
            return (
                <span className="pfc-check">
                    <input {...shared} className={undefined} type="checkbox" checked={value === "on"} onChange={(event) => onChange(event.target.checked ? "on" : "")} />
                </span>
            );
        default:
            return (definition.maxLength ?? Infinity) > ONE_LINE ? (
                <div className={box(true)}>
                    <textarea {...shared} rows={3} value={value} maxLength={definition.maxLength} onChange={(event) => onChange(event.target.value)} />
                </div>
            ) : (
                <div className={box(false)}>
                    <input {...shared} type="text" value={value} maxLength={definition.maxLength} onChange={(event) => onChange(event.target.value)} />
                </div>
            );
    }
}

export function ListEditor({ id, field, name, value, disabled, invalid, describedBy }: Props) {
    const shape = listShape(field);
    // Satır anahtarları bileşenin içinde sayılır: sunucuda ve tarayıcıda aynı çıkar (girdilerin `id`'sine de girer)
    const [list, setList] = useState<{ rows: Row[]; next: number }>(() => {
        const rows = (parseList(field, value) ?? []).map((item, index) => ({ key: index, value: item }));
        return { rows, next: rows.length };
    });
    /** "Ekle" ile gelen satır: ilk girdisi odağı alır */
    const [added, setAdded] = useState<number | null>(null);
    const hidden = useRef<HTMLInputElement>(null);
    const json = JSON.stringify(list.rows.map((row) => row.value));
    // Değer programla değişir (ekle, taşı, sil, satırdaki girdi): formun değişiklik izlemesine söylenir
    useSignalChange(hidden, json);
    if (!shape) return null;

    const { rows } = list;
    const max = field.maxItems ?? 50;
    const label = fieldLabel(field);

    const update = (change: (rows: Row[]) => Row[]) => setList((current) => ({ ...current, rows: change(current.rows) }));
    const change = (key: number, next: ListItem) => update((current) => current.map((row) => (row.key === key ? { ...row, value: next } : row)));
    const remove = (key: number) => update((current) => current.filter((row) => row.key !== key));
    const move = (index: number, by: -1 | 1) =>
        update((current) => {
            const target = index + by;
            if (target < 0 || target >= current.length) return current;
            const next = [...current];
            [next[index], next[target]] = [next[target], next[index]];
            return next;
        });
    const add = () => {
        setAdded(list.next);
        setList((current) => ({ rows: [...current.rows, { key: current.next, value: emptyListItem(field) }], next: current.next + 1 }));
    };

    return (
        <div className="pfc-list" id={id} role="group" aria-label={label} aria-describedby={describedBy}>
            <input ref={hidden} type="hidden" name={name} value={json} disabled={disabled} />
            {rows.length ? (
                <ol className="pfc-list-items">
                    {rows.map((row, index) => (
                        <li key={row.key} className="pfc-list-item" data-kind={shape.kind} data-invalid={invalid?.index === index || undefined}>
                            <span className="pfc-list-num" aria-hidden="true">
                                {index + 1}
                            </span>
                            {shape.kind === "scalar" ? (
                                <Control
                                    id={`${id}-${row.key}`}
                                    definition={shape.item}
                                    value={row.value as string}
                                    onChange={(next) => change(row.key, next)}
                                    disabled={disabled}
                                    label={T.item(label, index + 1)}
                                    labelled={false}
                                    autoFocus={added === row.key}
                                    invalid={invalid?.index === index}
                                />
                            ) : (
                                <div className="pfc-list-fields">
                                    {shape.fields.map((sub, position) => {
                                        const item = row.value as Record<string, string>;
                                        const controlId = `${id}-${row.key}-${sub.name}`;
                                        return (
                                            <div
                                                key={sub.name}
                                                className={cx("pfc-sub", "pfc-list-field", (sub.maxLength ?? Infinity) > ONE_LINE && sub.type === "text" && "pfc-list-field-wide")}
                                                style={{ "--chars": chars(sub) } as CSSProperties}
                                            >
                                                <label htmlFor={controlId} className="pfc-sublabel">
                                                    {fieldLabel(sub)}
                                                    {sub.required ? <span className="pfc-req">{T.required}</span> : null}
                                                </label>
                                                <Control
                                                    id={controlId}
                                                    definition={sub}
                                                    value={item[sub.name] ?? ""}
                                                    onChange={(next) => change(row.key, { ...item, [sub.name]: next })}
                                                    disabled={disabled}
                                                    label={fieldLabel(sub)}
                                                    labelled
                                                    autoFocus={added === row.key && position === 0}
                                                    // Alt alanı bilinmeyen hata satırın ilk girdisine yazılır
                                                    invalid={invalid?.index === index && (invalid.sub ? invalid.sub === sub.name : position === 0)}
                                                />
                                                {sub.help ? <span className="pfc-help">{sub.help}</span> : null}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                            {disabled ? null : (
                                <div className="pfc-list-tools">
                                    <IconButton icon="arrowUp" size="sm" label={T.up(index + 1)} onClick={() => move(index, -1)} disabled={index === 0} />
                                    <IconButton icon="arrowDown" size="sm" label={T.down(index + 1)} onClick={() => move(index, 1)} disabled={index === rows.length - 1} />
                                    <IconButton icon="trash" size="sm" tone="danger" label={T.remove(index + 1)} onClick={() => remove(row.key)} />
                                </div>
                            )}
                        </li>
                    ))}
                </ol>
            ) : (
                <p className="pfc-list-empty">{T.empty}</p>
            )}
            {disabled ? null : (
                <div className="pfc-list-foot">
                    <Button variant="outline" upper icon="plus" onClick={add} disabled={rows.length >= max}>
                        {T.add}
                    </Button>
                    <span className="pfc-list-count">
                        {rows.length} / {max}
                    </span>
                </div>
            )}
        </div>
    );
}
