/** Bölümün adres çubuğundaki `#parça` adı: yalnız harf, rakam ve tire. Boş ya da geçersiz ad `undefined` (öznitelik basılmaz) */
export const anchorId = (value: string): string | undefined =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "") || undefined;
