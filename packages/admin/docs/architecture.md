# Mimari: sitenin yönetim paketi

Perafly'da yayınlanan her sitenin yönetim paneli aynı pakettir: `@perafly/admin`. Site değişir (tasarımı, bölümleri,
veri modeli), panel değişmez. Bu belge paketin sınırlarını, sitenin ona ne verdiğini, nasıl dağıtıldığını ve
kurulduğunu, kurumsal site ile mağazanın aynı paneli nasıl kullandığını anlatır. Başvuru panelin incelemesi
[reference.md](reference.md)'dedir.

## 1. Kararlar

| # | Karar | Gerekçe |
| --- | --- | --- |
| K1 | Panel sitenin kendi `/admin`'inde çalışır; veri, oturum, medya ve yayın Perafly'dandır | Site sahibi tek adreste çalışır; panel sitenin gerçek bileşenlerini çizer |
| K2 | Panelin tasarımı sabittir: yapı, yerleşim ve davranış başvuru panelle birebir; ad, simge, metin ve kod bizim; arayüz Türkçe ve İngilizce (`ADMIN.lang`; varsayılan Türkçe) | Her sitede aynı deneyim; bir kez yazılır, her sitede kullanılır |
| K3 | Paket npm paketidir ve TypeScript kaynağı olarak dağıtılır; site onu `transpilePackages` ile derler | Paket sitenin modüllerini (`@site/*`) içe aktarır: önceden derlenemez. Next 16.3.1'de geliştirme ve üretim derlemesinde doğrulandı (panel, Server Action, düzenleyici) |
| K4 | Site ile paket arasındaki sınır sekiz `@site/*` modülü ve tek satırlık rota dosyalarıdır | Paket sitenin başka hiçbir dosyasını bilmez; sözleşme derleme anında denetlenir |
| K5 | Kenar çubuğu veridir: sabit bölümler pakettedir, aradakileri site tarif eder (`NAV`, `VIEWS`) | Kurumsal site de mağaza da aynı ekranları kullanır; fark şemada ve tarifte durur (0.4.0'da değişti: mağaza paketin yerleşik bölümüdür, tarifle değil rolün mağaza izniyle görünür; §7) |
| K6 | Menüde yalnız çalışan şey görünür | Analitik, finans, kampanya gibi platformda karşılığı olmayan bölüm çizilmez |
| K7 | Kurulum bir komuttur: `npx @perafly/admin init`; denetim `doctor`, sürüm yükseltince `routes` | Rotalar, bağdaştırıcı iskeleti ve yapılandırma elle yazılmaz |
| K8 | Paket npm'dedir (`@perafly/admin`) ve siteler oradan kurar; yayınlanmamış bir değişiklik sitede `npm pack` çıktısıyla denenir (geçici `file:` bağımlılığı, §6) | Sitenin kurulumu ve barındırıcıdaki derleme aynı kaynaktan gelir; deneme yolu bir değişikliği yayından önce gerçek sitede sınamayı sağlar. Her yayın ürün sahibinin onayıyla yapılır |
| K9 | Sayfa düzenleyicisi isteğe bağlıdır; panel onsuz da çalışır. Kapatan iki şey: ortamdaki `SITE_BUILDER=off` ve sitenin `@site/config`'teki `BUILDER = false` bayrağı (rotaları hiç kurulmamış site) | Düzenleyiciyi istemeyen site yalnız içerik panelini kullanır; boş bir siteye kurulum blok kataloğu yazmayı beklemez |
| K10 | Paketin bağlantıları ön yükleme yapmaz (`editor/shell/Link.tsx`; `next/link` doğrudan kullanılmaz, test denetler) | Panelin sayfaları oturuma bağlıdır ve istek anında çizilir. Next.js üretimde görünen her bağlantıyı önceden yükler: ölçümde tek sayfa görüntülemesi 12–25 istek doğurdu, her biri sunucuda oturumu ve çerçevenin verisini yeniden okuttu (projenin aylık istek hakkı ve hız sınırı) |
| K11 | `/admin` başvuran olarak yalnız sitenin kökünü gönderir (`Referrer-Policy: strict-origin`), `no-referrer` değil | `no-referrer` ile tarayıcı JavaScript'siz gönderilen formda `Origin: null` yollar ve Next.js Server Action'ı reddeder: sayfa yüklenmesini bitirmeden gönderilen giriş formu 500 verirdi. `strict-origin` adresin yolunu ve sorgusunu (parola belirleme belirteci) hiçbir isteğe koymaz |
| K12 | Panel içeriğin tek arayüzüdür; Perafly Stüdyo'ya bağlantı yoktur. Kayıt düzenleyicisi şemanın bütün alan türlerini düzenler: nesne, blok listesi ve iç içe listeler bir yapılı düzenleyiciyle (`panel/components/StructuredEditor.tsx`), dosya yolu ve JSON birer girdiyle | Stüdyo'ya bağlı site yoktu (10 Aralık 2026, ürün sahibi); iki arayüzü birlikte geliştirmek iki kat iş ve zamanla ayrışma demekti. Paneli kuramayan siteler (Next.js olmayan) gerçek bir ihtiyaç doğarsa aynı panelin barındırılan hâliyle karşılanır |

## 2. Katmanlar

```
Site (Next.js)                         @perafly/admin                       Perafly
───────────────                        ──────────────                       ───────
app/admin/**  ── tek satır ──────────▶ next/   rota gövdeleri
builder/*     ◀── @site/* ──────────── panel/  içerik paneli          ───▶  veri API'si (koleksiyonlar,
  config   (ad, logo, NAV, VIEWS)      editor/ sayfa düzenleyicisi          kayıtlar, taslak ve yayın)
  data, server, client, chrome, text   pages/  sayfaların okunması    ───▶  site oturumu, kullanıcılar, roller
  blocks, templates                    actions/ Server Action'lar     ───▶  medya
components/, lib/ (sitenin kendisi)    core/   veri modeli (testli)
                                       react/  blokların çizimi       ◀───  yayın, alan adı, sürümler (CLI)
```

- **Paket siteyi yalnız `@site/*` üzerinden tanır** ([adapters.md](adapters.md)). Paketin kodu `@/…` içe aktarmaz.
- **Site paketi yalnız rota dosyalarıyla ve blok sözleşmesiyle kullanır**: `export { default, metadata } from
  "@perafly/admin/next/panel/home";`.
- **Yetki paketin değil API'nin işidir.** Panel oturumun belirteciyle çağırır; rolün vermediğini API reddeder.
  Paketteki denetimler yalnız neyin gösterileceğine karar verir. Projenin gizli anahtarı panelde hiç kullanılmaz.

## 3. Bilgi mimarisi

Kenar çubuğu, yukarıdan aşağı:

| Bölüm | Alt ögeler | Kaynak | Koşul |
| --- | --- | --- | --- |
| Ana sayfa | | paket | her zaman |
| Web sitesi | Sayfalar, Stiller | paket (sayfa düzenleyicisi) | düzenleyici açık |
| | Dosyalar | paket (medya) | rol medyayı okuyabiliyor |
| | SEO | paket (sayfa raporu) | düzenleyici açık |
| Mağaza | Ürünler, Siparişler, Müşteriler, İndirimler, Satış araçları | paket (mağaza) | rolün mağazada herhangi bir izni var; her alt öge kendi iznine bağlı (Satış araçları her zaman) |
| Sitenin `site` grubundaki bölümleri | koleksiyonları | sitenin `NAV` tarifi | rol en az birini okuyabiliyor |
| İçerik | tarifte geçmeyen liste koleksiyonları | şema | varsa |
| — 22 px boşluk — | | | |
| Sitenin `audience` grubundaki bölümleri (gelen kutuları) | koleksiyonları, bekleyen sayısıyla | `NAV`, `pending` | rol okuyabiliyor |
| Ölçüm | | paket (trafik özeti) | rol `analytics` iznini taşıyor |
| Altta: hesap, yardım, ayarlar | | paket | her zaman |

Tek ögeli bölüm alt öge açmaz: doğrudan listesine gider. Ayarlar: **Web sitesi** (hiçbir bölüme konmamış tekil
koleksiyonlar: "Site ayarları"; site durumu), **Mağaza** (rolün mağazada izni varsa: mağaza ayarlarının sekiz
sayfası), **Uzantılar** (uzantılar ve yapay zekâ asistanı), **Kullanıcılar ve izinler** (kullanıcıları yönetebilene),
**Hesabım**.

Adresler:

| Adres | Ekran |
| --- | --- |
| `/admin` | Ana sayfa |
| `/admin/website` | Sitenin önizlemesi |
| `/admin/pages`, `/admin/pages/edit` | Sayfalar, sayfa düzenleyicisi |
| `/admin/files` | Dosyalar |
| `/admin/seo` | SEO |
| `/admin/sections/<bölüm>` | Bölümün açılış sayfası |
| `/admin/content/<koleksiyon>` | Liste |
| `/admin/content/<koleksiyon>/<kayıt>` | Kayıt düzenleyicisi (`new`, `single`, `rec_…`) |
| `/admin/analytics` | Ölçüm (`?range=7d\|30d\|90d`) |
| `/admin/store`, `/admin/store/…` | Mağaza: genel bakış, ürünler, kategoriler, siparişler, müşteriler, indirimler, satış araçları ([store.md](store.md) §2) |
| `/admin/settings`, `/admin/settings/…` | Ayarlar (`/admin/settings/store`: Mağaza ayarları; `/admin/settings/extensions`: Uzantılar; `/admin/settings/assistant`: asistan) |
| `/admin/login`, `/admin/forgot-password`, `/admin/set-password` | Giriş |

## 4. Sitenin tarifi: `NAV` ve `VIEWS`

`@site/config` iki isteğe bağlı dışa aktarım taşır (`core/admin.ts`):

```ts
export const NAV: readonly NavSection[] = [
  { id: "store", label: "Mağaza", description: "Ürünler, siparişler ve indirimler.", items: [
    { collection: "products", label: "Ürünler" },
    { collection: "orders", label: "Siparişler" },
    { collection: "discounts", label: "İndirimler" },
  ] },
  { id: "inbox", label: "Talepler", group: "audience", items: [{ collection: "requests" }] },
];

export const VIEWS: Readonly<Record<string, CollectionView>> = {
  products: { image: "images", columns: ["title", "price", "stock"], tabs: "type", createLabel: "Ürün ekle",
    groups: [{ label: "Ayrıntılar", fields: ["title", "description"] }, { label: "Stok", fields: ["price", "stock", "sku"] }] },
  orders: { inbox: true, tabs: "status", columns: ["number", "customer", "total"] },
  requests: { inbox: true, tabs: "status" },
};
```

| `CollectionView` | Etkisi |
| --- | --- |
| `description` | Açılış sayfasındaki kartta ve listenin başında bir cümle |
| `image` | Liste satırının başında küçük görsel |
| `columns` | Listenin sütunları |
| `tabs` | Listenin üstünde sekmeler: dizinli bir seçim alanının seçenekleri |
| `inbox` | Gelen kutusu: kayıtları site oluşturur, panelde "yeni kayıt" yoktur |
| `createLabel`, `empty` | Düğmenin ve boş listenin metinleri |
| `groups` | Kayıt düzenleyicisinin kartları |
| `hidden` | Kayıt düzenleyicisinde gösterilmeyen alanlar (başka bir yerde yazılanlar). `settings` kaydında sayfa düzenleyicisinin alanları (`theme`, `nav`, `header`, `footer`, `sections`) zaten gizlidir |

Örnekteki mağaza satırları 0.3.0'ın koleksiyonlu mağazasınındır. 0.4.0'da mağaza yerleşiktir (§7): `NAV` ve `VIEWS`
onun için bir şey yazmaz, mağaza kurulunca `products`, `orders`, `discounts`, `customers` koleksiyonları İçerik'te
görünmez.

Tarif yalnız görünümü belirler. Hiçbir şey tarif edilmezse panel şemadan çizer: listeler "İçerik"te, tekiller
Ayarlar'da, kayıt düzenleyicisinin kartları alan türlerine göre. `perafly data apply` ile eklenen koleksiyon kod
değişmeden panelde görünür.

## 5. Ekranlar

Her ekran başvuru panelin bir kalıbıdır ([reference.md](reference.md)) ve düzenleyicinin arayüz takımıyla çizilir
(`editor/shell/ui.tsx`): panel ile düzenleyici aynı ürünün iki ekranıdır.

| Ekran | Kalıp | Veri |
| --- | --- | --- |
| Ana sayfa | hoş geldiniz başlığı, "Başlarken" grupları, site kartı | `loadChecklist()`, `loadPending()`, oturum |
| Web sitesi | önizleme ve üst çubuk | `loadPages()` |
| Bölüm açılışı | başlık, "Oluştur" menüsü, seçenek kartları | `adminNav()`, `viewOf()` |
| Liste | başlık, sekmeler, arama · filtre · sırala, satırlar, boş durum | koleksiyon şeması, `viewOf()` |
| Kayıt düzenleyicisi | tam ekran sayfa: iptal · başlık · kaydet, çapa listesi, kartlar | şema, `formGroups()`, `submitRecord` |
| Dosyalar | alt liste, ızgara, yükle, sil, depolama göstergesi | `media.list`, `uploadImage`, `deleteFile` |
| SEO | puan kartları, sayfa tablosu | `loadSeo()` |
| Mağaza | genel bakış, listeler (§6 kalıbı), tam ekran düzenleyiciler ve sipariş sayfası, adresle açılan yan paneller | mağaza API'si (`@perafly/site` 0.3.0 `store.admin`), `getStoreSummary` |
| Ayarlar | tam ekran sayfa: kategoriler, kartlar, ayrıntı sayfaları; mağaza ayarları, uzantılar, asistan | `adminNav().settings`, kullanıcılar, roller, mağaza ayarları, uzantılar |
| Arama, bildirimler, hesap, yardım | pencere ve yüzen paneller | `adminNav()`, `loadPending()`, sayfalar |

Hesaplar saf fonksiyonlardadır ve testlidir (`core/admin.ts`, `core/checklist.ts`, `core/seo.ts`); ekranlar yalnız
çizer. "Başlarken" maddeleri ziyaretle değil yapılan işle tamamlanır.

## 6. Paket

```
@perafly/admin
├── package.json        ad, sürüm, bin, eş bağımlılıklar (next ≥ 16, react ≥ 19, @perafly/site)
├── plugin.js           withPeraflyAdmin(): transpilePackages, /admin güvenlik başlıkları, yükleme sınırı,
│                       geliştirme göstergesinin yeri
├── bin/cli.mjs         init · routes · doctor (bin/*.test.mjs: komutun ve kaynak kurallarının testleri)
├── routes.json         rota haritası: sitedeki dosya → paketteki gövde
├── starter/            init'in boş siteye yazdığı başlangıç bağdaştırıcıları (yalnız panel)
├── contract.ts         @site/* sözleşmesi
├── core/ react/ editor/ pages/ actions/ panel/ next/
└── docs/
```

- **Sürümleme**: `routes.json`, `contract.ts` ve `core/admin.ts`'teki tarif tipleri paketin açık yüzüdür; bunları bozan
  değişiklik ana sürüm ister. Yeni rota küçük sürümdür: `npx @perafly/admin routes` eksik dosyaları ekler.
- **Kaynak olarak dağıtım**: sitenin `tsc`'si paketin kaynağını da denetler; paket sıkı kipte (`strict`) temiz
  kalmalıdır. Paket Tailwind sınıfı kullanmaz: kendi CSS'ini taşır.
- **Bağımlılık**: çalışma anında yalnız `@perafly/site`, `next`, `react`. Başka paket eklenmez.

### Kurulum

```bash
npm install @perafly/admin @perafly/site
npx @perafly/admin init          # rotalar, başlangıç bağdaştırıcıları, tsconfig yolu
npx @perafly/admin doctor        # eksikleri söyler
```

`init` şunları yapar; var olan dosyanın üzerine yazmaz:

1. `app/admin/**` altına rota dosyalarını yazar (`routes.json`'dan).
2. Bağdaştırıcı klasörü (`site/` ya da `--site-dir`) boşsa başlangıç bağdaştırıcılarını yazar: sekiz modül ve sözleşme
   denetimi. Başlangıç "yalnız panel"dir (`BUILDER = false`): içerik, dosyalar, ayarlar, kullanıcılar çalışır; sayfa
   düzenleyicisi sitenin blok kataloğunu bekler ve sonradan eklenir (`routes --builder`).
3. `tsconfig.json`'a `@site/*` yolunu ekler.
4. `next.config`'e eklenecek satırı söyler: `export default withPeraflyAdmin(nextConfig);`.

Ayrıntısı ve her seçenek: [install.md](install.md).

### Yayın ve yerel deneme

Paketin kaynağı `perafly-cli/packages/admin`'dedir; siteler onu npm'den kurar.

- **Yayın.** Sürüm `package.json`'da artırılır. `admin-v<sürüm>` etiketi (sürüm `package.json`'dakiyle aynı olmalıdır)
  `packages.yml` iş akışını çalıştırır: paketi sınar ve belirteçsiz olarak npm'de onaya düşürür (güvenilir yayıncı ve
  aşamalı yayın; kurulumu deponun README'sinde §8.3). Sürüm ürün sahibi npmjs.com'da onaylayınca açılır; kaynak
  doğrulaması kendiliğinden eklenir. Sürüm npm'de zaten varsa adım atlanır. Elle yayın paketin klasöründen yapılır
  (`npm publish`; testler `prepublishOnly` ile önce koşar).
- **Yayınlanmamış değişikliği denemek.** `npm run admin:pack -- --to <site> --install` paketi sınar, `.tgz` üretir, onu
  ve site SDK'sını (`@perafly/site`) sitenin `vendor/` klasörüne koyar ve sitede kurar (`package.json`'da geçici `file:`
  bağımlılığı; kilit dosyasındaki özet yenilenir). Barındırıcıdaki derleme de aynı dosyalardan kurar: değişiklik bir
  önizleme sürümünde denenebilir. Deneme bitince site npm sürümüne döner
  (`npm install @perafly/admin@<sürüm> @perafly/site@<sürüm>`) ve `vendor/` kalkar.
