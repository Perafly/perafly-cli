/*
 * API'nin bir alanı reddederken verdiği açıklama (`detail`) birkaç kalıptan biridir ve İngilizcedir. Panel Türkçedir:
 * bilinen kalıplar burada çevrilir, bilinmeyen için genel bir cümle döner.
 */

const PATTERNS: [RegExp, (match: RegExpMatchArray) => string][] = [
    [/^Required field$/, () => "Bu alan zorunlu."],
    [/^At most (\d+) characters$/, (match) => `En çok ${match[1]} karakter olabilir.`],
    [/^Rich text is too long$/, () => "Metin çok uzun."],
    [/^At most (\d+) items$/, (match) => `En çok ${match[1]} öge olabilir.`],
    [/^At most (-?\d+(?:\.\d+)?)$/, (match) => `En çok ${match[1]} olabilir.`],
    [/^At least (-?\d+(?:\.\d+)?)$/, (match) => `En az ${match[1]} olmalı.`],
    [/^Must be an integer$/, () => "Tam sayı girin."],
    [/^Unknown field$/, () => "Bu alan koleksiyonda yok. Sayfayı yenileyip yeniden deneyin."]
];

export const validationMessage = (detail: string | undefined): string => {
    for (const [pattern, message] of PATTERNS) {
        const match = detail?.match(pattern);
        if (match) return message(match);
    }
    return "Bu değer kabul edilmedi.";
};
