"use client";

/*
 * A form that submits to a Server Action and shows its answer.
 *
 * `useActionState` runs the action and keeps what it answered: an error, a notice, and (after an error) what the
 * person typed. React resets a form's inputs when its action finishes, so the inputs take their defaults from that
 * answer: `useFormAnswer()` is how they read it. The form works before JavaScript loads, too.
 */
import { createContext, useActionState, useContext, useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { IDLE, type FormState } from "@/lib/admin/state";

type Action = (state: FormState, form: FormData) => Promise<FormState>;

const Answer = createContext<FormState>(IDLE);

/** The answer of the last submit of the form this component is in */
export const useFormAnswer = (): FormState => useContext(Answer);

export function ActionForm({ action, children, ...rest }: { action: Action; children: ReactNode } & Omit<ComponentProps<"form">, "action">) {
    const [state, submit] = useActionState(action, IDLE);
    const form = useRef<HTMLFormElement>(null);

    // After an answer that names a field, the keyboard goes to that field. The message itself is read out by its role
    useEffect(() => {
        if (state.error) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }, [state]);

    return (
        <form ref={form} action={submit} {...rest}>
            <Answer value={state}>
                {state.error ? (
                    <p role="alert" className="form-error">
                        {state.fieldLabel ? `${state.fieldLabel}: ` : null}
                        {state.error}
                    </p>
                ) : null}
                {state.notice ? (
                    <p role="status" className="form-notice">
                        {state.notice}
                    </p>
                ) : null}
                {children}
            </Answer>
        </form>
    );
}

/** A submit button that is busy while its form's action runs. `name` and `value` tell the action which button it was */
export function SubmitButton({ children, className = "button", ...rest }: ComponentProps<"button">) {
    const { pending } = useFormStatus();
    return (
        <button type="submit" className={className} disabled={pending} aria-busy={pending || undefined} {...rest}>
            {children}
        </button>
    );
}

/**
 * A labelled input for the panel's fixed forms (sign-in, invite, account). After an error it shows what was typed;
 * a password input never does, because actions do not send passwords back.
 */
export function Input({ label, name, hint, defaultValue = "", ...rest }: { label: string; name: string; hint?: string } & Omit<ComponentProps<"input">, "name">) {
    const answer = useFormAnswer();
    const invalid = answer.field === name;
    return (
        <label className="field">
            <span className="field-label">{label}</span>
            <input name={name} defaultValue={answer.values?.[name] ?? defaultValue} aria-invalid={invalid || undefined} {...rest} />
            {hint ? <span className="field-help">{hint}</span> : null}
        </label>
    );
}

/**
 * A select for the same forms; with `label` it is a labelled field, without one it stands alone (give it an
 * `aria-label`). The key makes a new select when the value to show changes: React does not move a select's default,
 * and it resets every form after its action.
 */
export function Select({ label, name, defaultValue = "", children, ...rest }: { label?: string; name: string; defaultValue?: string } & Omit<ComponentProps<"select">, "name" | "defaultValue">) {
    const answer = useFormAnswer();
    const value = answer.values?.[name] ?? defaultValue;
    const select = (
        <select key={value} name={name} defaultValue={value} aria-invalid={answer.field === name || undefined} {...rest}>
            {children}
        </select>
    );
    if (!label) return select;
    return (
        <label className="field">
            <span className="field-label">{label}</span>
            {select}
        </label>
    );
}
