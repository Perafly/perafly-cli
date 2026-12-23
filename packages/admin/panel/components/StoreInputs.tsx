"use client";

/*
 * Mağaza formlarının girdileri: tutar, etiketler ve kopyalanan alan. Görünüşleri panelin sabit form girdileridir
 * (./ActionForm.tsx `Input`): etiket, alan, açıklama; hatadan sonra yazılanı gösterirler.
 *
 * `MoneyInput`: tutar ana birimle yazılır ("49,90"), API'ye kuruşla gider. Girdi kuruşu alır (`defaultMinor`), ana birimi
 * gösterir ve ana birimi gönderir; sunucudaki işlem `minorFromMajor` ile (../lib/store.ts; işlemlerde `moneyField`,
 * ../../actions/storeShared.ts) tamsayı kuruşa çevirir. Kayan noktalı sayıyla hesap yapılmaz.
 *
 * `TagInput`: virgülle ayrılmış etiketler. JavaScript'siz düz bir yazı alanıdır; JavaScript'le etiketler çip olur, Enter
 * ya da virgül ekler, geri silme sonuncuyu kaldırır. İkisinde de gönderilen değer virgülle birleşmiş listedir; sunucu
 * `tagsFrom` ile ayırır. `suggestions` öneri listesidir (mağazanın var olan etiketleri); `max` en çok kaç etiket
 * tutulacağıdır (ürün etiketinde 50, gönderim seçeneğinin ülkelerinde 250).
 *
 * `CopyField`: salt okunur değer ve "Kopyala" düğmesi (uzantının adresi, sırrı, sipariş bağlantısı). `secret` değeri
 * gizler; göster düğmesi açar.
 */
import { useEffect, useId, useState, type ComponentProps, type ReactNode } from "react";
import { Icon } from "../../editor/icons";
import { cx } from "../../editor/shell/ui";
import { UI_LANG, UI_LOCALE, texts } from "../../i18n";
import { MAX_TAGS, majorFromMinor, tagsFrom } from "../lib/store";
import { useFormAnswer } from "./ActionForm";
import "../styles/fields.css";
import "../styles/kit.css";

const T = texts({
    tr: {
        remove: (tag: string) => `Kaldır: ${tag}`,
        addTag: "Etiket ekleyin",
        tagHint: "Virgülle ayırın",
        copy: "Kopyala",
        copied: "Kopyalandı",
        copyFailed: "Kopyalanamadı; değeri seçip kendiniz kopyalayın.",
        show: "Göster",
        hide: "Gizle",
    },
    en: {
        remove: (tag: string) => `Remove ${tag}`,
        addTag: "Add a tag",
        tagHint: "Separate with commas",
        copy: "Copy",
        copied: "Copied",
        copyFailed: "Couldn't copy; select the value and copy it yourself.",
        show: "Show",
        hide: "Hide",
    },
});

