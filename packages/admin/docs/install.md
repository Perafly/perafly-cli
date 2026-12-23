# Kurulum

Yönetim paketini bir Next.js (App Router) sitesine kurmak. Paket sitenin kendi `/admin`'ini getirir: içerik paneli ve
isteğe bağlı sayfa düzenleyicisi. Gereksinimler: Next.js 16 ya da üstü, React 19, TypeScript, sitenin bağlı olduğu bir
Perafly projesi.

## 1. Paketleri kurun

```bash
npm install @perafly/admin @perafly/site
```

İkisi de npm'dedir. `@perafly/site` sitenin Perafly'dan içerik okuduğu SDK'dır ve paketin eş bağımlılığıdır: site onu
zaten kullanıyorsa yalnız `@perafly/admin` kurulur. Paketin yayınlanmamış bir değişikliğini bir sitede denemek:
[architecture.md](architecture.md) §6.

## 2. Rotaları, bağdaştırıcıları ve yolu kurun

```bash
npx @perafly/admin init
```

Komut şunları yapar; var olan dosyanın üzerine yazmaz:

- `app/admin/**` altına rota dosyalarını yazar. Her biri tek satırdır ve paketteki gövdeyi yeniden dışa aktarır:
  `export { default, metadata } from "@perafly/admin/next/panel/home";`
- Bağdaştırıcı klasöründe sitenin modüllerinden hiçbiri yoksa başlangıç bağdaştırıcılarını yazar (4. adım).
- `tsconfig.json`'a `"@site/*": ["./site/*"]` yolunu ekler (sitenin pakete verdiği modüllerin klasörü; başka bir klasör
  için `--site-dir builder`). Dosyada yorum varsa dokunmaz, eklenecek satırı söyler.
- Kalan adımları listeler.

Sayfa düzenleyicisi isteğe bağlıdır. Boş bir sitede `init` yalnız paneli kurar (içerik, dosyalar, ayarlar,
kullanıcılar): başlangıç bağdaştırıcılarının bloğu yoktur. `--no-builder` aynı seçimi açıkça yapar, `--builder` rotaları
düzenleyiciyle birlikte kurar. Sonraki komutlar seçimi dosyalardan tanır ve korur: `routes` düzenleyicinin rotalarını
eklemez, `doctor` onları eksik saymaz. Kendi bağdaştırıcılarını yazmış bir site `config.ts`'te `BUILDER = false`
diyorsa ilk kurulumu da yalnız paneldir; rotalar kuruluyken o satır duruyorsa `doctor` bunu not eder (düzenleyici
açılmaz). Düzenleyiciyi sonradan eklemek: 4. adım.

