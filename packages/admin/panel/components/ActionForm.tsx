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
 * Değişiklik izleme (`track`): form yüklendiği hâlden farkını izler (./changes.ts). Fark yokken "Kaydet"
 * (`whenChanged` düğmeler) kapalıdır, fark varken sayfadan çıkmak önce sorulur (./LeaveGuard.tsx). İzleme sayfa
 * tarayıcıda canlandıktan sonra başlar: JavaScript'siz ve canlanmadan önce gönderilen form olduğu gibi çalışır.
 *
 * Görünüş arayüz takımındandır (../../editor/shell/ui.tsx): ileti `Notice`, girdi gri dolgulu kutu, düğme `pfs-btn`.
 */
import { createContext, useActionState, useContext, useEffect, useId, useRef, useSyncExternalStore, type ComponentProps, type ReactNode, type RefObject } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "../../editor/icons";
import { Notice, Spinner, cx } from "../../editor/shell/ui";
import { IDLE, type FormState } from "../lib/state";
import { CHANGE_EVENT, formSnapshot } from "./changes";
import { LeaveGuard } from "./LeaveGuard";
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

/* ─── Değişiklik izleyen formlar ─── */

const trackedForms = new Set<string>();
const changedForms = new Set<string>();

const notify = (): void => listeners.forEach((listener) => listener());

const markTracked = (id: string, tracked: boolean): void => {
    if (tracked) trackedForms.add(id);
    else {
        trackedForms.delete(id);
        changedForms.delete(id);
    }
    notify();
};

const markChanged = (id: string, changed: boolean): void => {
    if (changedForms.has(id) === changed) return;
    if (changed) changedForms.add(id);
    else changedForms.delete(id);
    notify();
};

/** `off`: form değişiklik izlemiyor (ya da sayfa henüz canlanmadı); `clean`: yüklendiği hâlde; `changed`: farklı */
export type FormChanges = "off" | "clean" | "changed";

/** Değişiklik izleyen formun içinde, adı: içindeki düğmeler `form` özelliği olmadan da formu bilir */
const TrackedForm = createContext<string | undefined>(undefined);

/** Formun yüklendiği hâlden farkı; `form` verilmezse içinde durulan değişiklik izleyen form */
export const useFormChanges = (form?: string): FormChanges => {
    const inside = useContext(TrackedForm);
    const name = form ?? inside;
    return useSyncExternalStore(
        subscribe,
        () => (name && trackedForms.has(name) ? (changedForms.has(name) ? "changed" : "clean") : "off"),
        () => "off"
    );
};

/**
 * Formun değişiklik izlemesi. Başlangıç girdilerin varsayılanlarıdır (sunucunun çizdiği değerler); `version`
 * değişince (kayıt kaydedildi, sayfa yeni değerlerle çizildi) yeni varsayılanlar başlangıç olur. Şimdiki hâl yazdıkça,
 * düzenleyicilerin `CHANGE_EVENT`'inde ve formun her yanıtından sonra yeniden karşılaştırılır (React formu yanıttan
 * sonra sıfırlar). `input` ve `change`'ten sonra bir kez daha bakılır: React girdinin değişikliğini hemen ardından
 * uygular.
 */
