/*
 * Bir sitede hangi adrese sayfa kurulabilir: kuralın siteden bağımsız yarısı.
 *
 * Adresin biçimini ./page.ts söyler (`normalizePath`); sitenin kodda duran rotalarını site söyler (`PathRules`,
 * `@site/config`). Kodda kendi rotası olan adres düzenleyiciyle kurulan sayfaya verilemez: Next.js koddaki rotayı öne
 * alır, sayfa hiç görünmezdi. Hem panel (yazarken uyarmak için) hem sunucu (kaydederken) aynı kuralı kullanır.
 */
import { pick, type UiLang } from "./lang";

const TEXT = {
  tr: {
    format: "Adres küçük harf, rakam ve tireden oluşur; Türkçe karakter ve boşluk içermez. Örnek: /kampanyalar",
    builtin: "Bu adres sitenin yerleşik bir sayfasına ait.",
    reserved: (first: string) => `"/${first}" ile başlayan adresler site tarafından kullanılıyor.`,
    template: (parent: string, owner: string) => `${parent} altındaki adresler ${owner} ayrılmıştır.`,
  },
  en: {
    format: "A URL uses only lowercase letters, digits and hyphens, with no accented letters or spaces. Example: /campaigns",
    builtin: "This URL belongs to one of the site's built-in pages.",
    reserved: (first: string) => `URLs starting with "/${first}" are used by the site.`,
    template: (parent: string, owner: string) => `URLs under ${parent} are reserved for ${owner}.`,
  },
};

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
 * nedenini (arayüzün dilinde), verilebiliyorsa `null` döner.
 */
export const pathProblemIn = (rules: PathRules, path: string | null, lang: UiLang = "tr"): string | null => {
  const T = pick(TEXT, lang);
  if (path === null) return T.format;
  if (isBuiltinIn(rules, path)) return T.builtin;
  const [first] = path.slice(1).split("/");
  if (rules.reserved.includes(first)) return T.reserved(first);
  for (const [parent, owner] of Object.entries(rules.templateParents)) {
    if (path.startsWith(`${parent}/`)) return T.template(parent, owner);
  }
  return null;
};
