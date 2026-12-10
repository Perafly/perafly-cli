/*
 * Panelin ana sayfasındaki "Başlarken" listeleri.
 *
 * Her madde sitenin gerçek durumundan hesaplanır: menü kaydedilmiş mi, sayfaların açıklaması tam mı, koleksiyonda kayıt
 * var mı. Kişinin bir sayfayı ziyaret etmesi maddeyi tamamlamaz; yapılan iş tamamlar. Maddeler her sitede aynı
 * kurallarla çıkar: koleksiyonlarla ilgili olanlar sitenin şemasını izler. Rolün yapamadığı iş listelenmez: yapılamayan
 * bir madde hiç tamamlanamazdı.
 *
 * Bu dosyada React, Next.js ve Perafly istemcisi yoktur: `npm test` burada koşar. Girdiyi sunucu toplar
 * (../panel/lib/home.ts).
 */

export interface ChecklistItem {
  /** Grubun içinde benzersiz */
  id: string;
  label: string;
  /** Maddenin altındaki küçük satır: neyin eksik olduğu ("7 sayfadan 3'ünün açıklaması yok") */
  hint?: string;
  done: boolean;
  /** İşin yapıldığı ekran */
  href: string;
}

export interface ChecklistGroup {
  id: string;
  label: string;
  items: ChecklistItem[];
}

export interface ChecklistInput {
  /** Sayfa düzenleyicisi açık ve bu rol sayfaları görüyor; değilse `null`: "Sitenizi kurun" grubu çıkmaz */
  site: {
    /** Düzenleyiciyle kaydedilmiş sayfa sayısı (yerleşik sayfanın kaydı dahil) */
    saved: number;
    /** Kaydedilip yayınlanmamış sayfa sayısı (taslak ya da yayınlanmamış değişiklik) */
    unpublished: number;
    /** Menü, üst bilgi ve site stilleri bir kez olsun kaydedilmiş mi */
    nav: boolean;
    header: boolean;
    theme: boolean;
    /** Arama motorlarına açık sayfalar ve başlığı ile açıklaması dolu olanlar (../core/seo.ts `SeoReport.metadata`) */
    described: { done: number; total: number };
    /**
     * Rolün yapabildikleri: `settings` site ayarlarını kaydetmek (menü, üst bilgi ve stiller oradadır), `edit` sayfaları
     * kaydetmek, `publish` yayınlamak
     */
    can: { settings: boolean; edit: boolean; publish: boolean };
  } | null;
  /** Rolün kayıt ekleyebildiği liste koleksiyonları (gelen kutuları hariç) */
  collections: readonly { label: string; href: string; records: number }[];
  /** Ayarlar'daki tekil koleksiyonlar: kaydı bir kez olsun yazılmış mı */
  settings: readonly { label: string; href: string; saved: boolean }[];
  /** Oturumdaki kullanıcının adı yazılı mı */
  named: boolean;
  /** Kullanıcıları yöneten rolde sitenin kullanıcı sayısı; yönetmeyen rolde `null` */
  users: number | null;
}

/** Maddelerin gittiği ekranlar: panelin kendi adresleri */
const HREF = {
  header: "/admin/pages/edit?path=%2F&panel=header",
  styles: "/admin/pages/edit?path=%2F&panel=styles",
  pages: "/admin/pages",
  seo: "/admin/seo",
  account: "/admin/settings/account",
  users: "/admin/settings/users",
} as const;

export const checklist = (input: ChecklistInput): ChecklistGroup[] => {
  const groups: ChecklistGroup[] = [];
  const { site } = input;
  if (site) {
    const missing = site.described.total - site.described.done;
    const items: ChecklistItem[] = [];
    if (site.can.settings) {
      items.push(
        { id: "header", label: "Üst bilgiyi ve logoyu kişiselleştirin", done: site.header, href: HREF.header },
        { id: "styles", label: "Marka stilinizi belirleyin", done: site.theme, href: HREF.styles },
        { id: "nav", label: "Menüyü düzenleyin", done: site.nav, href: HREF.pages },
      );
    }
    if (site.can.edit) {
      items.push(
        { id: "content", label: "Sayfaların içeriğini düzenleyin", done: site.saved > 0, href: HREF.pages },
        {
          id: "seo",
          label: "Arama görünümünü tamamlayın",
          done: missing === 0,
          href: HREF.seo,
          ...(missing > 0 ? { hint: `${site.described.total} sayfadan ${missing} tanesinin başlığı ya da açıklaması eksik` } : {}),
        },
      );
    }
    if (site.can.publish) {
      items.push({
        id: "publish",
        label: "Değişiklikleri yayınlayın",
        done: site.saved > 0 && site.unpublished === 0,
        href: HREF.pages,
        ...(site.unpublished > 0 ? { hint: `${site.unpublished} sayfa yayınlanmayı bekliyor` } : {}),
      });
    }
    if (items.length) groups.push({ id: "site", label: "Sitenizi kurun", items });
  }
  const content: ChecklistItem[] = [
    ...input.settings.map((entry) => ({ id: `single:${entry.href}`, label: `${entry.label}: bilgileri doldurun`, done: entry.saved, href: entry.href })),
    ...input.collections.map((entry) => ({ id: `list:${entry.href}`, label: `${entry.label}: ilk kaydı ekleyin`, done: entry.records > 0, href: entry.href })),
  ];
  if (content.length) groups.push({ id: "content", label: "İçeriğinizi ekleyin", items: content });
  groups.push({
    id: "team",
    label: "Ekibinizi kurun",
    items: [
      { id: "name", label: "Hesabınıza adınızı ekleyin", done: input.named, href: HREF.account },
      ...(input.users === null ? [] : [{ id: "invite", label: "Bir ekip arkadaşınızı davet edin", done: input.users > 1, href: HREF.users }]),
    ],
  });
  return groups;
};

/** Grubun ilerlemesi: "2 / 5" */
export const progress = (group: Pick<ChecklistGroup, "items">): { done: number; total: number } => ({
  done: group.items.filter((item) => item.done).length,
  total: group.items.length,
});
