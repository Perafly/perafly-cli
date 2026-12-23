# Değişiklik günlüğü

Sürümleme anlamsaldır (README §8). `--json` biçimi, hata `code`'ları, çıkış kodları, ortam değişkenleri ve
`perafly.jsonc` şeması sözleşmedir; bunları bozan değişiklik ana sürüm ister ve aşağıda "Sözleşme" başlığında yazılır.
Faz 4 bitene dek `0.x`.

## 0.11.0 — 23 Aralık 2026

Bu sürümle birlikte `@perafly/site` 0.3.0 ve `@perafly/admin` 0.4.0 çıkar (aşağıda kendi maddelerinde).

### Değişenler

- Yeni: `perafly init --template <shop|content>` paketteki site şablonunu klasöre kopyalar (ağ yok, şablondan bir şey
  çalışmaz; var olan dosyada `--force` olmadan hiçbir şey yazılmaz, yeni kodlar `template_files_exist` ve
  `template_unsafe_target`, çıkış 30), `perafly.jsonc` yazar ve sonraki adımları verir (`--json`: `{ data: { template,
  files, overwritten, next, framework, project } }`); `perafly templates` şablonları listeler.
- Yayını GitHub'a yazma (backend `docs/API.md` §21.8): Git'ten gelmeyen her hazır sürüm projenin bağlı deposuna işleme
  olarak yazılır (canlı → üretim dalı, canlı olmayan → önizleme dalı; öne alma ve geri alma `Make vN live`).
- Yeni: `perafly git create` (`createGitRepository`): `--name`, `--public`, `--installation`, `--no-sync`. Takımın GitHub
  kurulumunun hesabında boş depo açar, bağlar, yazmayı açar; canlı sürüm ilk işleme olur.
- Yeni: `perafly git sync` (`syncProjectGit`): canlı sürümü şimdi üretim dalına yazar. `--wait` sonucu en çok 60 saniye
  bekler; düşen yazım yeni CLI kodu `git_sync_failed` (çıkış 1, `details.sync`), süre biterse `wait_timeout` (çıkış 50).
  Ajan kipi beklemeyi kendiliğinden açmaz.
- `git set`: `--sync on|off`, `--sync-previews on|off`, `--preview-branch <dal>` (gövdede `sync: { … }`).
- `git` (durum): yazma ayarı, hedef dallar, son yazım (işleme adresi, yan dal ve karşılaştırma adresi, hata),
  `setupError`; uygulama depoya yazamıyorsa (`sync.available: false`) güncel izinleri onaylama ipucu. `--json` aynı.
- `projects create --github` / `--github-public` ve `init --create --github` / `--github-public`: proje açıldıktan sonra
  depo da açılır. Depo açılamazsa proje kalır, uyarı ve `perafly git create` komutu yazılır; `--json` çıktısına (yalnız
  bu bayraklarla) `git` ve `gitError` eklenir.
- `publish`: sürümün `sync`'i doluysa insan çıktısında `GitHub` satırı (etkileşimli terminalde yazım kuyruktaysa ~10
  saniye beklenir); `--json`'da `data.version.sync` olduğu gibi, beklemeden. `versions get` aynı satırı, `versions ls`
  bir sürüm yazıldıysa `GITHUB` sütununu gösterir.
- Depo açma ve yazma hataları (`git_already_connected`, `git_repository_exists`, `github_permission_missing`,
  `git_not_connected`, `git_sync_disabled`, `git_nothing_to_sync`) yol gösteren ileti ve `recovery` ile döner; sunucunun
  `permission` alanı hata nesnesinin `details`'ine geçer.
- Yerel MCP: `createGitRepository` ve `syncProjectGit` araç değildir (kişinin işi).
- OpenAPI kopyasında Git: `createGitRepository`, `syncProjectGit`, `GitSettings.sync`, `GitSync`, `Version.sync`,
  `setProjectGit` gövdesinde `sync` (işlem sayısı aşağıda).
- Ticaret modülü (backend `docs/API.md` §24–§25). Yeni: `perafly store summary`; `store products
  ls|get|create|update|rm|duplicate|stock|import|export`; `store categories ls|create|update|rm`, `store tags`;
  `store discounts ls|get|create|update|rm`; `store customers ls|get|update`; `store orders
  ls|get|fulfill|cancel|refund|note|export`; `perafly extensions ls|get|connect|disconnect|action|deliveries`.
- Tutarlar tamsayı küçük birimdir (`--price`, `--amount`, `--min-subtotal`); ondalık değer `validation_error` (çıkış 2).
  İnsan çıktısındaki tutar biçimi artık kayan nokta kullanmaz; para birimini taşımayan yanıtta simgesiz ondalık yazılır.
- Sayfalı mağaza listeleri `--limit`/`--offset` alır; `--json` çıktısı `{ data, pagination: { total, limit, offset,
  nextOffset } }` (imleçli listelerden farklı olarak `nextCursor` yok).
- `store settings`: `--data <dosya|->` ile her ayar grubu (`shippingOptions`, `pickup`, `tax`, `checkout`, `cart`,
  `lowStock`, `productFields`, `paths` …) gönderilebilir; eski bayraklar aynen çalışır. İnsan çıktısı kargo
  seçeneklerini, gel-al'ı ve vergiyi de gösterir.
- `store setup` artık koleksiyon açmaz: ayarları ve `store-manager` site rolünü kurar (yanıtta `settings` de var; eski
  `created`/`existing` alanları duruyor). İnsan çıktısının metni değişti.
- `store fulfill` (ve yeni `store orders fulfill`) `ord_…` kimliğini de alır (aktarılan siparişler `rec_…` kalır) ve
  `--line <satır>=<adet>` (tekrarlanabilir) ile kısmi kargolar; insan çıktısı kısmi kargoyu söyler.
- `store orders refund` ve `store orders cancel` onay ister (`--yes`; ajan kipi onay sayılmaz) ve `Idempotency-Key`
  gönderir. İptal önce siparişi okur (ödenmişse soruda iade tutarı). İade ve ödenmiş siparişin iptali 403 alırsa
  hata kişinin tam girişini anlatır (`projects.write` ve `billing.manage`); `recovery`
  `perafly login --access full`'dür, yinelenecek komut iletidedir. Askıdaki takımın 403'ü (`team_suspended`) olduğu
  gibi geçer.
- `store products update` stok yazmaz: `--stock` reddedilir, gövdedeki `stock` için uyarı verilir; stok `store products
  stock` ile (`--delta`, `--set <n|none>`, `--expected`).
- `store products import <csv>` (`--dry-run`, `--mode upsert|create`); `products export` ve `orders export` CSV'yi
  `--out` dosyasına, yoksa stdout'a yazar (`--json`'da `{ filename, csv, count }`; `--out` ile birlikte `{ file,
  filename, count }`, CSV dosyadadır).
- `extensions connect` `--set ad=değer` değerini uzantının ayar formuna göre çevirir ve verilmeyen ayarları korur.
  İmza sırrı (`pfw_…`) bir kez, uyarıyla, yalnız stderr'e yazılır; stdout'a ve `--json` verisine girmez, `--json`'da
  yalnız `--show-secret` ile. `extensions action <ad> rotate-secret` ve `extensions disconnect` onay ister.
- Hata nesnesinin `details`'i sunucunun mağaza alanlarını da taşır: `product`, `available`, `errors`,
  `refundableMinor`, `minSubtotalMinor`, `totalMinor`.