- **Geliştirirken.** `npm run admin:dev -- --site <site>` kaynağı sitenin `node_modules`'una kopyalar ve değiştikçe
  eşitler.

## 7. Kurumsal site ve mağaza

Aynı panel, iki tarif:

| | Kurumsal site | Mağaza |
| --- | --- | --- |
| Web sitesi | sayfalar, stiller, dosyalar, SEO | aynısı; ürün ve sepet blokları sitenin kataloğunda |
| Bölümler | İçerik (hizmetler, yazılar), Talepler | yerleşik Mağaza (ürünler, siparişler, müşteriler, indirimler, satış araçları), İçerik, Talepler |
| Gelen kutusu | form talepleri | form talepleri; siparişler Mağaza'nın sipariş listesindedir |
| Ayarlar | site ayarları, Uzantılar (uzantılar, yapay zekâ asistanı), kullanıcılar | + Mağaza ayarları (işletme bilgileri, ödemeler: salt okunur, ödeme adımı, gönderim, vergiler, sepet, düşük stok uyarıları, ürün alanları) |

0.4.0'da mağaza panelin içindedir. Ürün, sipariş, indirim, müşteri ve kategori veri koleksiyonu değildir: her birinin
kendi kaynağı ve kimliği vardır (`prd_`, `ord_`, `dsc_`, `cus_`, `cat_`). Kenar çubuğundaki Mağaza ve ekranları
paketindir, rolün mağaza izinleriyle görünür; sitenin tarifi (`NAV`, `VIEWS`) mağaza için bir şey yazmaz. Platform
tarafı backend `docs/API.md` §24 (mağaza), §25 (uzantılar) ve §26'dadır (site asistanı): ödeme site sahibinin Efespay
hesabına gider, fiyat, indirim, kargo ve vergi sunucuda hesaplanır, stok çeşit başına yarışsız ayrılır. Sitenin tarafı
`@perafly/site` 0.3.0'dadır (katalog, sepet teklifi, ödeme, teşekkür sayfası).

