/*
 * Bir sitede hangi adrese sayfa kurulabilir: kuralın siteden bağımsız yarısı.
 *
 * Adresin biçimini ./page.ts söyler (`normalizePath`); sitenin kodda duran rotalarını site söyler (`PathRules`,
 * `@site/config`). Kodda kendi rotası olan adres düzenleyiciyle kurulan sayfaya verilemez: Next.js koddaki rotayı öne
 * alır, sayfa hiç görünmezdi. Hem panel (yazarken uyarmak için) hem sunucu (kaydederken) aynı kuralı kullanır.
 */

/** Sitenin kodda duran rotaları */
export interface PathRules {
  /** Düzenleyicide açılan yerleşik sayfalar: adresleri kilitlidir, kayıtları silinince koddaki hâllerine dönerler */
  builtin: readonly string[];
  /** Kodda başka bir şeye ayrılmış ilk adres parçaları: panel, API, dosyalar, paylaşım görseli… */
  reserved: readonly string[];
  /** Altındaki adresler bir şablona ait olan sayfalar: adres → kime ayrıldığı ("hizmet sayfalarına") */
  templateParents: Readonly<Record<string, string>>;
}

export const isBuiltinIn = (rules: PathRules, path: string): boolean => rules.builtin.includes(path);

/**
 * `path` (`normalizePath`'ten geçmiş adres ya da geçemediyse `null`) yeni bir sayfaya verilebilir mi. Verilemiyorsa
 * nedenini, verilebiliyorsa `null` döner.
 */
export const pathProblemIn = (rules: PathRules, path: string | null): string | null => {
  if (path === null) return "Adres küçük harf, rakam ve tireden oluşur; Türkçe karakter ve boşluk içermez. Örnek: /kampanyalar";
  if (isBuiltinIn(rules, path)) return "Bu adres sitenin yerleşik bir sayfasına ait.";
  const [first] = path.slice(1).split("/");
  if (rules.reserved.includes(first)) return `"/${first}" ile başlayan adresler site tarafından kullanılıyor.`;
  for (const [parent, owner] of Object.entries(rules.templateParents)) {
    if (path.startsWith(`${parent}/`)) return `${parent} altındaki adresler ${owner} ayrılmıştır.`;
  }
  return null;
};