- Yerel MCP: mağaza okuma araçları `projects.read` (`getStoreSummary`, `listStoreProducts`, `getStoreProduct`,
  `listStoreCategories`, `listStoreTags`, `listStoreDiscounts`, `getStoreDiscount`, `listStoreCustomers`,
  `getStoreCustomer`, `listStoreOrders`, `getStoreOrderDetails`, `exportStoreProducts`, `listExtensions`,
  `getExtension`, `listExtensionDeliveries`), yazma araçları `projects.write` (`createStoreProduct`,
  `updateStoreProduct`, `deleteStoreProduct`, `duplicateStoreProduct`, `adjustStoreStock`, `bulkStoreProducts`,
  `importStoreProducts`, `createStoreCategory`, `updateStoreCategory`, `deleteStoreCategory`, `createStoreDiscount`,
  `updateStoreDiscount`, `deleteStoreDiscount`, `updateStoreCustomer`, `cancelStoreOrder`, `addStoreOrderNote`).
  Araç olmayanlar: vitrin ve sepet fiyatı (`getStorefront`, `listCatalogProducts`, `getCatalogProduct`,
  `listCatalogCategories`, `quoteStoreCart`), `refundStoreOrder`, `exportStoreOrders`, `connectExtension`,
  `disconnectExtension`, `runExtensionAction`, `listAssistantConnections`, `revokeAssistantConnection`. Sunucu
  yönergesine mağaza kuralı eklendi (tutar küçük birim, stok `adjustStoreStock` ile, iade ve bağlama kişinin işi).
- Beceri (`skills/perafly/SKILL.md`, eklentideki kopyası): "Commerce" bölümü.
- OpenAPI kopyası (`src/api/openapi.json`) backend'e eşitlendi: 122 → 167 işlem (45 yeni: 2 Git, 43 ticaret: mağaza
  yönetimi, vitrin, uzantılar, asistan bağlantıları). Asistan bağlantılarının komutu yok (`perafly api` ile çağrılır).
- Yeni: `perafly store products bulk <eylem> <ürün…>` (`bulkStoreProducts`): en çok 100 ürüne `delete` (onaylı),
  `set-visibility`, `set-featured`, `add-tags`, `remove-tags`, `add-categories`, `remove-categories`. Eyleme ait
  olmayan bayrak `validation_error` (çıkış 2); her ürünün sonucu `results[]`'ta.
- `store products import` satır hatası dönerse sonucu yine yazar, sonra yeni CLI kodu `import_rows_invalid` ile **çıkış
  2** verir (`--dry-run`'da da; `details: { rowErrors, dryRun }`; `recovery` koşulan komutun `--dry-run`'ıdır). Hatasız
  içe aktarma çıkış 0.
- `store products import` dosya sınırı sunucununkidir: 1.572.864 bayt (1,5 MB), 2000 satır. 1,5 MB'tan büyük dosya ağa
  gitmeden `validation_error` (çıkış 2) alır; 2000 satırı aşan dosyayı sunucu geri çevirir, hiçbir şey yazılmaz
  (`import_rows_invalid`, çıkış 2).
- `store products export`: `--on-sale` / `--no-on-sale`, `--featured` / `--no-featured` (gövdede `onSale`, `featured`).
- `extensions deliveries`: `--offset`; insan çıktısı toplamı ve sonraki ofseti yazar; `--json` API sayfasıdır
  (`{ data, total, limit, offset }`). `extensions get` olay gönderen uzantıda teslim komutunu gösterir; bağlı olmayan
  uzantıda `extensions action` 409 `extension_not_connected`'ta `recovery` bağlama komutudur.
- `store setup`: yanıtın `key:publishable`'ı (kurulum yayınlanabilir veri anahtarını eksikse açar) insan çıktısında
  okunur adla yazılır; sonraki adım ödeme bağlamanın kişinin işi olduğunu söyler.
- `--line` / `--restock` yardımı ve örnekleri gerçek satır kimliklerini kullanır (`l1`, `l2`, …).
- `extensions get`: `manageable: false` (salt okunur anahtar ya da ajan profili) `Manage` satırında yazılır, ayar ve
  teslim ipuçları gösterilmez; `ls` durumun yanına `(read only)` ekler; `--json` alanı olduğu gibi verir. Bağlama,
  ayırma, iş ve teslim uçlarındaki 403 (`team_suspended` hariç) tam girişi söyler; `recovery`:
  `perafly login --access full`, yinelenecek komut iletidedir (`connect`'in ayarları iletiye yazılmaz: ileti aynı
  komutu yinelemeyi söyler). `action … test` 429 `rate_limited`'ta sınırı ve `retryAfterSeconds`'tan bekleme süresini
  yazar.
- `store payments connect`, `payments disconnect` ve ödenmemiş siparişin `orders cancel`'ı: 409
  `store_payment_in_progress` ve 503 `store_payment_unavailable` neyin değişmediğini söyler (eski bağlantı yerinde kalır,
  sipariş iptal edilmez), `retryable: true`, `recovery` aynı komut. `orders refund` ve `orders cancel`'da 409
  `store_payments_not_configured` `recovery`'si `perafly store payments connect`. `payments disconnect` onay sorusu ödeme
  bekleyen siparişlerin iptal edildiğini söyler.
- Hata nesnesi: `store_payment_in_progress`, `store_importing` ve `store_conflict` `retryable: true`; sunucunun
  `variant` alanı (`store_stock_conflict`, `store_variant_in_use`) `details`'e geçer.
- `store orders get`: toplamda vergi (`taxMinor`, dahil ya da eklenen), `Tax country` satırı (`taxCountry` boş değilse),
  gönderi (`SHIPMENT`) ve iade (`REFUND`) tabloları.