0.3.0'ın koleksiyonlu mağazası (12 Aralık 2026: koleksiyonların hazır ayarı, siparişin özet kartı, "Kargoya ver")
sunucuda bir kez aktarılır; aktarılan sipariş `rec_…` kimliğini korur. Eski sipariş kaydının görünümü
(`next/panel/record.tsx`, `panel/store/OrderSummary.tsx`) salt okunurdur ve kargo düğmesi yoktur. Mağaza kuruluysa
aktarılmış eski bir `orders` kaydı mağazanın sipariş sayfasını, eski `orders` listesi mağazanın sipariş listesini açar.
Yönlendirme yalnız mağaza o siparişi tanıyorsa yapılır (`panel/lib/storeAccess.ts` `storeHasOrder`): aktarılmamış eski
bir kayıt eski salt okunur görünümünde kalır, bulunmayan bir sayfaya gitmez.
Sitenin ve panelin tarafı adım adım, izinler ve yükseltme: [store.md](store.md).

## 8. Yol haritası

| Adım | İş | Durum |
| --- | --- | --- |
| 13.1 | Sayfa düzenleyicisi (bölümler, ögeler, stiller, menü, üst ve alt bilgi) | Bitti |
| 13.2 | Paket sınırı: `@site/*` sözleşmesi, rota gövdeleri, belgeler | Bitti |
| 13.3 | npm paketi olarak çalışma kanıtı (Next 16, geliştirme ve üretim) | Bitti (10 Aralık 2026) |
| 13.4 | Panelin başvuruyla birebir yeniden kurulması: kabuk, ana sayfa, web sitesi, bölümler, liste, kayıt düzenleyicisi, dosyalar, SEO, ayarlar, giriş | Bitti (10 Aralık 2026; europcarmanlift'te v7 yayında). Sapmalar: [reference.md](reference.md) |
| 13.5 | Paketleme: `package.json`, `withPeraflyAdmin`, `init` · `routes` · `doctor`, `routes.json`, başlangıç bağdaştırıcıları | Bitti |
| 13.6 | Paketin `perafly-cli/packages/admin`'e alınması; europcarmanlift'in paketi `.tgz`'den kurması | Bitti (barındırıcı aynı dosyalardan kurup derliyor) |
| 13.7 | Kurulumun boş bir sitede sınanması; örnek temanın (`examples/content-site`) pakete geçmesi | Bitti (12 Aralık 2026). Boş site: `init` → `doctor` → `tsc` → derleme, panel yerel deneme projesinde iki rolle dolaşıldı. Örnek tema: kendi paneli kalktı; `@perafly/admin` yalnız panel olarak, İngilizce arayüzle (`ADMIN.lang: "en"`); iki paket npm'den |
| 13.8 | npm'de yayın (`@perafly/site` ile birlikte) | Bitti (10 Aralık 2026): `@perafly/admin` ve `@perafly/site` npm'de; europcarmanlift npm'den kurar. 12 Aralık 2026: `@perafly/site` 0.2.0 ve `@perafly/admin` 0.3.0 yayın hattından (güvenilir yayıncı, aşamalı yayın, kaynak doğrulamalı). 23 Aralık 2026: `@perafly/site` 0.3.0 ve `@perafly/admin` 0.4.0 aynı hattan, `perafly` 0.11.0 ile birlikte |
| 13.9 | Mağaza: şema hazır ayarı, sipariş ve ödeme uçları, sepet yardımcıları, bloklar | Bitti (12 Aralık 2026): platform, `@perafly/site` 0.2.0, panel 0.3.0 (sipariş kartı, "Kargoya ver", Ayarlar → Mağaza, para gösterimi). Bloklar sitenindir: yazılışı [store.md](store.md) §3 (0.4.0'da değişti: mağaza paketin yerleşik bölümüdür, koleksiyonlu mağaza bir kez aktarılır; eski sipariş kartı salt okunurdur, "Kargoya ver" yoktur; mağaza belgesinde blokların bölümü artık yoktur, sitenin tarafı store.md §6) |
| 13.10 | Analitik: site oturumuna açık ölçüm ucu ve ekranı | Bitti (12 Aralık 2026): uç (backend §23.10), `@perafly/site` `analytics()`, panelin **Ölçüm** ekranı ve rol düzenleyicisinde "Ölçümü görür" (0.3.0) |
| 13.11 | Panel içeriğin tek arayüzü (K12): kayıt düzenleyicisi şemanın bütün alan türlerini düzenler, Stüdyo bağlantıları kalktı | Bitti (0.2.0) |
| 13.12 | Panelin dili ve değişiklik izleme: arayüz Türkçe ya da İngilizce (`ADMIN.lang`), tarihler sitenin saat diliminde (`ADMIN.timeZone`); kayıt düzenleyicisi değişikliği izler | Bitti (12 Aralık 2026, 0.3.0) |
| 14.13 | Mağaza panelin içinde (Faz 14, 0.4.0): mağaza ana sayfası, ürünler, kategoriler, içe ve dışa aktarma, siparişler, müşteriler, indirimler, satış araçları, mağaza ayarları, uzantılar, yapay zekâ asistanı; rolde mağaza izinleri; `routes.json` 62 rota | Bitti (22 Aralık 2026); `@perafly/admin` 0.4.0 ile çıkar, eş bağımlılığı `@perafly/site` 0.3.0'dır. Sapmalar: [reference.md](reference.md) §14 ve "Bilinçli sapmalar" |
| 14.19 | Panelin ve vitrinin tarayıcıda denenmesi | Bitti (22 Aralık 2026): mağaza başlangıç sitesi (`examples/shop-site`) yerel deneme projesinde, deneme ödeme sağlayıcısıyla; panel üç rolle (site yöneticisi, mağaza yöneticisi, yalnız kullanıcıları yöneten rol). Bulunan kusurlar kaynakta giderildi; ayrıntı aşağıda "Tarayıcı denemesinin bulguları" |

Paketin içinde açık duran işler:

- **Bağdaştırıcıların sözleşme tipiyle tüketilmesi.** Paket `@site/*` işlevlerini doğrudan içe aktarıp çağırır (73 yer).
  Sitenin `contract.ts`'i daha az parametreli bir işlevi kabul eder (`Fits`), ama paketin argümanlı çağrısı o zaman
  `node_modules`'un içinde tip hatası verir. Çözüm: paketin bağdaştırıcıları sözleşme tipine bağlanmış tek bir yerden
  alması (`panel/lib/site.ts`'in `@site/config` için yaptığı gibi). Başlangıç bağdaştırıcıları işlevlerini sözleşmenin
  tipiyle yazar; elle yazan site de öyle yazmalıdır.
- **Çerçevenin sayfa listesi.** Kenar çubuklu düzen arama penceresi için sayfaları her tam yüklemede okur (üç istek);
  pencere ilk açıldığında okunabilir.
- **Rol düzenleyicisinde değişiklik izleme.** Kayıt düzenleyicisi değişikliği izler ("Kaydet" değişiklik olana dek
  kapalı; kaydedilmemiş değişiklikle çıkış sorulur; `panel/components/changes.ts`, `LeaveGuard.tsx`). Rol düzenleyicisi
  henüz izlemez.
- **Sitenin verdiği metinler.** Arayüz İngilizce olsa da blok, alan, şablon adları ve `NAV`/`VIEWS` metinleri sitenin
  yazdığı dildedir: İngilizce arayüzlü site onları İngilizce yazar.
- **Veri koleksiyonlarının seçim değerleri.** Veri koleksiyonunun listesinde, süzgecinde, sekmelerinde ve formun
  açılır kutusunda seçim değerleri ham görünür. Mağazanın ekranları API'nin değerlerini dile çevirir
  (`panel/lib/storeLabels.ts`); veri koleksiyonları için dile göre etiket sıradaki iştir.
- **JavaScript isteyen dört denetim.** Ürün görsellerinin sırası, ilgili ürün seçimi, indirim kapsamına ürün ekleme ve
  zengin metin açıklama JavaScript'siz çalışmaz; panelin geri kalanı çalışır.
- **Tarayıcı denemesinin bulguları (14.19).** Deneme, tip denetiminin ve birim testlerinin görmediği dört tür kusur
  buldu; hepsi kaynakta giderildi:
  - *Sunucu ve istemci sınırı.* Sunucu bileşeni, `"use client"` dosyasının dışa verdiği bir bileşeni çizebilir ama düz
    bir işlevini çağıramaz: çağırınca sayfa 500 verir (mağazanın bütün liste sayfaları böyle düşüyordu). Kural artık
    testtedir: `bin/boundary.test.mjs` sunucu dosyalarının istemci dosyalarından aldığı adları tarar.
  - *Sitenin kendi CSS'i.* Başlangıç sitelerinin `globals.css`'i katmansızdır ve kök düzende yüklenir; sitenin yalın
    kuralları (`:focus-visible`, `fieldset`) panele ulaşır. Takım (`editor/shell/ui.css`) bunlara karşı kendi
    sıfırlamasını öge ağırlığıyla yineler (`html :where(.pfs) …`), `hidden` özniteliğini bileşenin kendi `display`'ine
    karşı zorlar, programla odaklanan pencerenin ve ana alanın çerçevesini çizmez.
  - *Stil dosyalarının sırası.* Aynı ağırlıktaki iki kural ayrı dosyalardaysa hangisinin kazanacağı ekrandan ekrana
    değişir. Durum çiplerinin tonu (`.pfc-status.pfk-tone-*`) ve ayarlardaki anahtar (`input[type="checkbox"].pfss-switch`)
    bu yüzden kendi sınıfıyla birlikte yazılır; yeni bir kural başka dosyadaki bir kuralı eziyorsa ağırlığı sıraya
    bırakılmaz.
  - *Kayan tablonun içindeki menü.* Açılır menü tablonun kaydırma alanında kırpılıyordu; `panel/components/DropDismiss.tsx`
    açılan menüyü sabit konuma alır, yer yoksa yukarı açar, kaydırınca ve pencere boyu değişince kapatır.
  Düzeltmeler ayrıca üç bağımsız incelemeden geçti (stil sırası, menü davranışı, ekran mantığı; her bulgu ikinci bir
  okuyucuyla ve tarayıcıda sınandı). Bulduklarının giderilenleri:
  - *Menü yardımcısı.* İçerideki tıklamayı olayın yolundan okur: tıklanan ögeyi React dinleyiciden önce sayfadan
    çıkarmışsa (etiketin "×" düğmesi) tıklama dışarıda sayılıp paneli kapatıyordu. Menüdeki bağlantı seçilince menü
    kapanır (indirme bağlantısı sayfayı değiştirmez, menü açık kalıyordu); içeriği büyüyen menü yeniden yerleşir;
    menünün sonuna gelen kaydırma sayfaya geçmez. Yardımcıyı tam ekran düzenleyici de koyar (`EditorSheet`): ürün
    görsellerinin menüsü dışarı tıklayınca kapanmıyor, Escape menü yerine düzenleyiciyi kapatıyordu. Dinleyiciler
    sayfada bir kez kurulur, yardımcının kaç kez konduğu fark etmez.
  - *Tablonun katmanları* (`panel/styles/kit.css`): hücredeki girdiler (1) yapışan sütunun (2), satırlar başlığın (3,
    yapışan hücresi 4) altından geçer; açık menü (5) hepsinin üstündedir. Varyant tablosu aynı sırayı kullanır.
  - *Etiket girdisi* etiketlerle birlikte büyür (takımın 44 piksellik tek satır kutusu ikinci satırı dışarı
    taşırıyordu); toplu işlem panelinin genişliği sabittir (etiket eklendikçe yana büyüyordu).
  - *Sıraya bağlı kalan kurallar* kendi sınıflarıyla yazıldı: sipariş toplamı (`.pfk-facts.pfso-sum`), müşteri özetleri
    (`.pfk-stats.pfso-stats`), görsel karosunun menü düğmesi, satır içi fiyat ve stok alanlarının genişliği.
  - *Dar ekran:* seçenek satırı telefon genişliğinde iki satıra iner, görsel menüsü ekranın dışına açılmaz, müşteri
    özetleri 720 pikselin altında ikişer durur.
  - *Mantık:* tamamı iade edilmiş ve hiç gönderilmemiş siparişte "Gönderilmedi" çipi çizilmez (`orderChips`); ürünü
    yazamayan rolde seçenek ve varyant alanları da kapalıdır (`VariantsEditor` `disabled`); ilk mağazanın sipariş
    özeti de ülkenin adını yazar.
  İncelemenin iki bulgusunun anlattığı durum tarayıcıda oluşmadı: işlemden ve sıralama seçiminden sonra menünün açık
  kalması (yönlendirme ve adres değişimi sayfanın ağacını yeniden kurar, menü kapalı gelir).
  Ayrıca: paylaşılan çok satırlı alan (`panel/components/TextArea.tsx`) çerçevesine `pfs-field-multi` verir (tek satıra
  sıkışıyordu); kapanmış siparişin çipleri durumunu söyler (`panel/lib/storeLabels.ts` `orderChips`: "İptal edildi",
  "Süresi doldu"; ödenmemiş kapanan siparişte "Ödeme bekleniyor" ve "Gönderilmedi" çizilmez); sipariş sayfası ülkenin
  adını ve ek alanın müşteriye sorulan adını yazar.
- **Denenmemiş durumlar.** Ödemeler sayfasının "bağlı" görünümü deneme ödeme sağlayıcısıyla görüldü, gerçek bir Efespay
  test anahtarıyla görülmedi: gerçek test ödemesi ve iadesi ürün sahibini bekliyor. Sipariş bildirimleri uzantısı yerel
  bir adresle bağlanıp teslim kaydının (ulaşılamayan alıcı) görünümü denendi; gerçek bir https alıcısına teslim ve
  asistanın gerçek bir istemciyle onay akışı uçtan uca testlerdedir (backend `tests/e2e`), tarayıcıda denenmedi. Panel
  masaüstü genişliğinde (1440) denendi; telefon genişliğinde vitrin ve panelin yalnız ürün düzenleyicisi denendi.
