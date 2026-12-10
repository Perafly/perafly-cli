/* Yönetim panelinin ve düzenleyicinin sayfalar hakkında paylaştığı türler. Sunucuda da tarayıcıda da kullanılır. */
import type { HeaderSettings } from "../core/header";
import type { SiteNav } from "../core/nav";
import type { SavedSection } from "../core/saved";
import type { PageSettings } from "../core/state";
import type { ImageValue } from "@perafly/site";
import type { PageDoc } from "../core/types";

/**
 * Sayfanın taslak ile yayın arasındaki yeri. `builtin`: kaydı yok, site koddaki hâlini çiziyor. Diğerleri kaydın
 * durumudur: `changed` yayında ama yayınlanmamış değişikliği var demektir.
 */
export type PageStatus = "builtin" | "draft" | "published" | "changed";

/** Oturumdaki kullanıcının rolünün sayfalarda yapabildikleri. Yalnız neyin gösterileceğine karar verir; API denetler */
export interface PageRights {
  create: boolean;
  update: boolean;
  delete: boolean;
  publish: boolean;
}

export interface AdminPage {
  path: string;
  /** Panelde görünen ad: yerleşik sayfanın adı ya da kaydın başlığı */
  name: string;
  /** Kodda yerleşik: adresi değişmez, kaydı silinince koddaki hâline döner */
  builtin: boolean;
  recordId: string | null;
  status: PageStatus;
  /** Kaydın son değiştiği an (ISO); kaydı olmayan sayfada `null` */
  updatedAt: string | null;
  settings: PageSettings;
  /** Belge, kataloğa göre temizlenmiş ve eksik ayarları varsayılanlarla doldurulmuş */
  doc: PageDoc;
  /** Kayıttaki belgeden atılan blok sayısı: türü kodda artık olmayanlar */
  dropped: number;
}

/** Sayfalar ekranındaki satır: sayfanın belgesi dışındaki her şeyi */
export type PageSummary = Omit<AdminPage, "doc">;

/** Sitede sayfası olmayan kayıt: adresi kurala uymuyor ya da başka bir kayıtla aynı. Panelde görünür ki silinebilsin */
export interface StrayRecord {
  id: string;
  title: string;
  path: string;
  reason: string;
}

export interface AdminPages {
  /** `pages` koleksiyonu projede açık ve rol okuyabiliyor. Değilse sayfalar kaydedilemez: düzenleyici deneme modundadır */
  available: boolean;
  /** Koleksiyonda taslak var: "Kaydet" taslağa yazar, "Yayınla" siteye çıkarır. Yoksa her kayıt hemen yayındadır */
  drafts: boolean;
  rights: PageRights;
  /** Rol site stillerini kaydedebiliyor (`settings` koleksiyonunu güncelleyebiliyor) */
  styles: boolean;
  pages: AdminPage[];
  strays: StrayRecord[];
  /** Sitenin menüsü; hiç kaydedilmediyse koddaki menü (`navFrom(NAV)`, blog açıksa sonunda "Blog" bağlantısı) */
  nav: SiteNav;
  /** Menü kaydedilmiş mi: değilse site koddaki menüyü çizer */
  navSaved: boolean;
  /** Üst bilginin ayarları; hiç kaydedilmediyse varsayılan */
  header: HeaderSettings;
  /** Üst bilgi ve site stilleri bir kez olsun kaydedilmiş mi (ana sayfadaki "Başlarken" listesi buna bakar) */
  headerSaved: boolean;
  themeSaved: boolean;
  /** Alt bilginin belgesi; hiç kaydedilmediyse `null` (koddaki alt bilgi: ./footer.ts `defaultFooter`) */
  footer: PageDoc | null;
  /** Kaydedilen bölümler, en yeni başta */
  library: SavedSection[];
}

/** Adres alanlarında önerilen site sayfası */
export interface PageLink {
  href: string;
  label: string;
}

/** Sayfa düzenleyicisiyle kurulan bir sayfanın kaydı (`pages` koleksiyonu). `doc` belgedir: ../core/types.ts `PageDoc` */
export interface PageRecord {
  title?: string;
  path?: string;
  description?: string;
  image?: ImageValue;
  noindex?: boolean;
  /** Sitenin üst bilgisi bu sayfada çizilmez */
  hideHeader?: boolean;
  /** Sitenin alt bilgisi bu sayfada çizilmez */
  hideFooter?: boolean;
  doc?: unknown;
}