- Site şablonları: kopyaya yalnız değişken adlarından üretilmiş bir `.env.example` girer (kopyalanan README'nin `cp
  .env.example .env.local` adımı için; kaynaktaki dosya okunmaz, CLI değer taşıyan satırı reddeder). Tek dosya ikili
  şablonları gömer (`npm run build:binary`); yükü olmayan derlemede `templates_unavailable` iletisi `npx perafly init
  --template <ad>` der.
- `@perafly/site` 0.3.0: ticaret modülü. `store.storefront()`, `store.products.list/get`, `store.categories()`,
  `store.quote()`, `store.setup()`; `store.admin` (özet, ürünler, stok, toplu işlem, içe/dışa aktarım, kategoriler,
  etiketler, indirimler, müşteriler, siparişler: gönderim, not, iptal, iade, dışa aktarım); `extensions` ve
  `assistant.connections/revoke`.
- `@perafly/site`: liste çağrıları `{ data, total, limit, offset }` döner; çok değerli süzgeçler dizi ya da virgüllü
  metin alır. İade ve ödenmiş siparişin iptali `Idempotency-Key` gönderir.
- `@perafly/site`: varyantlar. Sepet satırı `{ product, variant?, quantity }`, ürün ve varyantla anahtarlanır; sepet
  `perafly:cart:v2`'de durur, 0.2.0 sepeti (`perafly:cart`) bir kez taşınır. `useCart` aynı imzayla varyant ekler,
  değiştirir, siler.
- `@perafly/site`: `serverClient()` katalog okumalarını `perafly` ve `perafly:store` (`STORE_TAG`) etiketleriyle önbelleğe
  alır; mağazanın geri kalanı `no-store`.
- `@perafly/site`: izinler. `Grants.store` (ürün, sipariş, müşteri, indirim düzeyleri; ayarlar ve iade bayrakları),
  `canStore`, `canStoreSettings`, `canRefund`; `covers` mağaza bölümünü de karşılaştırır. Yardımcılar: `productUrl`,
  `variantFor`, `priceRange`.
- `@perafly/site` tür değişikliği: 0.2.0'ın `StoreOrder` türü artık `StoreOrderView`; `StoreOrder` panelin tam
  siparişidir. 0.2.0 çağrıları (checkout gövdesi, `store.order`, `settings`/`updateSettings` ile `shipping`, `fulfill`)
  çalışmaya devam eder.
- `@perafly/admin` 0.4.0 (eş bağımlılık `@perafly/site` >=0.3.0): panelin yerleşik **Mağaza** bölümü. Mağaza ana sayfası
  (kurulum, kurulum listesi, satış ve iş sayıları); ürünler (tür sekmeleri, arama, süzgeç paneli, sıralama, sütun
  seçici, satır içi fiyat ve stok, toplu işlem, sayfalar), tam ekran ürün düzenleyici (görseller, en çok üç seçenek ve
  varyant tablosu, düzen, vergi, satış araçları, SEO önizlemesi, ürün alanları), stok paneli, CSV içe aktarma (önce
  deneme) ve dışa aktarma, kategori ağacı; siparişler (sekmeler, süzgeçler, tarih aralığı, ilgi isteyenler, dışa
  aktarma) ve sipariş sayfası (kısmi gönderim, iptal, iade, zaman çizelgesi, iç not); müşteriler; indirimler; satış
  araçları.
- `@perafly/admin`: Ayarlar → Mağaza sekiz sayfaya ayrıldı (genel, ödemeler, ödeme adımı, gönderim ve gel-al, vergiler,
  sepet, düşük stok, ürün alanları). Yeni Ayarlar → Uzantılar (katalog, uzantının sayfası, ayar formu, işlemler, son
  teslimler; imza sırrı bir kez gösterilir) ve Ayarlar → Asistan (sitenin MCP adresi, bağlı asistanlar).
- `@perafly/admin`: mağaza erişimi koleksiyon adlarından değil rolün `grants.store` izinlerinden gelir; rol
  düzenleyicisinde "Mağaza" bölümü (dört düzey, ayar ve iade). Yapamayacağı işlem role gösterilmez; izni API denetler.
  Mağaza kurulunca ilk mağazanın koleksiyonları İçerik'te görünmez. Her mağaza hata kodunun Türkçe ve İngilizce cümlesi
  var; API'nin alan yolu formdaki girdiye eşlenir.
- `@perafly/admin`: 27 yeni rota. Var olan site yükseltmede `npx @perafly/admin routes` ve `npx @perafly/admin doctor`
  çalıştırır (`docs/store.md` §5). Kullanılmayan `saveStoreSettings` ve `fulfillOrder`
  eylemleri ile `panel/store/ShipOrder.tsx` kaldırıldı (0.3.0'ın "Kargoya ver" düğmesi; gönderim artık sipariş
  sayfasındadır).
- Örnekler: `examples/shop-site` (yeni; katalog, ürün sayfası ve varyant seçimi, sepet, ödeme, teşekkür sayfası, panel)
  `@perafly/admin` 0.4.0 ve `@perafly/site` 0.3.0 ister; `examples/content-site` aynı sürümlere ve 0.4.0'ın rotalarına
  geçti.
- Tarayıcı denemesinin düzeltmeleri (yayından önce; `packages/admin/docs/architecture.md` §7). `@perafly/admin`: mağaza
  liste sayfalarının 500 vermesi (sunucu bileşeni istemci dosyasının düz işlevini çağırıyordu; kural artık
  `bin/boundary.test.mjs` testinde), panelin arayüz takımının sitenin kendi CSS'ine ve stil dosyalarının sırasına karşı
  sağlamlaştırılması (durum çipleri, anahtarlar, çok satırlı alanlar, etiket girdisi, tablo katmanları), açılır menülerin
  yerleşimi ve kapanması (`DropDismiss`), kapanmış ve iade edilmiş siparişin çipleri (`orderChips`), salt okunur rolde
  varyant alanları. `@perafly/site`: `connectStudio` selam iletisini yalnız izinli ya da adsız üst pencereye yollar.
  `examples/shop-site`: sepet, ödeme ve sipariş sayfalarının yerleşimi, telefon menüsü, ödemeden vazgeçip dönen
  müşterinin yarım kalan siparişi.
- Yeni: `perafly data apply [dosya] --no-hooks` dosyadaki her `hook`'u dışarıda bırakır: yeni koleksiyon kancasız
  açılır, var olan koleksiyonun kancası kalır (değişiklik kancası plana bağlıdır, ücretsiz planda yoktur). `--json`
  sonucuna `hooksSkipped` eklendi (`{ project, created, updated, untouched, hooksSkipped, dryRun }`; her zaman var,
  bayraksız `[]`); insan çıktısı dışarıda bırakılan kancaları bir satırda yazar (`--dry-run`'da "Would leave out").
  Kancasız sitede değişiklik hemen değil, `@perafly/site/next`'in `serverClient()` önbelleği dolunca görünür (varsayılan
  60 saniye; bu varsayılan yeni değildir); sitede başka bir şey değişmez.
- `data apply`: bayraksız uygulamada kanca plan yüzünden reddedilirse (402 `plan_feature_unavailable`, `details.feature`
  `changeHooks`) kod, durum ve çıkış kodu (30) aynı kalır; ileti hangi planın kancayı içerdiğini (`details.upgradeTo`)
  ve `--no-hooks` ile yinelemeyi söyler. `recovery` koşulan komutun aynısıdır: `perafly data apply <dosya> --project
  <proje> --no-hooks`, `--cwd` verildiyse o da; boşluklu dosya yolu tek tırnak içinde, şema stdin'den geldiyse dosya
  yerine `<file>`. Plan yükselince bayraksız yineleme kancaları ekler.
- `publish`: insan özetinde `Project`'ten sonra `Access` satırı (özel ya da herkese açık; özelde `perafly share public`
  ipucu). `--json`'da `data.project` artık `{ id, name, teamId, urls, access }`; `access`
  `{ mode: "private" | "public" }` ya da API söylemediyse `null`.
- Belgeler: takımın yeni projesi, takımın varsayılan erişimi herkese açık değilse özeldir; `perafly share public` açar
  (onaylı, `--yes`), `perafly share` bugünkü erişimi gösterir. Mağazada alıcı özel siteyi de, ödemeden sonra döndüğü
  sayfayı da açamaz.
- `init --template`'in sonraki adımları (sıra README §2.12'de): `publish`'ten sonra `perafly share public`, mağazada
  `perafly store payments connect`, içerik şablonunda `perafly studio --preview-path /api/perafly/preview`, en son
  `perafly users invite <email> --role admin`. `data apply` adımı kancasız planda `--no-hooks` eklemeyi söyler.
  Şablonun dosyası klasörde varsa `template_files_exist`'in `recovery`'si boştur (üzerine yazmak kişinin kararıdır);
  ileti boş klasörü ya da `--force`'u söyler.
- `store summary`, liste altlıkları, dışa aktarma özeti, içe aktarma özeti ve indirimin kapsamı tek kayıtta tekil yazar:
  "1 order, TRY 548.00", "1–1 of 1 order", "Wrote 1 order to orders.csv."
- Önerilen komutlar. Mağaza ve uzantı komutlarının önerdiği komut (onay sorusunun ve yeniden denemenin `recovery`'si,
  403 iletisindeki komut) koşulan komutun bayraklarını taşır: `orders cancel` (`--reason`, `--no-restock`,
  `--no-notify`), `orders refund` (`--amount`, `--reason`, `--restock`, `--no-notify`), `extensions action …
  rotate-secret` (`--show-secret`), `extensions deliveries` (`--limit`, `--offset`). Belgeler: `recovery` yalnız komut
  taşır ya da `null`'dır, açıklama `message`'dadır; komutun bilemediği değer yer tutucuyla yazılır (`perafly link
  <project>`; README §4.1).
- Çıktı karartma OAuth belirteçlerini (`pfo_`, `pfr_`) ve sitenin asistan bağlantısının belirteçlerini (`pfm_`, `pfn_`)
  de kapsar; `pfm_` ve `pfn_` argümanda reddedilir (`validation_error`, çıkış 2).
- Onay isteyen komutların `confirmation_required` iletisi yeniden yazıldı: "<iş> needs confirmation. <sonucu>. Run again
  with --yes." (kod ve çıkış kodu aynı; ileti sözleşme değildir).
- Şablonların `npm run seed` betiği CLI hatasını bir cümleyle anlatır; koleksiyonlar henüz yoksa önce `perafly data
  apply content/schema.json` (gerekirse `--no-hooks`) çalıştırmayı söyler.

### Dağıtım

- macOS Intel ikilisi (`perafly-darwin-x64`) Node 22.24.0 gömer; öteki dört ikili Node 24'ü. Node 24.24.0'ın darwin-x64
  derlemesinde Mach-O başlığında NODE_SEA kesimini ekleyecek boş yer yok (112 bayt; gömme 152 ister): öyle derlenen
  ikili açılmıyor (`dyld: … unsupported thread-local, larger than 4GB`; nodejs/node#68460). 22.24.0 aynı güvenlik
  sürümünün (Aralık 2026) Node 22 karşılığıdır; 24.23.0 da çalışır ama o düzeltmeleri taşımaz. Yayın hattı bu hedefi
  tam sürüme sabitler (`release.yml`, ikili matrisindeki `node`; README §8.2); Node 24 bu hedefte yeniden çalışınca
  sabit kalkar. CLI'nin en düşük Node sürümü 22'dir: komutların davranışı değişmez, `doctor` ve User-Agent gömülü Node
  sürümünü gösterir.

## 0.10.2 — 12 Aralık 2026

### Değişenler

- `init`: klasörün `package.json`'ındaki çatı tanınır (Next.js, Nuxt, SvelteKit, Astro, Remix, Vite) ve `perafly.jsonc`'ye
  `"build": { "framework": "<çatı>" }` yazılır; çıktı klasörü yazılmaz, barındırıcı çatının varsayılanını kullanır.
  Tanınmayan klasörün şablonu derlemesiz statik çıktıdır; örnekteki `outputDirectory` yalnız statik dosya üreten derleme
  içindir. `--json` çıktısına `framework` eklendi (tanınmadıysa `null`).
- `publish`: sürüm hazır olup canlıya alınamadıysa (backend `docs/API.md` §14.2: işlem `failed`, `promote_failed`)
  satır nedeni gösterir: `Ready: … (not live: <barındırıcının iletisi>; run perafly promote vN)`. `--json` çıktısında
  `operation` bu durumda dolu döner (önceden yalnız 202'de doluydu).
- `studio`: parola sayfası ayarı boşken varsayılan artık panelin `/admin/set-password` sayfasıdır (backend §23.7); ekran ve
  `--set-password-path` yardımı bunu söyler. Davet ve sıfırlama bağlantıları Stüdyo'ya gitmez.
- Çıktı karartma mağaza siparişinin görüntüleme belirtecini (`pfv_`) de kapsar (backend §24.3).
- Yeni: `perafly store setup|settings|payments connect|payments disconnect|fulfill` (backend §24). Efespay anahtarı yalnız
  stdin'den okunur. Yerel MCP'de mağaza araçları: `setupStore`, `getStoreSettings`, `updateStoreSettings`, `fulfillStoreOrder`,
  `getSiteAnalytics`; anahtar bağlama ve sipariş uçları araç değildir.
- OpenAPI kopyası (`src/api/openapi.json`) backend'in güncel belgesine eşitlendi (122 işlem; 9 yeni: mağaza ve trafik özeti).
- Örnek tema (`examples/content-site`) kendi yönetim panelini bıraktı: `@perafly/admin` (yalnız panel, İngilizce arayüz) ve
  `@perafly/site` npm'den gelir. `npm run example:sync` ve örneğin içindeki SDK kopyası kalktı.
- Barındırıcının reddi artık 409 `hosting_rejected`'tir (backend §15.2): komut iletiyi gösterir ve sıfırdan farklı
  çıkar; yeniden denenecek hata sayılmaz. Ulaşılamazlık 503 `hosting_unavailable` olarak kalır.

## 0.10.1 — 10 Aralık 2026

### Değişenler

- `sftp ls`: bu Perafly SFTP sunmuyorsa (`connection: null`; backend `docs/API.md` §20.7) "SFTP is not offered on this
  Perafly" der ve dosyaları `storage put` ya da `storage sync` ile taşımayı önerir; plan uyarısı ve hesap açma ipucu
  yazılmaz. `--json` çıktısı sunucunun yanıtıdır (`connection: null`).
- `sftp add`: SFTP sunulmuyorsa sunucu 503 `sftp_not_configured` döner; komut iletisini gösterir ve sıfırdan farklı
  kodla çıkar.
- OpenAPI kopyası (`src/api/openapi.json`): `listSftpAccounts` yanıtında `connection` boş olabilir, `createSftpAccount`
  503 döndürebilir.

### Yayın

- `prepublishOnly`: `npm publish` önce derler. Elle yayında eski bir `dist/` paketlenmez (yayın hattı zaten derler).

## 0.10.0 — 8 Aralık 2026 (Faz 12)

npm'e elle yayımlandı (yayın hattından değil): kaynak doğrulaması (provenance) yoktur.

İçerik: sitelerin düzenlenebilir içeriği, taslak ve yayın, site kullanıcıları ve rolleri, Stüdyo (backend
`docs/API.md` §23). Komutlar §2.10'da.

### Komutlar

- `data apply [dosya|-]`: içerik şeması dosyasındaki (`{ "collections": [{ name, kind?, label?, drafts?, fields, rules?,
  hook? }] }` ya da aynı ögelerin dizisi) koleksiyonları projeye uygular (`listCollections`, `createCollection`,
  `updateCollection`). Olmayan oluşturulur, olan güncellenir, yalnız projede olana dokunulmaz (hiçbir şey silinmez).
  Yeni koleksiyonlar ilişki hedefleri önce gelecek sırada açılır; birbirini gösterenler önce alansız ve kancasız
  açılır, sonra alanları ve kancası yazılır. Dosyada da projede de olmayan ilişki hedefi, yinelenen ya da geçersiz ad
  ve alansız koleksiyon istek atılmadan `validation_error` (çıkış 2; `pointer` dosyadaki yeri gösterir). `--dry-run`
  yalnız okur. Yarıda kalırsa yapılanlar stderr'e uyarı olarak yazılır ve sunucunun hatası olduğu gibi döner; komut
  yinelenebilir. `--json`: `{ project, created, updated, untouched, dryRun }`.
- `data publish <koleksiyon> <kayıt>` (`publishRecord`), `data unpublish` (`unpublishRecord`, onaylı),
  `data revisions ls|get|restore` (`listRecordRevisions`, `getRecordRevision`, `restoreRecordRevision`; `restore`
  onaylıdır ve taslağa yazar, yayınlamaz). Tekil koleksiyonun kaydı `single` ile gösterilir.
- `data ls|get --draft` (sorguda `draft=true`: çalışma kopyası; taslaksız koleksiyonda hata değildir, kaydın tek hâli
  döner), `data add|update --publish` (sorguda `publish=true`: aynı istekte yayın). Taslaklı koleksiyonda kayıt listesine `STATUS` sütunu gelir (`_status`: Draft, Published,
  Published, unpublished changes); `_status` ve `_publishedAt` alan sütunu olmaz. Yazım sonucunda kaydın taslak mı
  kaldığı, canlıda mı olduğu söylenir.
- `data collections create|update --schema`: şemadan `kind`, `label` ve `drafts` da gönderilir (önceden yalnız
  `fields`, `rules`, `hook`). `data collections ls` tablosu `NAME, KIND, FIELDS, RECORDS, DRAFTS, RULES, HOOK`;
  `show` etiket, tür ve taslak durumunu, iç içe alan türlerinin (`object`, `list`, `blocks`) özetini gösterir.
- `users [ls]`, `users get|invite|update|rm|password-link` (`listSiteUsers`, `getSiteUser`, `createSiteUser`,
  `updateSiteUser`, `deleteSiteUser`, `createSitePasswordLink`). `<kullanıcı>` `usr_…` ya da e-postadır (e-posta
  listeden kimliğe çözülür). `invite <e-posta> --role <rol> [--name] [--locale en|tr]` parola göndermez: sunucu kişiye
  parola belirleme bağlantısını e-postayla yollar. `update --role|--name|--disable|--enable`; `rm` onaylıdır.
- `roles [ls]`, `roles show|create|update|rm` (`listSiteRoles`, `createSiteRole`, `updateSiteRole`,
  `deleteSiteRole`). İzinler `--content <koleksiyon|*>=<işler>` (yinelenir; `read`, `create`, `update`, `delete`,
  `publish`, ya da `all`, `none`, `inherit`), `--media none|read|write`, `--manage-users` / `--no-manage-users` ya da
  `--grants <dosya|->` (`{ content, media, users }`; bilinmeyen anahtar reddedilir). Sunucuya her zaman tam `grants`
  gider: `roles update` bayrakla çağrılınca rolün bugünkü izinlerini okuyup üstüne uygular. `rm` onaylıdır.
- `studio`: Stüdyo'nun adresini yazar (`getContentSettings`'in `studioUrl`'i), etkileşimli terminalde tarayıcıda
  açar. `--local [adres|port]` görsel düzenleme adresini bu bilgisayardaki siteyle kurar (yalnız geri döngü `http`;
  varsayılan `http://localhost:3000`). `--preview-path <yol|none>` ve `--set-password-path <yol|none>` içerik
  ayarlarını yazar (`updateContentSettings`). `--json`: `{ url, previewPath, setPasswordPath }`.
- Yerel MCP: `publishRecord`, `unpublishRecord`, `restoreRecordRevision`, `updateContentSettings` (`projects.write`);
  `listRecordRevisions`, `getRecordRevision`, `listSiteUsers`, `getSiteUser`, `listSiteRoles`, `getContentSettings`
  (`projects.read`) araç oldu. Site kullanıcısı ve rol yazımı, parola bağlantısı ve site oturumu uçları araç değildir;
  sınıflandırma barındırılan MCP'yle aynıdır (backend `app/mcp/hosted.ts`). `listRecords`/`getRecord` `draft`,
  `createRecord`/`updateRecord` `publish` girdisi alır.
- `src/api/openapi.json` backend'in güncel belgesine eşitlendi (113 işlem; 24 yeni). Site oturumu uçları (`siteLogin`,
  `siteLogout`, `getSiteSession`, `updateSiteSession`, `forgotSitePassword`, `setSitePassword`,
  `createPreviewSession`) gerekçesiyle komutsuzdur: onları sitenin kodu ve Stüdyo `@perafly/site` ile çağırır.