/** Para biriminin simgesi ve yeri (önce ya da sonra), arayüzün dilinde */
const currencyAffix = (currency: string): { symbol: string; after: boolean } => {
    try {
        const parts = new Intl.NumberFormat(UI_LOCALE, { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(1);
        const index = parts.findIndex((part) => part.type === "currency");
        const integer = parts.findIndex((part) => part.type === "integer");
        return { symbol: parts[index]?.value ?? currency, after: index > integer };
    } catch {
        return { symbol: currency, after: true };
    }
};

function FieldFrame({ label, hint, hintId, children }: { label?: string; hint?: string; hintId: string; children: ReactNode }) {
    if (!label) return <>{children}</>;
    return (
        <label className="pfc-field">
            <span className="pfc-label">{label}</span>
            {children}
            {hint ? (
                <span className="pfc-help" id={hintId}>
                    {hint}
                </span>
            ) : null}
        </label>
    );
}

export interface MoneyInputProps extends Omit<ComponentProps<"input">, "name" | "defaultValue" | "type"> {
    name: string;
    /** Para birimi (mağazanın: `settings.currency`) */
    currency: string;
    /** Kuruş; boş alan için `null` */
    defaultMinor?: number | null;
    label?: string;
    hint?: string;
    /** Tablo hücresinde dar girdi (etiketsiz; `aria-label` verin) */
    inline?: boolean;
}

export function MoneyInput({ name, currency, defaultMinor, label, hint, inline, className, ...rest }: MoneyInputProps) {
    const answer = useFormAnswer();
    const hintId = useId();
    const invalid = answer.field === name;
    const affix = currencyAffix(currency);
    const initial = answer.values?.[name] ?? (typeof defaultMinor === "number" && Number.isInteger(defaultMinor) ? majorFromMinor(defaultMinor, UI_LANG) : "");
    return (
        <FieldFrame label={inline ? undefined : label} hint={hint} hintId={hintId}>
            <span className={cx("pfs-field", "pfs-field-sm", "pfk-money", inline && "pfk-money-inline", invalid && "is-invalid", rest.disabled && "is-disabled")}>
                {affix.after ? null : (
                    <span className="pfk-money-symbol" aria-hidden="true">
                        {affix.symbol}
                    </span>
                )}
                <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    name={name}
                    defaultValue={initial}
                    pattern="\d{1,9}([.,]\d{1,2})?"
                    aria-invalid={invalid || undefined}
                    aria-describedby={hint && !inline ? hintId : undefined}
                    {...rest}
                    className={cx("pfs-input", className)}
                />
                {affix.after ? (
                    <span className="pfk-money-symbol is-after" aria-hidden="true">
                        {affix.symbol}
                    </span>
                ) : null}
            </span>
        </FieldFrame>
    );
}

export interface TagInputProps {
    name: string;
    label?: string;
    hint?: string;
    defaultTags?: readonly string[];
    suggestions?: readonly string[];
    /** En çok kaç etiket (verilmezse ürün etiketlerinin sınırı, `MAX_TAGS`); dolunca yazma girdisi kalkar */
    max?: number;
    disabled?: boolean;
    /** Etiketsizken ekran okuyucu adı */
    "aria-label"?: string;
}

export function TagInput({ name, label, hint, defaultTags = [], suggestions = [], max = MAX_TAGS, disabled, ...rest }: TagInputProps) {
    const answer = useFormAnswer();
    const hintId = useId();
    const listId = useId();
    const typedBack = answer.values?.[name];
    const [tags, setTags] = useState<string[]>(() => tagsFrom(typedBack !== undefined ? typedBack : defaultTags.join(","), max));
    const [draft, setDraft] = useState("");
    const [enhanced, setEnhanced] = useState(false);
    useEffect(() => setEnhanced(true), []);
    const invalid = answer.field === name;
    const hintText = hint ?? T.tagHint;

    if (!enhanced) {
        return (
            <FieldFrame label={label} hint={hintText} hintId={hintId}>
                <span className={cx("pfs-field", "pfs-field-sm", invalid && "is-invalid", disabled && "is-disabled")}>
                    <input
                        type="text"
                        name={name}
                        defaultValue={tags.join(", ")}
                        disabled={disabled}
                        aria-label={label ? undefined : rest["aria-label"]}
                        aria-describedby={label ? hintId : undefined}
                        className="pfs-input"
                    />
                </span>
            </FieldFrame>
        );
    }

    const add = (text: string) => {
        setTags(tagsFrom([...tags, ...text.split(",")].join(","), max));
        setDraft("");
    };
    const remove = (tag: string) => setTags((current) => current.filter((entry) => entry !== tag));
    const offered = suggestions.filter((tag) => !tags.some((entry) => entry.toLocaleLowerCase("tr") === tag.toLocaleLowerCase("tr")));

    const field = (
        <span className={cx("pfs-field", "pfk-tags", invalid && "is-invalid", disabled && "is-disabled")}>
            <input type="hidden" name={name} value={[...tags, ...(draft.trim() ? [draft.trim()] : [])].join(",")} />
            {tags.map((tag) => (
                <span key={tag} className="pfk-tag">
                    {tag}
                    {disabled ? null : (
                        <button type="button" aria-label={T.remove(tag)} onClick={() => remove(tag)}>
                            <Icon name="close" size={12} />
                        </button>
                    )}
                </span>
            ))}
            {disabled || tags.length >= max ? null : (
                <input
                    type="text"
                    className="pfs-input"
                    value={draft}
                    list={offered.length ? listId : undefined}
                    placeholder={tags.length ? undefined : T.addTag}
                    aria-label={label ?? rest["aria-label"] ?? T.addTag}
                    aria-describedby={hintId}
                    onChange={(event) => {
                        const value = event.target.value;
                        if (value.includes(",")) add(value);
                        else setDraft(value);
                    }}
                    onKeyDown={(event) => {
                        if (event.key === "Enter" && draft.trim()) {
                            event.preventDefault();
                            add(draft);
                        } else if (event.key === "Backspace" && !draft && tags.length) {
                            setTags(tags.slice(0, -1));
                        }
                    }}
                    onBlur={() => (draft.trim() ? add(draft) : undefined)}
                />
            )}
            {offered.length ? (
                <datalist id={listId}>
                    {offered.map((tag) => (
                        <option key={tag} value={tag} />
                    ))}
                </datalist>
            ) : null}
        </span>
    );

    // Çipler bir `label`'ın içinde duramaz (kaldır düğmeleri etikete tıklamayı yutar): etiket ayrı yazılır
    return (
        <div className="pfc-field">
            {label ? <span className="pfc-label">{label}</span> : null}
            {field}
            <span className="pfc-help" id={hintId}>
                {hintText}
            </span>
        </div>
    );
}

export function CopyField({ value, label, secret, hint }: { value: string; label?: string; secret?: boolean; hint?: string }) {
    const hintId = useId();
    const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
    const [revealed, setRevealed] = useState(!secret);
    useEffect(() => {
        if (state !== "copied") return;
        const timer = setTimeout(() => setState("idle"), 2000);
        return () => clearTimeout(timer);
    }, [state]);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(value);
            setState("copied");
        } catch {
            setState("failed");
        }
    };
    return (
        <div className="pfc-field">
            {label ? <span className="pfc-label">{label}</span> : null}
            <div className="pfk-copy">
                <span className="pfs-field pfs-field-sm is-readonly">
                    <input
                        type={revealed ? "text" : "password"}
                        className="pfs-input"
                        value={value}
                        readOnly
                        aria-label={label}
                        aria-describedby={hint || state === "failed" ? hintId : undefined}
                        onFocus={(event) => event.currentTarget.select()}
                    />
                </span>
                {secret ? (
                    <button type="button" className="pfs-btn pfs-btn-outline pfs-btn-sm" onClick={() => setRevealed(!revealed)}>
                        <span className="pfs-btn-text">{revealed ? T.hide : T.show}</span>
                    </button>
                ) : null}
                <button type="button" className="pfs-btn pfs-btn-outline pfs-btn-sm pfs-btn-upper" onClick={copy}>
                    <Icon name={state === "copied" ? "check" : "copy"} size={16} />
                    <span className="pfs-btn-text" aria-live="polite">
                        {state === "copied" ? T.copied : T.copy}
                    </span>
                </button>
            </div>
            {hint || state === "failed" ? (
                <span className="pfc-help" id={hintId}>
                    {state === "failed" ? T.copyFailed : hint}
                </span>
            ) : null}
        </div>
    );
}
