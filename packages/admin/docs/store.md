# Mağaza

Bir sitenin satış yapması: ürünler ve varyantlar, kategoriler, stok, sepet, ödeme, siparişler, müşteriler, indirimler,
uzantılar. Platform tarafı backend `docs/API.md` §24 (mağaza), §25 (uzantılar) ve §26'dadır (site asistanı); bu belge
panelin (`@perafly/admin` 0.4.0) ve sitenin (`@perafly/site` 0.3.0) tarafını anlatır.

Ödemeyi site sahibi kendi Efespay hesabıyla alır; para Perafly'a uğramaz. Ürün, sipariş, indirim, müşteri ve kategori
0.4.0'dan beri veri koleksiyonu değildir: her birinin kendi kaynağı ve kimliği vardır (`prd_`, `var_`, `cat_`, `dsc_`,
`cus_`, `ord_`). Fiyat, indirim, kargo ve vergi sunucuda hesaplanır; sepet tarayıcıda yalnız ürün, varyant ve adet tutar.
Tutarlar her yerde tamsayı küçük birimdir (`4990` = 49,90 ₺); vergi oranları baz puandır (`2000` = %20).

## 1. Kurulum (bir kez)

Panelden: **Mağaza** → "Mağazayı kur" (yalnız mağaza ayarı izni olan rolde görünür). Ya da komut satırından:

```bash
perafly store setup                                          # ayarlar, "store-manager" rolü, vitrinin veri anahtarı
printf %s "$EFESPAY_KEY" | perafly store payments connect    # site sahibinin gizli anahtarı (stdin'den)
```

- Kurulum koleksiyon açmaz: mağazanın ayarlarını ve `store-manager` rolünü kurar (ürün, sipariş, indirim yazma; müşteri
  okuma; ayar ve iade yok) ve vitrinin okuduğu yayınlanabilir veri anahtarını (`pfp_…`) açar. Tekrarı zararsızdır: var
  olanı yeniden açmaz, eksik olanı ekler.
- Ödeme anahtarını yalnız takım kimliği bağlar (Perafly hesabıyla oturum açmış takım üyesi); sitenin yönetim paneli
  anahtarı hiç görmez, sormaz. İki yol vardır: Perafly panelinde projenin sayfası → "Mağaza" sekmesi, ya da
  `perafly store payments connect` (anahtar standart girdiden okunur). Test anahtarıyla başlayın.
- İlk mağazası (koleksiyonlarla kurulmuş, 0.3.0) olan proje bir kez sunucuda aktarılır; aktarım sürerken ekranlar
  "mağaza aktarılıyor" der ve biraz sonra yeniden dener (`store_importing`). Aktarılan sipariş `rec_…` kimliğini korur.
  Mağaza kurulunca eski koleksiyonlar İçerik'te görünmez.

## 2. Panelin ekranları

Kenar çubuğunda yerleşik bir **Mağaza** satırı vardır; alt satırlar rolün izniyle görünür. Sitenin tarifi (`NAV`,
`VIEWS`) mağaza için bir şey yazmaz.