### Güvenlik

- Site kullanıcısının parola belirleme bağlantısı (`setPasswordUrl`, içinde `pfi_…`) tek kullanımlık kimlik
  bilgisidir: `users invite` ve `users password-link` onu varsayılan olarak hiçbir çıktıya yazmaz, `--json` verisine
  hiç koymaz. `--show-link` yalnız insan çıktısında bir kez yazar; `--json` ve ajan kipinde istek atılmadan
  `validation_error` (çıkış 2).
- Karartma: `pfu_` (site oturumu) ve `pfi_` belirteçleri ile `setPasswordUrl` alanı `--json` çıktısında, hata
  nesnesinde, `PERAFLY_DEBUG` loglarında, `perafly api` gövdesinde ve yerel MCP sonuçlarında karartılır. Bu
  belirteçleri taşıyan argüman komut çalışmadan reddedilir.

### Şema, paketler, örnek

- `schemas/content.json`: içerik şeması dosyasının JSON Şeması (`https://perafly.com/schemas/content.json`; taslak
  2020-12). 14 alan türü, türe özgü seçenekler, iç içe tanımlar; bilinmeyen anahtar reddedilir. Kopyası
  `perafly-frontend/public/schemas/`'tadır. Son sözü sunucu söyler (sınırlar: backend `app/src/data/schema.ts`).
