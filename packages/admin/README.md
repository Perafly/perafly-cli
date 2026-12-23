# @perafly/admin

Perafly ile yayınlanan bir Next.js sitesinin kendi `/admin`'i: içerik paneli ve sayfa düzenleyicisi. Düzenleyici
sürükle bırak çalışan, bölüm ve ögelerden oluşan bir sayfa kurucusudur. Site sahibi sayfa ekler, hazır bölüm koyar,
bölümün içindeki başlığa, metne ya da düğmeye tıklayıp onu ayrı bir öge olarak biçimlendirir, taşır ve siler.
Kaydettiği sayfa Perafly'ın `pages` koleksiyonunda durur, yayınladığında sitede görünür.

Paket isteğe bağlıdır. Site onu kullanmasa da çalışır: `SITE_BUILDER=off` ile düzenleyici kapanır, site kendi
koddaki sayfalarını çizer.

## İçindekiler

| Belge | Ne anlatır |
| --- | --- |
| [docs/install.md](docs/install.md) | Kurulum: paket, `init`, Next.js eklentisi, bağdaştırıcılar, denetim, yükseltme |
| [docs/architecture.md](docs/architecture.md) | Mimari: kararlar, katmanlar, bilgi mimarisi, sitenin tarifi (`NAV`, `VIEWS`), yol haritası |
| [docs/site-guide.md](docs/site-guide.md) | Bir siteyi düzenleyiciye göre kodlamak: adım adım, kurallar, denetim listesi |
| [docs/blocks.md](docs/blocks.md) | Blok yazmak: alanlar, yuvalar, eski biçimden geçiş (`upgrade`), çizim kuralları, öge seçenekleri |
| [docs/adapters.md](docs/adapters.md) | Sitenin pakete verdiği sekiz `@site/*` modülü ve derleme anındaki sözleşme denetimi |
| [docs/design-flows.md](docs/design-flows.md) | Site sahibinin düzenleyicideki akışları: sayfa, bölüm, öge, stil, alt bilgi, kayıt ve yayın |
| [docs/reference.md](docs/reference.md) | Başvuru panelin incelemesi: yapı, kalıplar, ölçüler |
| [docs/store.md](docs/store.md) | Mağaza: kurulum, panelin mağaza ekranları, izinler, rotalar, yükseltme ve sitenin tarafı |

## Kavramlar

- **Belge** (`PageDoc`): bir sayfanın içeriği. Kökte **bölümler** durur; bölümün **yuvalarında** (`slots`)
  **ögeler** (Başlık, Metin, Düğme, Görsel…) durur. Her blok `{ id, type, props, slots? }`'tır.
- **Blok türü** (`BlockDef`): bir bölümün ya da ögenin tanımı: alanları, yuvaları, varsayılanları ve React bileşeni.
  Türler sitededir (`@site/blocks`); paket yalnız ortak ögeleri bilmez, siteden alır.
- **Bölümün iskeleti ve ögeleri**: bir bölümde site verisi ya da yapı olan şeyler (görsel, kart listesi, yerleşim,
  hizalama, zemin) bölümün ayarıdır; kişinin yazdığı başlık, metin ve düğme yuvadaki ayrı ögedir. Böylece bölümün
  içindeki her metin tuvalde ayrı seçilir.
- **Koddaki sayfa** (`BUILTIN`): sitenin kodunda bir belgeyle tanımlı sayfa. Hiç kaydedilmemişse site onu çizer;
  düzenleyicide açılıp kaydedilince kaydı geçerli olur.
- **Alt bilgi ve üst bilgi**: sitenin ortak parçaları. Alt bilgi de bir belgedir ("Alt bilgiyi düzenle"); üst bilgi
  ayarlarla düzenlenir.

## Klasörler

