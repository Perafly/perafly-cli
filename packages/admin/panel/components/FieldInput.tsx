"use client";

/*
 * Kayıt formunun bir alanı; koleksiyonun şemasındaki tanımından çizilir. Girdi adları lib/admin/fields.ts'ten gelir
 * (`inputName`); kaydetme eylemi onları aynı adlarla geri okur.
 *
 * Görünüş başvuru panelin kayıt düzenleyicisindeki alanlardır (../../docs/reference.md §8): etiket üstte (12/16 px,
 * 500), girdi arayüz takımının gri dolgulu kutusu (`pfs-field`, `pfs-select`), yardım ve hata altta. Onay kutusu gerçek
 * bir onay kutusudur: JavaScript'siz gönderilen formda da değerini taşır.
 */
import { useState, type ReactNode } from "react";
import { formatMoney, type Field } from "@perafly/site";
import { Icon } from "../../editor/icons";
import { cx } from "../../editor/shell/ui";
import { UI_LOCALE, texts } from "../../i18n";
import { useFormAnswer } from "./ActionForm";
import { ImageInput } from "./ImageInput";
import { ListEditor } from "./ListEditor";
import { RichTextEditor } from "./RichTextEditor";
import { StructuredEditor } from "./StructuredEditor";
import { fieldLabel, inputName, isDay, isStructured, listPosition, listShape, type FormValues } from "../lib/fields";
import "../styles/fields.css";

const T = texts({
    tr: {
        moment: "2026-03-04 ya da 2026-03-04T10:30:00Z",
        file: "public/belgeler/katalog.pdf",
        href: "/hakkimizda ya da https://…",
        address: "Adres",
        linkText: "Bağlantı metni",
        newTab: "Yeni sekmede açılsın",
        required: " (zorunlu)",
    },
    en: {
        moment: "2026-03-04 or 2026-03-04T10:30:00Z",
        file: "public/documents/catalog.pdf",
        href: "/about or https://…",
        address: "URL",
        linkText: "Link text",
        newTab: "Open in a new tab",
        required: " (required)",
    },
});

export interface RelationOption {
    id: string;
    title: string;
}

interface Props {
    field: Field;
    /** Kaydın değerleri (lib/admin/fields.ts `formValues`) */
    initial: FormValues;
    /** İlişkili koleksiyonun kayıtları; bu oturum onu okuyabiliyorsa */
    relation?: RelationOption[];
    /** Yapılı alanların içindeki ilişkiler için: koleksiyon adı → kayıtlar */
    relations?: Readonly<Record<string, readonly RelationOption[]>>;
    /** Taslaksız koleksiyon `required`'ı her kayıtta denetler; taslaklıda yalnız yayınlarken denetlenir */
    enforceRequired: boolean;
    disabled: boolean;
    /** Rol depolamaya dosya yükleyebiliyor mu (görsel alanındaki "Görsel yükle") */
    mayUpload: boolean;
    /** Ad yalnız ekran okuyucuya: alan, adını başlığında zaten taşıyan kartın tek alanıdır ("Metin" kartında "Metin") */
    labelHidden?: boolean;
    /**
     * Mağazanın tutar alanı (kuruş): para birimi. Girdi kuruş kalır; altında tutarın para olarak yazılışı görünür ve
     * yazdıkça güncellenir ("4990" → "₺49,90")
     */
    money?: string;
}

/** Kuruş girdisinin para olarak yazılışı; tamsayı değilse boş */
const moneyText = (raw: string, currency: string): string => (/^\s*-?\d{1,15}\s*$/.test(raw) ? formatMoney(Number(raw.trim()), currency, UI_LOCALE) : "");

/** Bu uzunluğa kadar metin tek satırlık girdi alır; daha uzunu çok satırlı */
const ONE_LINE = 200;