- `packages/site`: `@perafly/site` (`0.1.0`, npm'de değil): sitelerin içerik istemcisi, site kullanıcısı girişi ve
  rolleri, Next.js yardımcıları (`serverClient`, `previewHandler`, `revalidateHandler`), görsel düzenleme
  (`editable`, `<PeraflyBridge />`), izin yardımcıları (`can`, `canMedia`, `canManageUsers` ve sunucunun "kimse
  kendinde olmayanı veremez" kuralının aynısı olan `covers`). Bağımlılığı yoktur; CLI paketine girmez.
- `examples/content-site`: örnek tema (Next.js App Router; uydurma bir mobilya atölyesinin sitesi). Açık site içeriği
  koleksiyonlardan okur: bloklardan kurulu ana sayfa, yazı listesi ve yazı sayfası, değişiklik kancasıyla tazelenen
  önbellek, taslak önizlemesi ve görsel düzenleme işaretleri. `/admin` altında sitenin kendi admin paneli vardır:
  site kullanıcısı girişi (oturum `HttpOnly` çerezde, API yalnız sunucudan çağrılır), parola belirleme ve sıfırlama,
  şemadan kurulan kayıt formu (taslak, yayın, yayından alma), kullanıcı daveti ve roller (izin tablosu). Panel proje
  anahtarı kullanmaz; her çağrı kişinin oturumuyla gider, sayfadaki denetimler yalnız neyin gösterileceğine karar verir.
  `content/schema.json` (`perafly data apply`) ve `content/seed.json` (`npm run seed`) örnek içeriği kurar.
- Örnek, paket npm'de olana dek derlenmiş kopyasını kendi klasöründe taşır (`vendor/perafly-site/`): `perafly publish`
  yalnız o klasörü yükler, derleme barındırıcıda yapılır. `npm run example:sync` paketi derleyip kopyayı ve kaynağın
  özetini (`SOURCE.json`) yeniler; `test/example.test.ts` kaynak değişip kopya yenilenmediyse düşer, ayrıca şemayı,
  örnek içeriği, `perafly.jsonc`'u ve panelin oturumu tarayıcıya taşımadığını denetler.
- Beceri (`skills/perafly`, `plugins/claude-code`): "Content and Studio" bölümü ve içerik hata kodları.
- Geliştirme bağımlılığı: `ajv` (şema testleri; `@modelcontextprotocol/sdk` ile zaten kuruluydu, artık açıkça yazılı).

### Sözleşme

- Eklenen komutlar, bayraklar ve `--json` alanları geriye uyumludur. Tek görünür değişiklik insan çıktısındadır:
  `data collections ls` tablosuna `KIND` ve `DRAFTS` sütunları eklendi (`--json` sunucunun nesnesidir, alan eklendi).
- Hata kodları sunucudan olduğu gibi gelir; yeni olanlar: `drafts_disabled`, `drafts_pending`, `collection_is_single`,
  `collection_kind_change`, `revision_not_found`, `role_exists`, `role_in_use`, `role_limit`, `role_not_found`,
  `role_system`, `user_exists`, `user_not_found`, `user_disabled`, `grant_exceeds_own`, `cannot_change_self`,
  `plan_limit_site_users`. CLI'ın kendi kodu yok; e-postası bulunamayan kullanıcıda sunucununkiyle aynı
  `user_not_found` (çıkış 20), adı bulunamayan rolde `role_not_found` kullanılır.

## 0.9.0 — yayımlanmadı (Faz 11)

### Komutlar

- `api <METHOD> <yol>`: açık API'ye ham istek, CLI'ın kimliği (takım anahtarı → klasörün hesapsız proje anahtarı →
  kimliksiz) ve API adresiyle. Yöntem `GET`, `POST`, `PUT`, `PATCH`, `DELETE`. Yol `/v1/…` ya da `/…` (önüne `/v1`
  eklenir), sorgu yolun içinde; mutlak adres, `//`, `\`, `.`/`..` parçası, `#` ve boşluk istek atılmadan reddedilir
  (`validation_error`, çıkış 2), sonuç ayrıca aynı köken ve `/v1` altı için denetlenir. `--data <json>`, `--data @dosya`
  (yayının dışlama kuralları geçerli: `.env*`, anahtarlar, `.perafly/` gönderilmez; sembolik bağ izlenmez) ya da
  `--data -` (stdin); `GET` gövde almaz. `DELETE` etkileşimli kipte sorar, değilse açık `--yes` ister. Çıktı yanıt
  gövdesidir (`{ data }` zarfı yok): güzel biçimli JSON, `--json` ile tek satır, JSON değilse metin. 2xx dışı yanıtta
  stdout boş kalır, hata nesnesi stderr'e (sunucunun ek problem alanları `details`'te), çıkış kodu durumdan.
  `-i, --include` durum ve başlıkları stderr'e yazar (`set-cookie`, `authorization` değeri yazılmaz). Gövde, başlık ve
  hata karartılır.
- `inspect <adres>`: `GET /v1/lookup?url=` (`lookupUrl`): tür (canlı, sürüm, dal önizlemesi, özel alan adı, depolama
  dosyası), proje adı ve kimliği, canlı sürüm, adresin gösterdiği sürüm, dal. 404 → "is not a Perafly project (or
  version) this sign-in can see" (çıkış 20); 400 → "Not a Perafly address" (çıkış 2). `--json` sunucunun nesnesi.