| Ekran | Adres | Ne yapar |
| --- | --- | --- |
| Mağaza ana sayfası | `/admin/store` | Kurulmamışsa "Mağazayı kur"; kuruluysa kurulum listesi, bugünkü ve son 30 günlük satış, gönderilecek, ödeme bekleyen ve ilgi isteyen siparişler, azalan ve tükenen stok, etkin indirimler, müşteri sayısı. Her sayı ilgili listenin süzülmüş hâline götürür. |
| Ürünler | `/admin/store/products` | Tür sekmeleri (Tümü, Fiziksel, Hizmet) ve sayıları; arama; süzgeç paneli (görünürlük, stok, kategori, etiket, indirimde, öne çıkan); sıralama; sütun seçici (çerezde); seçeneksiz üründe satır içi fiyat ve stok; satır menüsü (düzenle, önizle, çoğalt, gizle/yayınla, sil); toplu işlem (yayınla, gizle, öne çıkar, etiket ve kategori ekle/çıkar, seçilenleri dışa aktar, sil); sayfalar. |
| Ürün düzenleyici | `/admin/store/products/new`, `/admin/store/products/[product]` | Tam ekran: ayrıntılar, görseller, fiyat ve stok, en çok üç seçenek ve varyant tablosu, gönderim (ağırlık; seçeneksiz üründe uzunluk, genişlik, yükseklik: cm yazılır, mm gider), düzen (görünürlük ve planlı yayın, kategori, etiket), vergi, satış araçları (öne çıkan, adet sınırı, ilgili ürünler), pazarlama (arama sonucu önizlemesi, adres, SEO), ürün alanları. Kaydet değişiklik olana dek kapalıdır. |
| Stok | düzenleyicide `?stock=<varyant>` | Ekle/çıkar, değer yaz (`expected` ile), takibi bırak ya da başlat, not. Ürünü kaydetmek stoğa hiç dokunmaz (yalnız ilk stok oluştururken gider); stok yalnız `adjustStoreStock` ile değişir. Aynı anda değişmişse (`store_stock_conflict`) sayfa güncel değerle yenilenir. |
| İçe aktar | `/admin/store/products/import` | CSV seç, kip (ekle ya da güncelle / yalnız ekle), önce deneme (`dryRun`: sayılar ve satır satır hatalar), sonra onay. Biçim dışa aktarmanın biçimidir. |
| Kategoriler | `/admin/store/categories` | Üç düzeye kadar ağaç, ürün sayıları, kardeşler arasında taşıma, alt kategori, yan panelde ekle ve düzenle (ad, adres, üst kategori, açıklama, görsel, SEO). |
| Siparişler | `/admin/store/orders` | Sekmeler (tümü, gönderilecek, gönderilen, iptal, ödeme bekleyen, yarım kalan); arama; süzgeçler (ödeme, gönderim, teslimat yöntemi); tarih aralığı; ilgi isteyenler (`?attention=true`); müşteriye göre (`?customer=`); sıralama; CSV dışa aktarma. |
| Sipariş | `/admin/store/orders/[order]` | Ürünler, gönderimler, ödeme ve iadeler, müşteri, teslimat ve fatura adresi, müşterinin notu ve ek alanlar, zaman çizelgesi ve iç not. Yan panelde gönder (kısmi gönderim, kargo ve takip), iptal ve iade (tutar, stoğa dönecek adet, bildirim). |
| Müşteriler | `/admin/store/customers`, `/admin/store/customers/[customer]` | Arama, e-posta izni süzgeci, sıralama; müşterinin sayıları, düzenlenebilir bilgileri (ad, telefon, izin, etiket, not) ve son siparişleri. |
| İndirimler | `/admin/store/discounts`, `/new`, `/[discount]` | Sekmeler (etkin, planlı, etkin değil), arama, "nasıl uygulanır" süzgeci; düzenleyicide kod ya da kendiliğinden, yüzde (1–100 tamsayı), tutar ya da ücretsiz kargo, kapsam (sipariş, ürünler, kategoriler), en düşük ara toplam, kullanım sınırı, müşteri başına bir kez, tarihler. |
| Satış araçları | `/admin/store/selling-tools` | Başka yollarla satış (satış ve pazarlama uzantıları), vitrini yönetme (indirimler, öne çıkan ürünler, düşük stok uyarıları), satışları izleme (raporlama uzantıları, mağazayla çalışan otomasyonlar, bütün uzantılar). |
| Ayarlar → Mağaza | `/admin/settings/store` ve altı | İşletme bilgileri ve genel (para birimi, işletme, sipariş e-postası, sıradaki sipariş numarası, ürün ve kategori adres şablonları, dönüş yolları), ödemeler (salt okunur: bağlı mı, test ya da canlı, anahtarın son dört karakteri), ödeme adımı (en düşük tutar, bülten onayı, varsayılan ülke, politikalar, ek alanlar), gönderim (seçenekler: sabit, ağırlığa göre, ücretsiz; ülkeler; gel-al), vergiler (dahil ya da hariç, varsayılan ve ülke oranları, kargoya vergi), sepet, düşük stok uyarıları, ürün alanları. |
| Ayarlar → Uzantılar | `/admin/settings/extensions`, `/[extension]` | Katalog (sekmeler, arama), uzantının sayfası: özellikler, ayar formu (`settingsSchema`'dan), bağla/ayır, işlemler (dene, sırrı yenile), olay gönderen uzantıda (`hasDeliveries`) sayfalı son teslimler (`?page=`, `?size=`, toplamla). İmza sırrı (`hasSecret`) bir kez gösterilir. |
| Ayarlar → Asistan | `/admin/settings/assistant` | Site asistanını açma, sitenin MCP adresi ve üç adım, bağlı asistanlar ve bağlantıyı kesme. |

Ekranların hepsi JavaScript'siz de çalışır: listelerin durumu adrestedir (arama, süzgeç, sıra, sayfa), menüler
`<details>`, işlemler düz formdur, yan paneller adresle açılır. JavaScript isteyen üç yer: ürün görsellerinin sırası,
ilgili ürün ve indirim kapsamına ürün eklemek (arama), zengin metin açıklama. JavaScript'le yan panel odağı içinde
tutar (Tab tuzağı), kapanınca odağı açan öğeye döndürür ve Escape yalnız en üstteki katmanı kapatır.

Dışa aktarmalar (`/admin/store/products/export`, `/admin/store/orders/export`) oturumla çağıran `GET` uçlarıdır: API'nin
JSON içindeki CSV'sini dosya olarak verir; API reddederse listeye `?error=<kod>` ile döner.

Hatalar her mağaza kodu için Türkçe ve İngilizce cümleyle gösterilir (`panel/lib/errors.ts`); API'nin alan yolu
(`variants[2].priceMinor`, `lines[0].quantity`) formdaki girdiye eşlenir.

## 3. İzinler: kim neyi görür

Rolün `grants.store` bölümü (Ayarlar → Kullanıcılar ve izinler → rol: "Mağaza" bölümü):

```ts
store?: { products: Level; orders: Level; customers: Level; discounts: Level; settings: boolean; refunds: boolean }
type Level = "none" | "read" | "write"
```

Bölümü olmayan eski rol mağazada hiçbir şey görmez. Sistemin `admin` rolü her şeyi görür.

| İzin | Görünenler |
| --- | --- |
| Herhangi bir mağaza izni | Kenar çubuğunda Mağaza, mağaza ana sayfası, Satış araçları, Ayarlar'da Mağaza kategorisi (salt okunur) |
| `products: read` | Ürünler, ürün sayfaları, Kategoriler (salt okunur); ana sayfada stok sayıları |
| `products: write` | Ürün ekle, düzenle, çoğalt, sil, stok, toplu işlem, içe aktar, kategori düzenleme |
| `orders: read` | Siparişler ve sipariş sayfası; ana sayfada sipariş ve satış sayıları |
| `orders: write` | Gönder, iç not, ödenmemiş siparişi iptal |
| `orders: read` + `customers: read` | Siparişlerin dışa aktarması (planın `dataExport` özelliği de gerekir) |
| `customers: read` / `write` | Müşteriler; müşteriyi düzenleme |
| `discounts: read` / `write` | İndirimler; ekle, düzenle, sil |
| `settings` | Mağazayı kurma ve Ayarlar → Mağaza'da değiştirme |
| `refunds` | İade ve ödenmiş siparişin iptali (işlem anahtarıyla, `Idempotency-Key`) |
| Kullanıcıları yönetme (`users`) | Asistan uzantısını açma ve kapatma; bütün asistan bağlantıları |
| `users` + `settings` + uzantının gönderdiği verinin izni | Öteki uzantıları bağlama, ayarını değiştirme, ayırma, işlemleri ve teslimleri: değişiklik kancalarında `orders: read` ve `customers: read`, ürün akışında `products: read`, sipariş raporunda `orders: read` |
| Kişi oturumu (`user`, `team`; önizleme oturumu ve asistan bağlantısı değil) | Uzantıların kataloğunu ve durumunu okumak, kendi asistan bağlantıları |

Bir uzantıyı kimin yönetebildiğini API söyler (uzantının `manageable` alanı); panel rolü kendi hesaplamaz. Yönetemeyen
kişi uzantının sayfasında neyin eksik olduğunu okur: ayarları, son hatayı ve teslimleri API ona vermez. Neden: kancalar
sipariş ve müşteri verisini dış bir adrese, sipariş raporu satış toplamlarını bir e-posta adresine gönderir; yalnız
kullanıcıları yönetebilen bir rol, uzantı bağlayarak okuyamadığı veriyi dışarı çıkaramaz.

Panel yalnız oturumun yapamayacağını gizler; izni API denetler. Site asistanları, kendisini onaylayan kullanıcının
rolüyle çalışır ama kullanıcı ve rol, iade, ödenmiş iptal, mağaza ayarı, uzantı, dışa aktarma ve silme yapamaz.

## 4. Rotalar

0.4.0'da mağazanın rota dosyaları (`app/admin/…`, her biri paketteki gövdeyi yeniden dışa aktaran tek satır):

```
(panel)/store/page.tsx                         (sheet)/store/products/new/page.tsx
(panel)/store/products/page.tsx                (sheet)/store/products/[product]/page.tsx
(panel)/store/products/import/page.tsx         (sheet)/store/orders/[order]/page.tsx
(panel)/store/categories/page.tsx              (sheet)/store/customers/[customer]/page.tsx
(panel)/store/orders/page.tsx                  (sheet)/store/discounts/new/page.tsx
(panel)/store/customers/page.tsx               (sheet)/store/discounts/[discount]/page.tsx
(panel)/store/discounts/page.tsx               (sheet)/settings/store/{general,payments,checkout,shipping,
(panel)/store/selling-tools/page.tsx                    taxes,cart,low-stock,product-fields}/page.tsx
store/products/export/route.ts                 (sheet)/settings/extensions/page.tsx
store/orders/export/route.ts                   (sheet)/settings/extensions/[extension]/page.tsx
                                               (sheet)/settings/assistant/page.tsx
```

Tam liste paketin `routes.json`'ındadır.

## 5. Yükseltme (0.3.0 → 0.4.0)

```bash
npm install @perafly/admin@^0.4.0 @perafly/site@^0.3.0   # panel 0.4.0, SDK'nın 0.3.0'ını ister
npx @perafly/admin routes                                # eksik rota dosyalarını yazar (27 yeni)
npx @perafly/admin doctor                                # her şey yerinde mi
```

- Sitenin `site/config.ts`'inde mağaza koleksiyonlarına (`products`, `orders`, `discounts`, `customers`) ayrılmış `NAV`
  satırları ve `VIEWS` girdileri artık gereksizdir: mağaza kurulunca o koleksiyonlar İçerik'te görünmez. Silmek
  zorunlu değildir.
- Var olan rollere mağaza izni verilmelidir (rolün "Mağaza" bölümü); yoksa yalnız `admin` mağazayı görür.
- Sitenin kodu SDK 0.3.0'a geçer (§6): `StoreOrder` türü artık panelin tam siparişidir, teşekkür sayfasının türü
  `StoreOrderView`'dur. 0.2.0 çağrıları (eski ödeme gövdesi, `store.order`, `settings`/`updateSettings` ile `shipping`,
  `store.fulfill`) çalışmaya devam eder.