export function FieldInput({ field, initial, relation, relations = {}, enforceRequired, disabled, mayUpload, labelHidden, money }: Props) {
    const answer = useFormAnswer();
    // Tutar alanında kişinin yazdığı (yazılana dek gösterilen değer): altındaki para yazılışı bundan çıkar
    const [typed, setTyped] = useState<string | null>(null);
    const value = (part?: string): string => {
        const name = inputName(field.name, part);
        return answer.values?.[name] ?? initial[name] ?? "";
    };
    const id = `f-${field.name}`;
    const invalid = answer.field === field.name;
    const required = enforceRequired && field.required;
    const priced = Boolean(money) && field.type === "number";
    const describedBy = [priced ? `${id}-money` : "", field.help ? `${id}-help` : "", invalid ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
    const shared = { id, name: inputName(field.name), disabled, required, className: "pfs-input", "aria-invalid": invalid || undefined, "aria-describedby": describedBy };
    /** Takımın gri dolgulu kutusu: tek satır 36 px, çok satır kendi yüksekliğinde */
    const box = (multiline = false) => cx("pfs-field", multiline ? "pfs-field-multi" : "pfs-field-sm", invalid && "is-invalid", disabled && "is-disabled");
    /** Kendi etiketini taşıyan girdiler dışında alanın adı bir `label`'dır; liste ve zengin metinde düz başlık */
    let labelFor: string | undefined = id;
    /** Onay kutusunda ad kutunun yanında durur */
    let inline = false;

    const select = (children: ReactNode) => (
        // Anahtar, gösterilecek değer değişince denetimi yeniden kurar: React bir seçimin varsayılanını taşımaz.
        // Yayılımdan önce durur: sonra gelseydi alt ögeler anahtarsız liste olarak derlenirdi
        <span className="pfs-select-wrap is-block">
            <select key={value()} {...shared} className="pfs-select" defaultValue={value()}>
                {children}
            </select>
            <Icon name="chevronDown" size={14} />
        </span>
    );

    let control;
    if (isStructured(field)) {
        labelFor = undefined;
        // Anahtar: gösterilecek değer değişince (kayıt, hatadan sonra) düzenleyici yeni değerle baştan kurulur
        control = (
            <StructuredEditor
                key={value()}
                id={id}
                field={field}
                name={inputName(field.name)}
                value={value()}
                disabled={disabled}
                invalidPath={invalid ? answer.path : undefined}
                describedBy={describedBy}
                relations={relations}
                mayUpload={mayUpload}
            />
        );
    } else if (listShape(field)) {
        labelFor = undefined;
        // Anahtar: gösterilecek değer değişince (kayıt, yenileme) düzenleyici yeni değerle baştan kurulur
        control = <ListEditor key={value()} id={id} field={field} name={inputName(field.name)} value={value()} disabled={disabled} invalid={invalid ? (listPosition(answer.path) ?? { index: -1 }) : undefined} describedBy={describedBy} />;
    } else {
        switch (field.type) {
            case "richtext":
                labelFor = undefined;
                control = <RichTextEditor key={value()} id={id} name={inputName(field.name)} value={value()} disabled={disabled} invalid={invalid} labelledBy={`${id}-label`} describedBy={describedBy} maxLength={field.maxLength} />;
                break;
            case "text":
                control =
                    (field.maxLength ?? Infinity) > ONE_LINE ? (
                        <div className={box(true)}>
                            <textarea {...shared} rows={4} defaultValue={value()} maxLength={field.maxLength} />
                        </div>
                    ) : (
                        <div className={box()}>
                            <input {...shared} type="text" defaultValue={value()} maxLength={field.maxLength} />
                        </div>
                    );
                break;
            case "number":
                // Metin girdisi: virgüllü ondalık da yazılabilsin (lib/admin/fields.ts çevirir), fare tekeri değeri değiştirmesin
                control = (
                    <>
                        <div className={box()}>
                            <input
                                {...shared}
                                type="text"
                                inputMode={field.integer ? "numeric" : "decimal"}
                                defaultValue={value()}
                                onInput={priced ? (event) => setTyped(event.currentTarget.value) : undefined}
                            />
                        </div>
                        {priced && money ? (
                            <p className="pfc-money" id={`${id}-money`}>
                                {moneyText(typed ?? value(), money)}
                            </p>
                        ) : null}
                    </>
                );
                break;
            case "date":
                // Gün, tarih seçiciyle düzenlenir. İçinde saat olan değer metin kalır (ISO 8601): saat kaybolmasın
                control = (
                    <div className={box()}>
                        {isDay(value()) ? <input {...shared} type="date" defaultValue={value()} /> : <input {...shared} type="text" defaultValue={value()} placeholder={T.moment} />}
                    </div>
                );
                break;
            case "boolean":
                inline = true;
                // Gizli girdi, kutu işaretli değilken "bu alan formdaydı" der (lib/admin/fields.ts)
                control = (
                    <>
                        <input type="hidden" name={inputName(field.name)} value="" disabled={disabled} />
                        <input {...shared} className={undefined} required={false} type="checkbox" defaultChecked={value() === "on"} />
                    </>
                );
                break;
            case "select":
                control = select(
                    <>
                        <option value="">—</option>
                        {/* Şemadan çıkarılmış bir seçenek kayıtta duruyorsa yerini korur */}
                        {value() && !(field.options ?? []).includes(value()) ? <option value={value()}>{value()}</option> : null}
                        {(field.options ?? []).map((option) => (
                            <option key={option} value={option}>
                                {option}
                            </option>
                        ))}
                    </>
                );
                break;
            case "relation":
                control = relation ? (
                    select(
                        <>
                            <option value="">—</option>
                            {/* Listede olmayan (ilk sayfanın ötesindeki) kayıt yerini korur */}
                            {value() && !relation.some((option) => option.id === value()) ? <option value={value()}>{value()}</option> : null}
                            {relation.map((option) => (
                                <option key={option.id} value={option.id}>
                                    {option.title}
                                </option>
                            ))}
                        </>
                    )
                ) : (
                    <div className={box()}>
                        <input {...shared} type="text" defaultValue={value()} placeholder="rec_…" />
                    </div>
                );
                break;
            case "image":
                control = (
                    <ImageInput
                        key={`${value("src")}\n${value("alt")}`}
                        id={id}
                        field={field}
                        src={value("src")}
                        alt={value("alt")}
                        disabled={disabled}
                        required={required}
                        invalid={invalid}
                        describedBy={describedBy}
                        mayUpload={mayUpload}
                    />
                );
                break;
            case "file":
                // Depolamadaki yol: Dosyalar ekranında dosyanın yolu kopyalanır
                control = (
                    <div className={box()}>
                        <input {...shared} type="text" defaultValue={value()} placeholder={T.file} spellCheck={false} />
                    </div>
                );
                break;
            case "json":
                control = (
                    <div className={box(true)}>
                        <textarea {...shared} className="pfs-input pfc-json" rows={6} defaultValue={value()} spellCheck={false} />
                    </div>
                );
                break;
            case "link":
                control = (
                    <div className="pfc-parts">
                        <div className={box()}>
                            <input {...shared} name={inputName(field.name, "href")} type="text" defaultValue={value("href")} placeholder={T.href} aria-label={T.address} />
                        </div>
                        <div className={cx("pfs-field", "pfs-field-sm", disabled && "is-disabled")}>
                            <input className="pfs-input" name={inputName(field.name, "label")} type="text" defaultValue={value("label")} placeholder={T.linkText} aria-label={T.linkText} disabled={disabled} />
                        </div>
                        <label className="pfc-check">
                            <input type="hidden" name={inputName(field.name, "newTab")} value="" disabled={disabled} />
                            <input name={inputName(field.name, "newTab")} type="checkbox" defaultChecked={value("newTab") === "on"} disabled={disabled} />
                            <span className="pfc-check-label">{T.newTab}</span>
                        </label>
                    </div>
                );
                break;
            default:
                return null;
        }
    }

    const label = (
        <>
            {fieldLabel(field)}
            {field.required ? <span className="pfc-req">{T.required}</span> : null}
        </>
    );
    return (
        <div className={cx("pfc-field", `pfc-field-${field.type}`)}>
            {inline ? (
                <div className="pfc-check">
                    {control}
                    <label className="pfc-check-label" id={`${id}-label`} htmlFor={id}>
                        {label}
                    </label>
                </div>
            ) : (
                <>
                    {labelFor ? (
                        <label className={cx("pfc-label", labelHidden && "pfs-vh")} id={`${id}-label`} htmlFor={labelFor}>
                            {label}
                        </label>
                    ) : (
                        <span className={cx("pfc-label", labelHidden && "pfs-vh")} id={`${id}-label`}>
                            {label}
                        </span>
                    )}
                    {control}
                </>
            )}
            {field.help ? (
                <p className="pfc-help" id={`${id}-help`}>
                    {field.help}
                </p>
            ) : null}
            {/* Sesli okunan, formun üstündeki iletidir; bu, girdinin yanında kalır */}
            {invalid && answer.error ? (
                <p className="pfc-error" id={`${id}-error`}>
                    {answer.error}
                </p>
            ) : null}
        </div>
    );
}