- `docs <sorgu...>`: `GET /v1/docs/search` (`searchDocs`), kimlik gönderilmez. `--lang en|tr` (varsayılan sistem dili,
  yoksa en), `--limit 1–20`. Sonuç başlık, bağlam, adres, kısa alıntı; `--json` liste. 503 `docs_unavailable` anlaşılır
  iletiyle (çıkış 1).
- `doctor`: Node.js (≥ 22), CLI sürümü ve kurulum türü, API erişimi ve süresi (kimliksiz `GET /v1/plans`), profil ve
  takım, kimlik deposu (anahtar zinciri, düz dosya ve `0600` izni; geniş izin uyarıdır, depo onu okurken daraltır),
  girişin geçerliliği (`GET /v1/me`), proje bağı (`GET /v1/projects/{id}`), `perafly.jsonc`, Git'te Perafly itme adresi
  ve kimlik yardımcısı (yardımcının gösterdiği program var mı), ajan istemcilerinde MCP yapılandırması, becerinin bu
  sürümle aynılığı ve `perafly`'ın PATH'te olup olmadığı. Her satır OK / WARN / FAIL ve öneri; `--json`
  `{ ok, summary, checks }`. FAIL varsa rapordan sonra `doctor_check_failed` (çıkış 1). Bozuk `config.json` ya da
  `.perafly/project.json`'da da rapor yazılır. Anahtarın değeri hiçbir çıktıya yazılmaz.
