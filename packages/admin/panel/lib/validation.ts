/*
 * API'nin bir alanı reddederken verdiği açıklama (`detail`) birkaç kalıptan biridir ve İngilizcedir. Panel kendi
 * cümlelerini arayüzün dilinde yazar: bilinen kalıplar burada çevrilir, bilinmeyen için genel bir cümle döner.
 */
import { texts } from "../../i18n";

const T = texts({
    tr: {
        required: "Bu alan zorunlu.",
        maxLength: (count: string) => `En çok ${count} karakter olabilir.`,
        richTooLong: "Metin çok uzun.",
        maxItems: (count: string) => `En çok ${count} öge olabilir.`,
        max: (limit: string) => `En çok ${limit} olabilir.`,
        min: (limit: string) => `En az ${limit} olmalı.`,
        integer: "Tam sayı girin.",
        unknown: "Bu alan koleksiyonda yok. Sayfayı yenileyip yeniden deneyin.",
        invalid: "Bu değer kabul edilmedi.",
    },
    en: {
        required: "This field is required.",
        maxLength: (count: string) => `Can be at most ${count} characters.`,
        richTooLong: "The text is too long.",
        maxItems: (count: string) => `Can have at most ${count} items.`,
        max: (limit: string) => `Can be at most ${limit}.`,
        min: (limit: string) => `Must be at least ${limit}.`,
        integer: "Enter a whole number.",
        unknown: "This field isn't in the collection. Reload the page and try again.",
        invalid: "This value wasn't accepted.",
    },
});

const PATTERNS: [RegExp, (match: RegExpMatchArray) => string][] = [
    [/^Required field$/, () => T.required],
    [/^At most (\d+) characters$/, (match) => T.maxLength(match[1])],
    [/^Rich text is too long$/, () => T.richTooLong],
    [/^At most (\d+) items$/, (match) => T.maxItems(match[1])],
    [/^At most (-?\d+(?:\.\d+)?)$/, (match) => T.max(match[1])],
    [/^At least (-?\d+(?:\.\d+)?)$/, (match) => T.min(match[1])],
    [/^Must be an integer$/, () => T.integer],
    [/^Unknown field$/, () => T.unknown]
];

export const validationMessage = (detail: string | undefined): string => {
    for (const [pattern, message] of PATTERNS) {
        const match = detail?.match(pattern);
        if (match) return message(match);
    }
    return T.invalid;
};
