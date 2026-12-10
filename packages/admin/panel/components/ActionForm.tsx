"use client";

/*
 * Bir Server Action'a gönderilen ve yanıtını gösteren form.
 *
 * `useActionState` işlemi çalıştırır ve yanıtını tutar: bir hata, bir bilgi ve (hatadan sonra) kişinin yazdıkları.
 * React bir formun alanlarını işlem bitince sıfırlar, bu yüzden alanlar varsayılanlarını o yanıttan alır:
 * `useFormAnswer()` onu okumanın yoludur. Form JavaScript yüklenmeden de çalışır.
 *
 * Gönder düğmesi formun dışında da durabilir (kayıt düzenleyicisinin baş satırı): HTML'in `form` özelliğiyle bağlanır,
 * JavaScript'siz de çalışır. Böyle bir düğme formun işleminin sürdüğünü `useFormStatus`'tan öğrenemez (o yalnız formun
 * içini görür); `id`'si olan form bu yüzden durumunu bir kayıtta duyurur (`useSubmitting`).
 *
 * Görünüş arayüz takımındandır (../../editor/shell/ui.tsx): ileti `Notice`, girdi gri dolgulu kutu, düğme `pfs-btn`.
 */
import { createContext, useActionState, useContext, useEffect, useId, useRef, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "../../editor/icons";
import { Notice, Spinner, cx } from "../../editor/shell/ui";
import { IDLE, type FormState } from "../lib/state";
import "../styles/fields.css";

type Action = (state: FormState, form: FormData) => Promise<FormState>;

const Answer = createContext<FormState>(IDLE);

/** İçinde bulunulan formun son gönderiminin yanıtı */
export const useFormAnswer = (): FormState => useContext(Answer);

/* ─── İşlemi süren formlar ─── */

const busyForms = new Set<string>();
const listeners = new Set<() => void>();

const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

const markBusy = (id: string, busy: boolean): void => {
    if (busyForms.has(id) === busy) return;
    if (busy) busyForms.add(id);
    else busyForms.delete(id);
    listeners.forEach((listener) => listener());
};

/**
 * Düğmenin bağlı olduğu formun işlemi sürüyor mu: içinde durduğu form ya da `form` özelliğiyle adını verdiği form
 * (o formun `id`'si olmalıdır).
 */
export const useSubmitting = (form?: string): boolean => {
    const { pending } = useFormStatus();
    const outside = useSyncExternalStore(
        subscribe,
        () => (form ? busyForms.has(form) : false),
        () => false
    );
    return pending || outside;
};

export function ActionForm({ action, children, ...rest }: { action: Action; children: ReactNode } & Omit<ComponentProps<"form">, "action">) {
    const [state, submit, pending] = useActionState(action, IDLE);
    const form = useRef<HTMLFormElement>(null);
    const message = useRef<HTMLDivElement>(null);
    const id = rest.id;

    // Formun dışındaki gönder düğmeleri işlemin sürdüğünü buradan okur
    useEffect(() => {
        if (!id) return;
        markBusy(id, pending);
        return () => markBusy(id, false);
    }, [id, pending]);

    // Bir alanı adlandıran yanıttan sonra klavye o alana gider (odak onu görünür kılar). Alanı olmayan yanıtın iletisi
    // formun başındadır: kişi aşağıdaysa ileti görünür alana gelir. İletinin kendisini rolü okutur
    useEffect(() => {
        if (!state.error && !state.notice) return;
        const invalid = state.error ? form.current?.querySelector<HTMLElement>('[aria-invalid="true"]') : null;
        if (invalid) invalid.focus();
        else message.current?.scrollIntoView({ block: "nearest" });
    }, [state]);

    return (
        <form ref={form} action={submit} {...rest}>
            <Answer value={state}>
                {state.error || state.notice ? (
                    <div ref={message} className="pfc-form-msg">
                        {state.error ? (
                            <Notice kind="error">
                                {state.fieldLabel ? `${state.fieldLabel}: ` : null}
                                {state.error}
                            </Notice>
                        ) : (
                            <Notice kind="ok">{state.notice}</Notice>
                        )}
                    </div>
                ) : null}
                {children}
            </Answer>
        </form>
    );
}

export interface ButtonLook {
    /** Takımın düğme türü (`Button`'daki adlar); `className` verilirse o geçerlidir */
    variant?: "dark" | "light" | "outline" | "ghost" | "danger";
    /** Büyük harfli küçük işlem düğmesi ("KAYDET"); verilmezse açık */
    upper?: boolean;
    size?: "sm" | "md" | "lg";
    /** `danger` ile kırmızı dolgu */
    solid?: boolean;
}

/** Takımın düğme sınıfları: ../../editor/shell/ui.tsx `Button` aynı adları kurar */
export const buttonClass = ({ variant = "dark", upper = true, size = "md", solid }: ButtonLook): string =>
    cx("pfs-btn", `pfs-btn-${variant}`, size !== "md" && `pfs-btn-${size}`, upper && "pfs-btn-upper", solid && "pfs-btn-solid");

/** Düğmenin yazısı ve meşgulken ortasındaki dönen halka: takım meşgul düğmenin yazısını gizler, genişlik değişmez */
export function ButtonFace({ busy, children }: { busy: boolean; children: ReactNode }) {
    return (
        <>
            <span className="pfs-btn-text">{children}</span>
            {busy ? (
                <span className="pfs-btn-spin">
                    <Spinner size={16} />
                </span>
            ) : null}
        </>
    );
}

/**
 * Formun işlemi sürerken meşgul görünen gönder düğmesi. `name` ve `value` işleme hangi düğme olduğunu söyler. Formun
 * dışındaysa `form` ile formun `id`'sini verin. Görünüş takımın siyah, büyük harfli düğmesidir; `variant`, `upper`,
 * `size`, `solid` onu değiştirir, `className` ise yerine geçer.
 */
export function SubmitButton({ children, className, variant, upper, size, solid, ...rest }: ButtonLook & ComponentProps<"button">) {
    const pending = useSubmitting(rest.form);
    return (
        <button type="submit" className={className ?? buttonClass({ variant, upper, size, solid })} disabled={pending} aria-busy={pending || undefined} {...rest}>
            <ButtonFace busy={pending}>{children}</ButtonFace>
        </button>
    );
}

/**
 * Panelin sabit formları (giriş, davet, hesap, ayarlar) için etiketli girdi; kayıt formundaki alanlarla aynı görünür.
 * Hatadan sonra yazılanı gösterir; parola girdisi hiç göstermez, çünkü işlemler parolayı geri göndermez.
 */
export function Input({ label, name, hint, defaultValue = "", className, ...rest }: { label: string; name: string; hint?: string } & Omit<ComponentProps<"input">, "name">) {
    const answer = useFormAnswer();
    const hintId = useId();
    const invalid = answer.field === name;
    return (
        <label className="pfc-field">
            <span className="pfc-label">{label}</span>
            <span className={cx("pfs-field", "pfs-field-sm", invalid && "is-invalid", rest.disabled && "is-disabled", rest.readOnly && "is-readonly")}>
                <input
                    name={name}
                    defaultValue={answer.values?.[name] ?? defaultValue}
                    aria-invalid={invalid || undefined}
                    aria-describedby={hint ? hintId : undefined}
                    {...rest}
                    className={cx("pfs-input", className)}
                />
            </span>
            {hint ? (
                <span className="pfc-help" id={hintId}>
                    {hint}
                </span>
            ) : null}
        </label>
    );
}

/**
 * Aynı formlar için seçim kutusu; `label` verilirse etiketli ve boydan boya bir alandır, verilmezse tek başına durur
 * (ona `aria-label` verin). Gösterilecek değer değişince `key` yeni bir kutu kurar: React bir select'in varsayılanını
 * taşımaz ve her formu işleminden sonra sıfırlar.
 */
export function Select({ label, name, defaultValue = "", children, className, ...rest }: { label?: string; name: string; defaultValue?: string } & Omit<ComponentProps<"select">, "name" | "defaultValue">) {
    const answer = useFormAnswer();
    const value = answer.values?.[name] ?? defaultValue;
    const select = (
        <span className={cx("pfs-select-wrap", label && "is-block")}>
            <select key={value} name={name} defaultValue={value} aria-invalid={answer.field === name || undefined} {...rest} className={cx("pfs-select", className)}>
                {children}
            </select>
            <Icon name="chevronDown" size={14} />
        </span>
    );
    if (!label) return select;
    return (
        <label className="pfc-field">
            <span className="pfc-label">{label}</span>
            {select}
        </label>
    );
}
