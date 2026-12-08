/* What a form's Server Action answers with. components/admin/ActionForm.tsx shows it. */

export interface FormState {
    /** Shown above the form, and at `field` when it names one */
    error?: string;
    /** The form field the error is about */
    field?: string;
    /** That field's name for people, for forms long enough that the message needs to say which one */
    fieldLabel?: string;
    /** A success message */
    notice?: string;
    /** What the person typed, so the form can show it again after an error. Never a password or a token */
    values?: Record<string, string>;
}

export const IDLE: FormState = {};
