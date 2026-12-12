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
| K5 | Kenar çubuğu veridir: sabit bölümler pakettedir, aradakileri site tarif eder (`NAV`, `VIEWS`) | Kurumsal site de mağaza da aynı ekranları kullanır; fark şemada ve tarifte durur |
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
| Sitenin `site` grubundaki bölümleri | koleksiyonları | sitenin `NAV` tarifi | rol en az birini okuyabiliyor |
| İçerik | tarifte geçmeyen liste koleksiyonları | şema | varsa |
| — 22 px boşluk — | | | |
| Sitenin `audience` grubundaki bölümleri (gelen kutuları) | koleksiyonları, bekleyen sayısıyla | `NAV`, `pending` | rol okuyabiliyor |
| Ölçüm | | paket (trafik özeti) | rol `analytics` iznini taşıyor |
| Altta: hesap, yardım, ayarlar | | paket | her zaman |

Tek ögeli bölüm alt öge açmaz: doğrudan listesine gider. Ayarlar: **Web sitesi** (hiçbir bölüme konmamış tekil
koleksiyonlar: "Site ayarları"; site durumu), **Mağaza** (projede mağaza varsa), **Kullanıcılar ve izinler**,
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
| `/admin/settings`, `/admin/settings/…` | Ayarlar (`/admin/settings/store`: Mağaza) |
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
| Ayarlar | tam ekran sayfa: kategoriler, kartlar, ayrıntı sayfaları | `adminNav().settings`, kullanıcılar, roller |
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
| Bölümler | İçerik (hizmetler, yazılar), Talepler | Mağaza (ürünler, siparişler, indirimler), İçerik, Talepler |
| Gelen kutusu | form talepleri | siparişler |
| Ayarlar | site ayarları, kullanıcılar | + Mağaza (para birimi, kargo, sipariş bildirimi, dönüş yolları; ödeme bağlantısının durumu) |

Mağazanın panelde gerektirdikleri vardır: bölüm tarifi, sekmeli liste, kartlı kayıt düzenleyicisi, gelen kutusu.
Platform tarafı backend `docs/API.md` §24'tedir (12 Aralık 2026): koleksiyonların hazır ayarı (`perafly store setup`),
site sahibinin Efespay hesabıyla ödeme, fiyatı sunucuda hesaplayan ve stoğu yarışsız ayıran sipariş ucu, ödeme olayı,
zaman aşımı, kargo ve müşteri e-postaları; sitenin tarafı `@perafly/site` 0.2.0'dadır (sepet, sipariş, teşekkür
sayfası). Panel 0.3.0 bunlara siparişin özet kartını, "Kargoya ver"i, Ayarlar → Mağaza'yı ve fiyat alanlarının para
gösterimini ekler. Sitenin ve panelin tarafı adım adım: [store.md](store.md).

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
| 13.8 | npm'de yayın (`@perafly/site` ile birlikte) | Bitti (10 Aralık 2026): `@perafly/admin` ve `@perafly/site` npm'de; europcarmanlift npm'den kurar. 12 Aralık 2026: `@perafly/site` 0.2.0 ve `@perafly/admin` 0.3.0 yayın hattından (güvenilir yayıncı, aşamalı yayın, kaynak doğrulamalı) |
| 13.9 | Mağaza: şema hazır ayarı, sipariş ve ödeme uçları, sepet yardımcıları, bloklar | Bitti (12 Aralık 2026): platform, `@perafly/site` 0.2.0, panel 0.3.0 (sipariş kartı, "Kargoya ver", Ayarlar → Mağaza, para gösterimi). Bloklar sitenindir: yazılışı [store.md](store.md) §3 |
| 13.10 | Analitik: site oturumuna açık ölçüm ucu ve ekranı | Bitti (12 Aralık 2026): uç (backend §23.10), `@perafly/site` `analytics()`, panelin **Ölçüm** ekranı ve rol düzenleyicisinde "Ölçümü görür" (0.3.0) |
| 13.11 | Panel içeriğin tek arayüzü (K12): kayıt düzenleyicisi şemanın bütün alan türlerini düzenler, Stüdyo bağlantıları kalktı | Bitti (0.2.0) |
| 13.12 | Panelin dili ve değişiklik izleme: arayüz Türkçe ya da İngilizce (`ADMIN.lang`), tarihler sitenin saat diliminde (`ADMIN.timeZone`); kayıt düzenleyicisi değişikliği izler | Bitti (12 Aralık 2026, 0.3.0) |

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
- **Seçim alanlarının değerleri.** Listede, süzgeçte, sekmelerde ve formun açılır kutusunda seçim değerleri ham görünür
  (`pending_payment`, `active`); yalnız sipariş kartının durum rozeti dile çevrilir. Mağazanın seçim alanları için dile
  göre etiket sıradaki iştir.
- **Canlıda denenmemiş iki durum.** "Kargoya ver"in 409 `store_order_state` yanıtı (yalnız iletisi eşlendi) ve
  Ayarlar → Mağaza'da "ödeme bağlı" görünümü: yerelde Efespay yok.