- `publish --access private|public`: yeni takım projesinin ilk erişimi (gövdede `access`). Klasör bağlıysa, `--project`
  verildiyse ya da hesapsız yayında istek atılmadan `validation_error`. 403 `access_change_forbidden` kodu ve çıkış
  kodu (10) korunarak yol gösteren iletiyle (özel yayınla, erişimi Perafly'dan değiştir; `recovery: perafly publish
  --access private`).
- `agent`: `--session <ags_…>` (tarifi var olan oturuma ileti olarak gönderir ve izler; tarif yoksa izler), `--new`
  (yeni oturum; varsayılan davranış), `--detach` (`--no-wait` ile aynı; ikisi de kalır), tarif `-` ise stdin'den.
  `--session` ile `--new`, `--project` ya da `--budget` birlikte verilemez (bütçe kuralı değişmedi). `say --no-wait`
  artık önceki olayları okumadan gönderir.
- Düzeltme: `agent --project` ve `agent ls --project` genel `--project` bayrağıyla çakıştığı için Commander değeri üst
  komuta veriyordu ve oturum projesiz açılıyordu; artık ikisine de bakılır.
- Yerel MCP: `lookupUrl` (`projects.read`), `searchDocs` ve `listPlans` (her kimliğe açık) araç oldu; izinler
  barındırılan MCP'yle aynı (backend `app/mcp/hosted.ts`). Sunucu yönergesine adres ve belge araması satırı eklendi.
- `src/api/openapi.json` backend'in güncel belgesine eşitlendi (`lookupUrl`, `searchDocs`, `listPlans`,
  `PublishRequest.access`, yeni hata yanıtları). `listVersionFiles` komutsuz kalır (gerekçe güncellendi).

### Dağıtım

- Tek dosya ikililer (Node SEA; içinde resmî Node 24 ve bütün bağımlılıklar): `perafly-darwin-arm64`,
  `perafly-darwin-x64`, `perafly-linux-x64`, `perafly-linux-arm64`, `perafly-windows-x64.exe` ve `SHA256SUMS`.
  `npm run build:binary` (geçerli platform, `dist-bin/`), `npm run checksums`, `npm run homebrew:formula`. Geliştirme
  bağımlılığı: `postject` (Node'un SEA belgesindeki gömme aracı; kurulu Node 24'te `--build-sea` yok).
- İkilide işletim sisteminin anahtar zinciri yoktur: kimlik `~/.perafly/credentials/` altında `0600` dosyadadır
  (`login` çıktısında `store: "plaintext"`); `PERAFLY_CREDENTIAL_STORE=keyring` `credential_keyring_unavailable` verir.
  Kimlik deposunun mantığı değişmedi: paketteki `@napi-rs/keyring` yüklenince hata veren taslaktır ve deponun "modül
  yok" yolu çalışır. Taslak olmasaydı SEA dinamik `import()`'u çalışma klasöründen (ya da derleme makinesinin yolundan)
  çözer, ikili oradaki `node_modules`'tan yerel kod yükleyip kimliği ona verirdi; pakette yerleşik olmayan bir yükleme
  kalırsa derleme düşer.
- İkilide `process.argv[1]` mutlak yola çevrilir (`src/binary.ts`): SEA'da ham `argv[0]`'dır (`perafly`) ve
  `git remote`'un kurduğu kimlik yardımcısı onu çalışma klasörüne göre çözerdi (`<depo>/perafly`). Artık PATH'te bu
  ikiliye giden girdi (Homebrew'un sürümden bağımsız bağı) ya da ikilinin kendi yolu yazılır. npm paketinde değişiklik
  yok.
- `setup agent` ikilide beceriyi derlemede gömülen kopyadan yazar.
- Kurulum betikleri: `packaging/install.sh` (macOS, Linux; POSIX sh) ve `packaging/install.ps1` (Windows). SHA-256
  özeti uymazsa kurmaz, sudo istemez, kabuk dosyalarına dokunmaz. `PERAFLY_VERSION`, `PERAFLY_INSTALL_DIR`,
  `PERAFLY_DOWNLOAD_BASE` (https; http yalnız localhost), `PERAFLY_REPOSITORY`: yalnız kurulum betiklerinin değişkenleri,
  CLI okumaz.
- Homebrew formülü şablonu `packaging/homebrew/perafly.rb`; depo ve tap adı `packaging/release.json`'da.
- İş akışları: `.github/workflows/ci.yml` (push ve PR: Node 22 ve 24'te typecheck, test, build; linux-x64 ikili duman
  testi; shellcheck) ve `.github/workflows/release.yml` (`v*` etiketi ya da elle, varsayılan dry run; beş platform
  ikilisi, `SHA256SUMS`, formül, taslak GitHub Release; npm yalnız etikette ve `--provenance` ile, `NPM_TOKEN` yoksa ya
  da paket `private` ise atlanır). Hiçbir şey kendiliğinden yayımlanmaz.

### Sözleşme

- Bozan değişiklik yok: `--json` biçimi, var olan hata kodları, çıkış kodları, CLI ortam değişkenleri ve
  `perafly.jsonc` aynı. Eklenenler: CLI kodu `doctor_check_failed` (çıkış 1); `api` çıktısı tanım gereği zarfsızdır
  (yanıt gövdesinin kendisi).

## 0.8.0 — yayımlanmadı (Faz 10)

### Komutlar

- `git` (ve `git status`): GitHub bağlantısı (depo, kurulum hesabı) ya da "Not connected", üretim dalı, otomatik canlı
  ve önizleme yayını, itme adresi, son 5 derleme (durum, dal, kısa işleme, ileti, sürüm, dal adresi); onay bekleyen
  çatal derlemesi varsa onay komutu. `--json` `{ git, builds }`.
- `git remote [--name perafly]`: depoda (değilse `not_a_git_repository`) projenin itme adresini (`push.url`) uzak olarak
  ekler ya da günceller; `origin`'e dokunmaz (`--name origin` reddedilir). Kimlik yardımcısını yalnız itme adresinin
  kökü için depo yapılandırmasına yazar (`credential.<köken>.helper`: önce boş değer, sonra `!<perafly> git
  credential`); o adresteki genel yardımcılar sıfırlanır, anahtar adrese ve git yapılandırmasına yazılmaz. İtme komutunu
  üretim dalıyla yazar (`git push perafly HEAD:main`). `--json` `{ remote, url }`.
- `git credential get|store|erase`: Git'in kimlik yardımcısı protokolü. `get` yalnız yapılandırılmış API'nin ana
  bilgisayarı ve onun `git.` kardeşi (`api.perafly.com` → `git.perafly.com`, https) için stdout'a tam iki satır yazar
  (`username=perafly`, `password=<pfa_…>`; anahtar `PERAFLY_TOKEN` ya da kayıtlı girişten). Anahtar yoksa çıktı yok,
  çıkış 0. `store` ve `erase` bir şey yapmaz. `PERAFLY_DEBUG` anahtarı yazmaz.
- `git set [--production-branch] [--auto-production on|off] [--auto-previews on|off] [--repository sahip/ad
  [--installation <kimlik>]]` (`--installation` tamsayı, yalnız `--repository` ile; istekten önce denetlenir),
  `git disconnect` (onay ister), `git builds [--status]`, `git approve <gbd_…>` (çatalın kodunun projenin ortam
  değişkenleriyle derleneceği uyarısı; her kipte onay ister, ajan kipinde yalnız açık `--yes`), `branches`.
- `publish`: CI'da (GitHub Actions, GitLab CI, Bitbucket, CircleCI) dal ve işleme kendiliğinden, `--branch <dal>` ve
  `--commit <sha>` her yerde; gövdeye `git: { branch, commit, message?, author? }` eklenir (yalnız takım yayınında, dal
  biliniyorsa; yazar e-postası gönderilmez; ileti ve yazar ortamda yoksa çekilmiş depodaki işlemeden). Sürümün dal
  adresi tamamlama yanıtındaki `version.git.branchUrl`'den yazılır; null ise (canlı ve üretim dalı) hiçbir şey yazılmaz,
  yerelde kurulmaz.
- `skills/perafly` (ve Claude Code eklentisindeki kopyası): Git araçları; depo bağlamak ve çatal derlemesini onaylamak
  kullanıcının işidir.
- Yerel MCP'de `getProjectGit`, `listGitBuilds`, `listProjectBranches` (`projects.read`); `setProjectGit`,
  `disconnectProjectGit`, `approveGitBuild` araç değildir (barındırılan MCP ile aynı).

### Sözleşme

- `publish --target` artık varsayılan değer taşımaz: verilmezse yine `live` gönderilir, ama dal bilindiğinde (CI ya da
  `--branch`) gönderilmez ve sunucu projenin dal kuralını uygular. CI'da dal bilgisi olan bir takım projesinde önceden
  canlıya giden üretim dışı dal artık önizlemeye gider; eski davranış için `--target live`. Üretim dalı ayarlanmamışsa
  `main`'dir: ana dalı başka adlı (`master`, `trunk`) projede `perafly git set --production-branch <dal>`.
- `publish --json`: dal bilgisiyle yayında `data.version.git` (`{ trigger, branch, commit, pullRequest, branchUrl }`) ve
  sunucu dal adresi verdiyse `data.branchUrl` eklenir (yalnız varsa).
- Yeni kodlar: `not_a_git_repository` (çıkış 2), `git_not_found`, `git_command_failed` (çıkış 1). Sunucu kodları
  (`git_build_not_awaiting` çıkış 30, `git_repository_not_found` ve `git_build_not_found` çıkış 20,
  `github_not_configured`) aynen taşınır.

## 0.7.0 — yayımlanmadı (Faz 9)

### Komutlar

- `data collections [ls]`, `data collections show <ad>`, `data collections create|update <ad> --schema <dosya|->`
  (`{ fields, rules?, hook? }` ya da alan dizisi; dosyadaki başka anahtar gönderilmez), `data collections rm <ad>`
  (koleksiyonu ve kayıtlarını siler; onay ister).
- `data ls <koleksiyon>`: `--filter alan=değer` → `filter[alan]`, `--filter alan:op=değer` → `filter[alan][op]` (`eq`,
  `ne`, `gt`, `gte`, `lt`, `lte`, `in`; tekrarlanabilir), `--sort`, `--limit`, `--cursor`. `data get`, `data add` ve
  `data update` (kayıt JSON'u `--file <dosya|->` ya da stdin'den), `data rm` (onay ister), `data export` (`--format
  csv|json`; `--out` dosyası 0600, yoksa stdout; `--json` ile `--out` gerekir), `data hooks` (son kanca teslimleri).
- `data keys`: yayınlanabilir anahtar (`pfp_`, sır değil; `--json`'da görünür), gizli anahtar ve kanca sırrı var mı.
  `--create-secret` (var olanı değiştirirken onay ister; `pfk_` yalnız insan çıktısında bir kez; `--json` ve ajan
  kipinde istek atılmadan reddedilir), `--rotate-publishable` ve `--revoke-secret` (onay ister).
- `env ls`, `env set <AD> [--plain]` (değer stdin'den ya da yankısız sorudan; komut argümanından asla: fazladan argüman
  ve `AD=değer` ağa gitmeden düşer; boşluk korunur, borudan gelende yalnız sondaki satır sonu atılır), `env rm <AD>`
  (onay ister). Değişiklik sonraki sürümde geçerlidir.
- `storage ls [önek]` (`--limit` 1–1000), `storage put <dosya> <yol>` (iki istek: yükleme adresi, sonra baytlar; 32 MB üstü akışla),
  `storage get <yol> [dosya|-]`, `storage mv <kaynak> <hedef> [--overwrite]`, `storage rm <yol|klasör/>` (onay ister),
  `storage sync <klasör> <önek> [--dry-run]` (eksik ya da boyutu farklı dosyaları yükler, silmez). Yerel dosyada yayının
  dışlama kuralları geçerlidir; sembolik bağ izlenmez.
- `sftp ls`, `sftp add <etiket> (--key <dosya.pub> | --password) [--readonly] [--folder <klasör>] [--ip <cidr>]…
  [--expires <ISO tarih>]` (yalnız `.pub` okunur; parola yalnız insan çıktısında bir kez, `--password` `--json` ve ajan
  kipinde istek atılmadan reddedilir; sunucu adı ve port oluşturma yanıtından), `sftp rm <sfa_…|etiket>` (onay ister).
- `skills/perafly` (ve Claude Code eklentisindeki kopyası): veri, depolama, ortam değişkenleri ve SFTP; ajanın yapamadığı
  işler kullanıcıya bırakılır.
- Yerel MCP'de veri ve depolama araçları (`listCollections`, `getCollection`, `createCollection`, `updateCollection`,
  `listRecords`, `getRecord`, `createRecord`, `updateRecord`, `deleteRecord`, `getDataKeys`, `listHookDeliveries`,
  `listEnvVars`, `listStorage`, `getStorageFile`, `moveStorage`, `deleteStorage`, `listSftpAccounts`); anahtar üretimi,
  ortam değişkeni yazma, SFTP hesabı, koleksiyon silme, dışa aktarma ve dosya baytı araç değildir (barındırılan MCP ile
  aynı). Kayıt gövdesi `body` nesnesi, `filter` nesnesi `filter[alan][op]` olarak gider.

### Sözleşme

- 402 plan hatalarında (`plan_limit_collections`, `plan_limit_records`, `plan_limit_storage`,
  `plan_limit_storage_file`, `plan_limit_sftp_accounts`, `plan_feature_unavailable`) sunucu `detail` vermediyse ileti
  sınırı ve önerilen planı söyler; hata nesnesinin `details`'ine `feature`, `used`, `upgradeTo` eklenir (çıkış 30).
- Yeni kod: `sftp_account_not_found` (çıkış 20).
- Bir kez gösterilen sır (`data keys --create-secret`, `sftp add --password`) `--json` ve ajan kipinde
  `validation_error` (çıkış 2) ile istek atılmadan reddedilir (`api-keys create` gibi).
- Argümanda sır denetimi genişledi: `pfa_`, `pfc_`, `pfs_`, `pfk_`, `pfw_`, `pfo_`, `pfr_`, `pfl_`, `pfh_` belirteci
  taşıyan argüman komut çalışmadan `validation_error` (çıkış 2) verir; yayınlanabilir anahtar (`pfp_`) sır değildir.

## 0.6.0 — yayımlanmadı (Faz 8)

### Komutlar

- `share`: erişim durumu (mod, bağlantı, parola, kişiler, bekleyen istekler). `share public` (onay ister; ajan kipi
  `--yes` sayılmaz), `share private`, `share link` (bağlantı yalnız insan çıktısında bir kez görünür; `--json`'da
  karartılır) ve `--revoke`, `share password` (stdin'den) ve `--clear`, `share add|rm <e-posta>`.
- `domains ls|add|check|rm`: özel alan adları; ekleyince kurulacak DNS kaydı ve gerekirse sahiplik TXT kaydı. `rm` onay
  ister.
- Yerel MCP'de `getProjectAccess` ve `listProjectDomains` araçları; erişim ve alan adı değiştiren işlemler araç değildir.

### Sözleşme

- Karartma `pfl_` (paylaşım bağlantısı) belirtecini de kapsar.

## 0.5.0 — yayımlanmadı (Faz 7)

### Komutlar

- `logs [access|runtime|build]`: projenin logları eskiden yeniye (`--level`, `--since 15m|2h|3d|ISO`, `--search`,
  `--version`, `--limit`); `-f, --follow` yeni satırları izler (`--follow-timeout`). `logs build` alt komutu değişmedi.
- `metrics`: trafik (istek, sayfa görüntüleme, ziyaretçi, bant genişliği, durumlar, önbellek, yollar, yönlendirenler)
  ve fonksiyon ölçümleri (çağrı, hata, süre yüzdelikleri, CPU, bellek); `--range 1h|24h|7d|30d`. Kod çalıştırmayan
  proje söylenir, ölçülmeyen değer "—".
- `top`: takımın projeleri trafiğe göre; `--watch`, `--interval`, `--count`.
- Yalnız takım anahtarıyla; hesapsız proje ölçülmez. Yerel MCP'de `listProjectLogs` (`logs.read`),
  `getProjectMetrics` ve `listProjectMetrics` (`usage.read`) araçları.

### Sözleşme

- `--json` ile `logs --follow` ve `top --watch` NDJSON yazar: her satır `{ "data": … }`.

## 0.4.0 — yayımlanmadı (Faz 6)

### Komutlar

- `agent "<tarif>"`: Perafly'ın yerleşik ajanını başlatır (`--project`, `--budget` dolar, `--no-wait`,
  `--wait-timeout`), ilerlemeyi izler, önizleme adresini ve canlıya alma yolunu yazar. Ajan canlıya alamaz.
- `agent ls`, `agent attach <ags>`, `agent say <ags> "<ileti>"`, `agent stop <ags>`, `agent budget <ags> <dolar>`,
  `agent allow|deny <ags> <olay>` (`deny --message`).
- Yalnız tam profilli girişle: ajan profili 403 (ajan kredisini başka bir ajan harcamaz). Yerel MCP'de ajan uçları araç
  değildir.

## 0.3.0 — yayımlanmadı (Faz 5)

### Komutlar

- `usage`: dönemin planı, kullanımı (ölçer satırlarıyla), aşımı, harcama sınırı, ajan kredisi ve yeni derlemelerin durup
  durmadığı. Yalnız okur; plan ve satın alma paneldedir. Yerel MCP'de `getUsage` aracı (`usage.read`).

### Sözleşme

- Yeni kodlar (HTTP 402, çıkış 30): `plan_limit_projects` (`limit`, `used`, `upgradeTo`, `readOnly`),
  `included_usage_exhausted`, `spend_limit_reached` (`periodEnd`). Sürüm boyutu aşımında (413) `upgradeTo`.

## 0.2.0 — yayımlanmadı (Faz 4)

### Komutlar

- Onaylar: ajan profilli girişte `publish` (canlının üzerine), `promote` ve `rollback` bir takım arkadaşının onayını
  bekler (`--wait`, varsayılan); `--no-wait` `approval_required` (çıkış 2) ve `recovery: perafly operations resume exe_…`
  verir. `operations resume <exe_…>` kararı bekler ve sonucu yazar. Ret `approval_declined` (çıkış 10), süre dolumu
  `approval_expired` (çıkış 20).
- `login --handoff`: devir bağlantısı stdin'den; projeye bağlı ajan anahtarı bu klasörün `.perafly/state.json`'una
  (0600) yazılır, klasör projeye bağlanır.
- `api-keys ls|create|revoke` (yalnız tam profil). Sır etkileşimli terminalde bir kez gösterilir, değilse yalnız
  `--out` dosyasına (0600) yazılır; `--json`'da yoktur.
- `mcp` (yerel MCP, stdio; `--workspace-root`), `mcp proxy` (barındırılan MCP'ye köprü; `--endpoint`), `mcp install`,
  `setup agent` (`--agent claude-code|cursor|codex|auto|all`, `--local|--remote|--oauth`, `--scope`, `--skip-mcp`,
  `--skip-skill`, `--force`, `--dry-run`).
- `skills/perafly/SKILL.md` ve `plugins/claude-code`, `plugins/cursor`, `plugins/codex` pakete girer.

### Sözleşme

- Yeni kodlar: `approval_required`, `approval_pending`, `approval_declined`, `approval_expired`, `path_outside_workspace`.
- Yeni ortam değişkenleri: `PERAFLY_MCP_URL`, `PERAFLY_MCP_WORKSPACE_ROOT`.
- MCP araç adları OpenAPI işlem adlarıdır; ek araçlar `publish`, `operation_status`, `resume_execution`.

## 0.1.0 — yayımlanmadı (Faz 3)

İlk sürüm. npm'e henüz yayımlanmadı (DEVELOPMENT_STEPS 3.9 kullanıcı onayı bekler).

### Komutlar

- Kimlik: `login` (RFC 8628 cihaz akışı, `--access full|agent|read`, `--token-stdin`, `--no-browser`), `logout`,
  `whoami`, `teams ls`, `profiles`, `switch`.
- Klasör: `init` (`--create`), `link`, `unlink`, `status` (çıplak `perafly`), `open` (`--version`).
- Yayın: `publish [DIR]` — klasör, tek HTML dosyası, `.zip` / `.tar.gz`; `--name`, `-m`, `--target live|preview`,
  `--publish-mode snapshot|additive`, `--prebuilt`, `--dry-run`, `--no-wait`, `--wait-timeout`. Hesapsız yayın:
  proje anahtarı yüklemeden önce `.perafly/state.json`'a (0600, `.gitignore`'a eklenir) yazılır.
- Sürümler ve projeler: `versions ls|get|rm`, `promote`, `rollback`, `operations get|wait`,
  `projects ls|get|create|update|rm|claim` (`--keep-publishing`), `logs build`.

### Sözleşme

- `--json`: başarı stdout'ta `{ "data": … }` (liste `{ data, pagination }`), hata stderr'de `{ "error": { code, message,
  status, type, title, retryable, recovery, requestId, suggestions, pointer } }`; anahtar, imzalı adres, cihaz kodu ve
  sahiplenme bağlantısı karartılır. `publish --json` `data.claim`'i anahtarsız verir (`expiresAt`, `claimDeadline`,
  `command`).
- Çıkış kodları: 0, 1, 2 (doğrulama, onay eksik), 10 (kimlik, 401/403), 20 (404/410), 30 (409/402), 40 (ağ, 429),
  50 (bekleme süresi), 130 (iptal).
- CLI'ın kendi kodları: `auth_required`, `credential_expired`, `credential_keyring_unavailable`,
  `confirmation_required`, `no_project_selected`, `no_team_selected`, `validation_error`, `handoff_link_in_argv`,
  `network_error`, `wait_timeout`, `invalid_response`, `state_write_failed`, `cancelled`.
- Ortam değişkenleri: `PERAFLY_TOKEN`, `PERAFLY_CLAIM_TOKEN`, `PERAFLY_API_URL`, `PERAFLY_PROJECT`, `PERAFLY_PROFILE`,
  `PERAFLY_YES`, `PERAFLY_AGENT`, `PERAFLY_AGENT_ALLOW_DESTRUCTIVE`, `PERAFLY_NON_INTERACTIVE`, `PERAFLY_HOME`,
  `PERAFLY_CREDENTIAL_STORE`, `PERAFLY_DEBUG`, `CI`, `NO_COLOR`, `FORCE_COLOR`.
- `perafly.jsonc` şeması: `$schema`, `build`, `redirects`, `rewrites`, `headers`, `crons`, `access`.
- `--version` yalnız tek başına verildiğinde sürümü yazar; alt komutlarda `--version <sürüm>` sürüm seçer.