## 6. Sitenin tarafı

`@perafly/site` 0.3.0: vitrin (`store.storefront()`), katalog (`store.products.list/get`, `store.categories()`), sepet
fiyatı (`store.quote()`), ödeme (`store.checkout()`), teşekkür sayfası (`store.order()`), sepet (`createCart`, `useCart`;
satır `{ product, variant?, quantity }`) ve yardımcılar (`productUrl`, `variantFor`, `priceRange`). Ayrıntısı paketin
README'sinin §5a'sındadır; çalışan bir örnek `examples/shop-site`'tır (katalog, ürün sayfası ve varyant seçimi, sepet,
ödeme, teşekkür sayfası, panel).

Kısaca:

- Katalog okumaları `serverClient()` ile önbelleğe girer (`perafly`, `perafly:store` etiketleri, 60 saniye); stok ve
  fiyat değişikliği önbellekteki sayfaya bu süre içinde ulaşır. Sepet fiyatı ve ödeme her zaman canlı veriyi okur.
- Tarayıcıya yalnız yayınlanabilir anahtar (`pfp_…`) gider; gizli anahtar sunucuda kalır.
- Ödemeden önce `store.quote()` sepetin bugünkü fiyatını, satır sorunlarını, kargo seçeneklerini ve vergiyi verir;
  `store.checkout()`'a müşterinin gördüğü toplam (`expectedTotalMinor`) gönderilir, sunucunun toplamı farklıysa sipariş
  açılmaz (`store_price_changed`).
- Ödeme sayfası (`paymentUrl`) çerçevede açılmaz. Dönüşte `orderFromReturnUrl()` ve `store.order()` siparişi okur; ödeme
  olayı birkaç saniye sonra gelebilir, sayfa kısa aralıklarla yeniden okur.

## 7. Denetim listesi

- [ ] Mağaza kurulu; ana sayfadaki kurulum listesinin dört maddesi (ürün, ödeme, gönderim, politikalar) tamam.
- [ ] Ödemeler sayfası "bağlı" diyor; canlıya geçerken canlı anahtarla yeniden bağlandı.
- [ ] Teşekkür ve sepet sayfaları ayarlardaki yollarda (`successPath`, `cancelPath`); ürün ve kategori adres şablonları
      sitenin rotalarıyla aynı.
- [ ] Rollerin mağaza izinleri verildi; iade izni yalnız iade yapacak kişilerde.
- [ ] Test anahtarıyla bir sipariş verildi, ödendi, gönderildi; müşteri iki e-posta aldı. Bir iade denendi ve onaylandı.