| Klasör | İçerik | Nerede çalışır |
| --- | --- | --- |
| `core/` | Veri modeli, doğrulama (`normalize.ts`), geçiş yardımcıları (`upgrade.ts`), biçimli metin (`markup.ts`, `paras.ts`), menü, tema | Her yerde; React ve Next.js yok, `npm test` buradadır |
| `react/` | Blok sözleşmesi (`types.ts`), çizici (`render.tsx`), boş blok, yerinde yazma işaretleri | Sunucu ve tarayıcı |
| `editor/` | Düzenleyicinin arayüzü: tuval, paneller, katmanlar, site stilleri | Tarayıcı |
| `pages/` | Sayfaların okunması, alt bilgi belgesi, koddaki sayfalar, adres kuralları | Sunucu |
| `actions/` | Server Action'lar: panelin (`actions.ts`: oturum, kayıtlar) ve düzenleyicinin (`pageActions.ts`, `siteActions.ts`: kaydet, yayınla, sayfa ekle) | Sunucu |
| `panel/` | Panel: çerçeve, ana sayfa, bölümler, liste, kayıt düzenleyicisi, dosyalar, SEO, ayarlar, oturum | Sunucu ve tarayıcı |
| `next/` | Sitenin rotalarının yeniden dışa aktardığı sayfalar (`/admin/...`, sayfaların kendisi) | Next.js |
| `starter/` | Başlangıç bağdaştırıcıları: `init`'in boş siteye yazdığı, yalnız panel olan sekiz `@site/*` modülü ve sözleşme denetimi | Sitede (kopyalanınca) |
| `contract.ts` | `@site/*` modüllerinin sözleşmesi | Derleme anı |
| `plugin.js` | Next.js eklentisi: `withPeraflyAdmin` | `next.config` |
| `bin/cli.mjs`, `routes.json` | Kurulum komutu (`init`, `routes`, `doctor`) ve rota haritası | Komut satırı |

## Siteye kurulum

```bash
npm install @perafly/admin @perafly/site
npx @perafly/admin init      # rota dosyaları, başlangıç bağdaştırıcıları (site/), tsconfig yolu
npx @perafly/admin doctor    # eksikleri söyler
```

```ts
// next.config.ts
import { withPeraflyAdmin } from "@perafly/admin/plugin.js";
export default withPeraflyAdmin(nextConfig);
```

Paket TypeScript kaynağı olarak dağıtılır: sitenin modüllerini (`@site/*`) içe aktardığı için önceden derlenemez; onu
sitenin derleyicisi derler (`transpilePackages`, eklenti ekler). Rotalar tek satırlık yeniden dışa aktarımlardır:

```ts
// app/admin/(panel)/page.tsx
export { default, metadata } from "@perafly/admin/next/panel/home";
```

Panelin dili Türkçedir; `@site/config`'teki `ADMIN.lang: "en"` İngilizce yapar.

Adım adım kurulum, bağdaştırıcılar ve yükseltme: [docs/install.md](docs/install.md).

Paketin kodu sitenin dosyalarını (`@/…`) hiç içe aktarmaz; yalnız göreli yolları, `@site/*`, `@perafly/site`, `next`
ve `react`'i kullanır. Bu kural paketi her sitede aynı tutar.

## Açma ve kapama

| Değişken | Etkisi |
| --- | --- |
| `SITE_BUILDER=off` | Paneldeki "Sayfalar" ekranı, düzenleyici ve tuval bulunamaz olur (404), sayfa eylemleri reddeder. Site aynı çalışır: sayfalar koddaki hâlleriyle, daha önce kaydedilmiş kayıtları varsa onlarla çizilir |
| Perafly projesi yok (`isConfigured()` yanlış) | Panel ve düzenleyici kapalıdır |

## Denetim

Sitede, her değişiklikten sonra:

```bash
npx tsc --noEmit -p .   # sözleşme ve tipler
npx eslint .
npm test                # core/ testleri (MongoDB ve tarayıcı gerekmez)
npx next build
```