const useTracking = (form: RefObject<HTMLFormElement | null>, id: string | undefined, version: string | undefined, answer: FormState): boolean => {
    const on = Boolean(id) && version !== undefined;
    const changed = useFormChanges(on ? id : undefined) === "changed";
    const baseline = useRef<string | null>(null);
    const seen = useRef(version);

    useEffect(() => {
        const node = form.current;
        if (!on || !id || !node) return;
        baseline.current = formSnapshot(node, true);
        let timer: number | undefined;
        const check = () => markChanged(id, formSnapshot(node, false) !== baseline.current);
        const soon = () => {
            check();
            window.clearTimeout(timer);
            timer = window.setTimeout(check, 0);
        };
        node.addEventListener("input", soon);
        node.addEventListener("change", soon);
        node.addEventListener("reset", soon);
        node.addEventListener(CHANGE_EVENT, check);
        markTracked(id, true);
        check();
        return () => {
            window.clearTimeout(timer);
            node.removeEventListener("input", soon);
            node.removeEventListener("change", soon);
            node.removeEventListener("reset", soon);
            node.removeEventListener(CHANGE_EVENT, check);
            markTracked(id, false);
        };
    }, [on, id, form]);

    // `version` yalnız burada izlenir: değişince dinleyiciler yeniden kurulmaz, yalnız başlangıç yenilenir
    useEffect(() => {
        const node = form.current;
        if (!on || !id || !node) return;
        if (seen.current !== version) {
            seen.current = version;
            baseline.current = formSnapshot(node, true);
        }
        markChanged(id, formSnapshot(node, false) !== baseline.current);
    }, [on, id, form, version, answer]);

    return changed;
};

interface ActionFormProps {
    action: Action;
    children: ReactNode;
    /**
     * Değişiklik izleme (form `id` taşımalıdır): yüklenen değerlerin imzası. Verilince "Kaydet" yalnız fark varken
     * açıktır ve fark varken sayfadan çıkmak sorulur; imza değişince (kayıt kaydedildi) formun yeni hâli başlangıçtır.
     * Formu salt okuyan rolde verilmez.
     */
    track?: string;
}

export function ActionForm({ action, children, track, ...rest }: ActionFormProps & Omit<ComponentProps<"form">, "action">) {
    const [state, submit, pending] = useActionState(action, IDLE);
    const form = useRef<HTMLFormElement>(null);
    const message = useRef<HTMLDivElement>(null);
    const id = rest.id;
    const changed = useTracking(form, id, track, state);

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

    const tracking = track !== undefined && id !== undefined;
    return (
        <form ref={form} action={submit} {...rest}>
            <Answer value={state}>
                <TrackedForm value={tracking ? id : undefined}>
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
                </TrackedForm>
            </Answer>
            {tracking ? <LeaveGuard changed={changed} /> : null}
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
 * `size`, `solid` onu değiştirir, `className` ise yerine geçer. `whenChanged`: değişiklik izleyen formda yalnız form
 * yüklendiği hâlden farklıyken açıktır ("Kaydet"); sunucuda ve sayfa canlanana dek açık çizilir.
 */
export function SubmitButton({ children, className, variant, upper, size, solid, whenChanged, ...rest }: ButtonLook & { whenChanged?: boolean } & ComponentProps<"button">) {
    const pending = useSubmitting(rest.form);
    const changes = useFormChanges(rest.form);
    const unchanged = whenChanged === true && changes === "clean";
    return (
        <button type="submit" className={className ?? buttonClass({ variant, upper, size, solid })} disabled={pending || unchanged} aria-busy={pending || undefined} {...rest}>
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
 * Aynı formlar için seçim kutusu; `label` verilirse etiketli ve boydan boya bir alandır (`hint` altında açıklama),
 * verilmezse tek başına durur (ona `aria-label` verin). Gösterilecek değer değişince `key` yeni bir kutu kurar: React bir
 * select'in varsayılanını taşımaz ve her formu işleminden sonra sıfırlar.
 */
export function Select({
    label,
    name,
    hint,
    defaultValue = "",
    children,
    className,
    ...rest
}: { label?: string; name: string; hint?: string; defaultValue?: string } & Omit<ComponentProps<"select">, "name" | "defaultValue">) {
    const answer = useFormAnswer();
    const hintId = useId();
    const value = answer.values?.[name] ?? defaultValue;
    const described = label && hint ? hintId : undefined;
    const select = (
        <span className={cx("pfs-select-wrap", label && "is-block")}>
            <select key={value} name={name} defaultValue={value} aria-invalid={answer.field === name || undefined} aria-describedby={described} {...rest} className={cx("pfs-select", className)}>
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
            {described ? (
                <span className="pfc-help" id={hintId}>
                    {hint}
                </span>
            ) : null}
        </label>
    );
}