| Seçenek | |
| --- | --- |
| `--app-dir <klasör>` | App Router klasörü (`app` ya da `src/app` kendiliğinden bulunur) |
| `--site-dir <klasör>` | `@site/*` modüllerinin klasörü (varsayılan: tsconfig'teki yol, yoksa `site`) |
| `--no-builder` | Sayfa düzenleyicisinin rotalarını yazmaz (yalnız panel); düzenleyici `config.ts`'teki `BUILDER = false` ya da ortamdaki `SITE_BUILDER=off` ile kapalı kalmalıdır |
| `--builder` | Düzenleyicinin rotalarını ekler: yalnız panel kurulmuş siteye ya da başlangıç bağdaştırıcılarıyla birlikte |
| `--no-starter` | `init` ile: bağdaştırıcı klasörü boşken başlangıç bağdaştırıcılarını yazmaz |
| `--force` | İçeriği farklı rota dosyasının üzerine yazar |
| `--prune` | `routes` ile: paketin artık taşımadığı rota dosyalarını siler |
| `--dry-run` | Ne değişeceğini gösterir, yazmaz |
| `--json` | Sonucu JSON olarak verir |

## 3. Next.js yapılandırmasını sarın

```ts
// next.config.ts
import type { NextConfig } from "next";
import { withPeraflyAdmin } from "@perafly/admin/plugin.js";

const nextConfig: NextConfig = {};

export default withPeraflyAdmin(nextConfig);
```

Eklenti dört şey ekler: paketin sitenin derleyicisiyle derlenmesi (`transpilePackages`), `/admin` için güvenlik
başlıkları (panel çerçeveye alınamaz, başvuran olarak yalnız sitenin kökünü gönderir, arama motorlarına kapalıdır;
düzenleyicinin tuvalini yalnız site kendisi çerçeveler), panelden görsel yüklemenin gövde sınırı (5 MB) ve geliştirme
göstergesinin yeri (sağ alt: sol alttaki hesap düğmesini kapatmasın). Sitenin kendi başlık kuralları korunur; gövde
sınırını ya da `devIndicators`'ı site kendisi yazdıysa o geçerlidir.

## 4. Bağdaştırıcılar

Paket siteyi sekiz modülden tanır (`site/` klasöründe): `config`, `data`, `server`, `client`, `chrome`, `text`,
`blocks`, `templates`. Her birinin ne dışa aktardığı [adapters.md](adapters.md)'dedir; sözleşme `contract.ts`'tir ve
derleme anında denetlenir. Çalışan, düzenleyicili bir örnek için europcarmanlift sitesinin `builder/` klasörüne bakın.

**`init` ne yazar.** Klasörde sekiz modülden hiçbiri yoksa `init` paketin başlangıç bağdaştırıcılarını (`starter/`)
oraya koyar: sekiz modül ve sözleşme denetimi (`contract.ts`). Dosyalar artık sitenindir ve değiştirilmeden derlenir;
`config.ts`'teki `ADMIN.name` sitenin `package.json`'ındaki addır. Modüllerden bazıları zaten varsa `init` hiçbirini
yazmaz, eksikleri söyler (başlangıç hâlleri `node_modules/@perafly/admin/starter/`'dadır). `--no-starter` bu adımı
atlar.

**Yalnız panel olan site.** Başlangıç bağdaştırıcıları paneli açar: içerik (koleksiyonlar şemadan çizilir: listeler
"İçerik"te, tekiller Ayarlar'da), dosyalar, ayarlar, kullanıcılar ve hesap. `config.ts` `BUILDER = false` yazar: sayfa
düzenleyicisinin rotaları kurulmaz, paneldeki "Web sitesi", "Sayfalar" ve "SEO" bulunamaz olur; ortam değişkeni
gerekmez (`SITE_BUILDER=off` aynı sonucu ortamdan verir). Geri kalan her şey boş döner: blok kataloğu ve şablonlar
boştur, kodda sayfa yoktur, üst ve alt bilgi çizilmez, Perafly'dan hiçbir şey okunmaz ve hiçbir anahtar istenmez. Logo
ve kare işaret verilmez: giriş ekranı sitenin adını, kenar çubuğu adın baş harfini gösterir; eklemek `config.ts`'teki
yorumdadır.

- Panelin dili Türkçedir; İngilizce için `config.ts`'teki `ADMIN`'e `lang: "en"` yazın (saat dilimi `timeZone`,
  varsayılan `Europe/Istanbul`). Sitenin kendi dili ayrıdır.
- Kenar çubuğuna bölüm eklemek ve koleksiyonların sunumunu belirlemek için `config.ts`'e `NAV` ve `VIEWS` yazın
  ([architecture.md](architecture.md) §4). Yazmazsanız panel koleksiyonları şemadan öğrendiği kadarıyla gösterir.
- Kaydın sitedeki sayfası ("Sitede gör"), kayıt sayfasının kısa yolları ve ana sayfada sayılan bekleyenler:
  `publicPath`, `quickLinks`, `pending`.

**Sayfa düzenleyicisini sonradan eklemek.**

1. Blok kataloğunu yazın: `blocks.ts` ([blocks.md](blocks.md)), hazır bölüm ve sayfalar için `templates.ts`; sitenin
   sayfalarını düzenleyiciye göre kodlayın ([site-guide.md](site-guide.md)).
2. `server.ts`'te `getPageRecords`, `getRawChrome` ve `getRawTheme` `pages` koleksiyonunu ve `settings` kaydını
   okusun; sitenin üst ve alt bilgisini `chrome.tsx`'e bağlayın.
3. `config.ts`'teki `BUILDER = false` satırını kaldırın.
4. `npx @perafly/admin routes --builder` düzenleyicinin rotalarını ekler. Şemayı 5. adıma göre hazırlayın.

`init --builder` başlangıç bağdaştırıcılarını düzenleyicinin rotalarıyla birlikte yazar: `config.ts` düzenleyiciyi
kapatmaz (`BUILDER = true`), katalog yine boştur ve yukarıdaki 1. ve 2. adımlar sitenindir.

## 5. Projenin şemasını ve ortamını hazırlayın

- Sayfa düzenleyicisi `pages` koleksiyonunu ve `settings` kaydında `nav`, `header`, `footer`, `theme`, `sections`
  alanlarını ister. Şemayı `content/schema.json`'da tutun ve uygulayın: `perafly data apply content/schema.json`.
- Ortam değişkenleri: `PERAFLY_PROJECT_ID` (zorunlu), `PERAFLY_API_URL` (isteğe bağlı), `SITE_BUILDER=off`
  (düzenleyiciyi kapatır). Panel projenin gizli anahtarını kullanmaz: herkes kendi site kullanıcısıyla girer.
- İlk yöneticiyi Perafly panelinden ya da CLI'dan davet edin; `/admin/login`'den girer.

## 6. Sayfaları sitede çizin (sayfa düzenleyicisi)

Düzenleyiciyle kurulan sayfaların sitedeki rotası ve stilleri sitenin kendi düzenine eklenir:

```tsx
// app/(site)/[...path]/page.tsx: düzenleyiciyle açılan sayfalar
export { default, generateMetadata, generateStaticParams } from "@perafly/admin/next/site/page";

// app/(site)/layout.tsx: kaydedilmiş site stilleri
import { ThemeStyle } from "@perafly/admin/react/ThemeStyle";
```

Koddaki sabit sayfalar `SitePageView` ile çizilir (`@perafly/admin/pages/route`): [site-guide.md](site-guide.md).

## 7. Denetleyin

```bash
npx @perafly/admin doctor    # eksik rota, yol, eklenti, bağdaştırıcı
npx tsc --noEmit             # sözleşme ve tipler
npx next build
```

## Yükseltme

```bash
npm install @perafly/admin@latest @perafly/site@latest
npx @perafly/admin routes --prune    # yeni rota dosyalarını ekler, paketin artık taşımadıklarını siler
npx @perafly/admin doctor
```

İki paket birlikte yükseltilir: `@perafly/site` panelin eş bağımlılığıdır ve yeni bir panel sürümü daha yeni bir SDK
isteyebilir (0.4.0, `@perafly/site` 0.3.0 ya da üstünü ister). Yalnız `@perafly/admin` yükseltilirse ve sitenin
`package.json`'ındaki `@perafly/site` aralığı yeni sürümü kapsamıyorsa npm kurulumu `ERESOLVE` ile reddeder. 0.3.0'dan
0.4.0'a geçişin adımları: [store.md](store.md) §5.

`routes` var olan dosyanın üzerine yazmaz ve `--prune` yalnız kendi yazdığı biçimdeki (tek satırlık yeniden dışa
aktarım) dosyaları siler: sitenin `app/admin` altına kendi eklediği sayfalara dokunmaz. Bir rota yeni sürümde başka bir
klasöre taşındıysa eskisi silinmelidir; aksi hâlde aynı adres iki kez tanımlanır ve derleme düşer (`doctor` bildirir).

Rota haritası (`routes.json`), sözleşme (`contract.ts`) ve tarif tipleri (`core/admin.ts`) paketin açık yüzüdür: bunları
bozan değişiklik ana sürümle gelir.
