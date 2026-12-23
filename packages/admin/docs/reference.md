# Başvuru panel: yapı, kalıplar ve ölçüler

Yönetim panelinin genel yapısı, yerleşimi ve davranışı başvuru aldığımız site kurucusunun paneliyle birebirdir. Bu
belge o panelin 10 Aralık 2026'da tarayıcıda yapılan incelemesidir (1512 × 764 pencere; ölçüler
`getBoundingClientRect` ve hesaplanmış stillerden). Adlar, simge çizimleri, metinler ve kod **bizimdir**: başvuru
ürünün adı, logosu, simgeleri, metinleri ve kodu kopyalanmaz. Arayüz dili Türkçedir; site `ADMIN.lang: "en"` ile İngilizce seçebilir.

Ortak dil: zemin `#fff`; birincil yazı `rgb(14,14,14)`; ikincil yazı `rgb(102,102,102)`; gövde yazısı
`rgb(62,62,62)`; çizgi `rgb(231,231,231)`; dolgu gri `rgb(242,242,242)`; köşe 6 px. Birincil düğme siyah zemin beyaz
yazı; ikincil düğme 1 px çerçeve; küçük düğmeler BÜYÜK HARF, 12 px, kalınlık 500, harf aralığı 0,5 px, 36 px boy.
Bunların hepsi düzenleyici kabuğunun arayüz takımında vardır (`editor/shell/ui.tsx`, `ui.css`).

## 1. Bilgi mimarisi

| Başvuruda | Alt ögeleri | Bizde | Durum |
| --- | --- | --- | --- |
| Home | | **Ana sayfa** `/admin` | Bu turda |
| Website | Pages, Styles, Assets, SEO | **Web sitesi** `/admin/website` ▸ Sayfalar, Stiller, Dosyalar, SEO | Bu turda |
| Products & Services | Products, Orders, Discounts, Selling Tools | Yerleşik **Mağaza** `/admin/store` (genel bakış) ▸ Ürünler (kategoriler ve içe aktarma bu ögenin altında), Siparişler, Müşteriler, İndirimler, Satış araçları; rolün mağaza izni yoksa bölüm görünmez, her alt öge kendi iznine bağlıdır (§14) | Bitti (0.4.0); başvurunun dört alt ögesi var, Müşteriler bizde ek |
| Content & Memberships | Orders, Products, Discounts | Sitenin tarif ettiği bölüm ya da varsayılan **İçerik** | Bu turda |
| Scheduling, Donations, Invoicing & Pay Links | | Yok (platformda karşılığı yok) | Kapsam dışı |
| Campaigns ▸ Automations, SMS | | Yok | Kapsam dışı |
| Contacts | | Sitenin tarif ettiği bölüm: "Talepler" (gelen kutusu) | Bu turda |
| Analytics ▸ Traffic, Engagement, Sales | | **Ölçüm** `/admin/analytics`: trafik (rol `analytics` iznini taşımalı) | Bitti (0.3.0); Engagement ve Sales yok: platform yalnız trafiği ölçer |
| Finance ▸ Orders, Payments, Payouts, Balance | | Yok: para sitenin kendi Efespay hesabındadır; siparişin ödemesi ve iadeleri sipariş sayfasının ödeme kartında (`/admin/store/orders/[order]`) | Kapsam dışı |
| Arama (üstte) | | Arama penceresi, "/" kısayolu | Bu turda |
| Bildirimler (üstte) | Unread / All | Bildirimler: bekleyen kayıtlar | Bu turda |
| Hesap (altta) | ayrı hesap sitesine gider | Hesap menüsü: ad, rol, Hesabım, Çıkış | Bu turda |
| Help (altta) | yardım merkezini yeni sekmede açar | Yardım: kısayollar | Bu turda |
| Customize Sidebar (altta) | isteğe bağlı bölümleri aç/kapa | Yok: bölümleri sitenin kodu belirler | Kapsam dışı |
| Settings (altta) | 11 kategori | **Ayarlar** `/admin/settings` | Bu turda |

Ayarlar kategorileri başvuruda: Website (Site Availability, Languages, Regional, Cookies, Favicon, Social Links,
Social Sharing, Import & Export, Blog Preferences, Crawlers, Image Settings…), Domains & Email, Customer
Notifications (kendi alt gezinmesi ve e-posta önizlemesi), Selling (Business Information, Payments, Customer
Accounts, Cart, Checkout, Taxes, Shipping…), Brand, Marketing, Extensions (pazar yeri: kategoriler, süzgeç, kartlar),
Third Party Tools, Permissions & Ownership, Billing, Developer Tools (API Keys, URL Mappings, SSL…). Bizde beş kategori
(`next/settings/layout.tsx`): **Web sitesi** (tekil koleksiyonlar, site durumu), **Mağaza** (rolün mağazada herhangi
bir izni varsa; "Mağaza ayarları" `/admin/settings/store` ve sekiz sayfası: İşletme bilgileri, Ödemeler, Ödeme adımı,
Gönderim, Vergiler, Sepet, Düşük stok uyarıları, Ürün alanları; ödeme bağlantısının durumu salt okunur, anahtarı takım
Perafly'dan bağlar), **Uzantılar** (uzantıların kataloğu ve Yapay zekâ asistanı), **Kullanıcılar ve izinler** (yalnız
kullanıcıları ve rolleri yönetebilene), **Hesabım**.

## 2. Kabuk

- Sol kenar çubuğu 256 px, beyaz, sağında 1 px çizgi. Marka işareti 22 × 22, x=33, y=37. Sağında iki simge düğmesi,
  36 × 36: Ara x=139, Bildirimler x=186; y=30.
- Gezinme bağlantıları 189 × 22, x=33; ilki y=123; satır aralığı 34 px; 16/22 px, kalınlık 500. Etkin öge
  `rgb(14,14,14)` ve altı çizili; ötekiler `rgb(102,102,102)`.
- İki grup: ikinci grubun ilk ögesi öncekinden 56 px aşağıdadır (gruplar arası 22 px ek boşluk).
- Etkin bölüm açılır: alt ögeler x=43, 179 × 22, aynı 34 px aralık, 14 px yazı; etkin alt öge altı çizili, bölümün adı
  koyu kalır.
- Alt satır: hesap dairesi ≈ 38 px (x≈30), sağında üç simge düğmesi 36 × 36 (x≈117, 155, 193).
- "Sayfalar" kenar çubuğunun yerine 342 px'lik paneli getirir ("‹ Web sitesi" geri bağlantısıyla): hazır
  (`editor/pages/PagesScreen.tsx`).

## 3. Ana sayfa

- H1 28/32 px, kalınlık 500, harf aralığı −0,56 px; x=289, y=33: "Hoş geldiniz, ‹ad›". Sağ üstte iki düğme:
  çerçeveli ikincil ve siyah birincil (büyük harf).
- H2 20/20 px, kalınlık 500, y=121: "Başlarken".
- Sol sütun (289–969): açık gri zeminli (`rgb(249,249,249)`), köşeli bir kapta açılır kapanır yapılacaklar grupları.
  Grup başlığı: ok, ad (16 px, 500), sağda "1 / 8" sayacı ve 72 px ilerleme çubuğu. İçinde beyaz bir kart; satırlar
  67 px: daire (tamamsa dolu onay) + ad (14 px), aralarında çizgi. İsteğe bağlı ikinci satır: küçük gri açıklama.
- Sağ sütun (1003–1478): site kartı. Üstte sitenin önizleme küçük resmi (475 × 267) ve sağ altında görünürlük rozeti;
  altında site adı (22 px, 500), alan adı bağlantısı ve boydan boya iki çerçeveli, simgeli düğme (44 px).
- Altında yatay kaydırılan kart şeritleri ve tanıtım bantları (bizde: bekleyen işler ve kısa yollar).
- "Ana sayfayı özelleştir": sağ üstte düğmenin altında 360 px'lik yüzen panel, aç/kapa satırları (bizde yok).

## 4. Web sitesi

- Kenar çubuğu durur, bölüm açıktır. İçerik: sitenin önizlemesi ve üstünde 55 px'lik çubuk: solda siyah "Düzenle"
  düğmesi; ortada sayfanın adı (13 px, 600) ve altında "Sayfa · Yayında" (12 px gri); sağda cihaz seçici (masaüstü /
  telefon), stiller (fırça) ve önizleme (oynat).

## 5. Bölüm açılış sayfası

- H1; sağ üstte dişli simge düğmesi ve siyah "Oluştur ⌄" düğmesi (açılır menü: oluşturulabilecek türler).
- Tanıtım bandı: x=289, y=102, 1190 × 280, köşe 6 px, koyu görsel; içinde 28/32 px beyaz başlık (iç boşluk 22 px) ve
  altta "… için" etiketiyle hap biçiminde rozetler (28 px boy, köşe 14, zemin beyaz %20, 12 px).
- Soru başlığı 22/28 px, 500, y=421. Altında üç sütun seçenek kartı (≈ 374 px, aralık ≈ 33 px, 1 px çerçeve): ad
  16/22 px 500, açıklama 14 px gri; kartın alt yarısı gri bir örnek alanı.
- Altında "Kısa yollar" ve "Yardım" bağlantı listeleri.

## 6. Liste sayfası

- H1 28 px, x=289, y=33. İsteğe bağlı açıklama satırı: 12/16 px gri, y≈76 (içinde altı çizili bağlantı olabilir).
- Sağ üstte çerçeveli ikincil düğme ve siyah birincil düğme (14 px, 500; 36 px boy).
- Sekmeler (varsa): y≈105 (açıklama varsa ≈136); 14 px, 500; etkin sekme siyah ve altında 2 px çizgi, ötekiler gri;
  sekmeler arası ≈ 16 px; altında boydan boya 1 px çizgi.
- Araç çubuğu 44 px (sekmelerin altında ≈ 18 px boşlukla; sekme yoksa y=109): solda arama simgesi ve boydan boya
  giriş (14/22 px), üstünde ve altında 1 px çizgi; sağda simgeli "Filtre" ve "Sırala" (14 px, 500), aralarında dikey
  çizgi.
- Boş durum, ortalanmış: başlık 16 px, 600, gri; metin 14 px, gri; isteğe bağlı gri dolgulu düğme.
- Dolu satırlar başvuruda ölçülemedi (deneme hesabı boş): sistemle tutarlı çizilir (14 px yazı, ≈ 56 px satır, altında
  1 px çizgi, sütun başlıkları 12 px büyük harf gri).

## 7. Tür seçme penceresi ("ne eklemek istiyorsunuz?")

- Ortalanmış pencere 900 × 676 (x=306, y=17), arkası soluk. Sol üstte metin düğmesi "Kapat" (x=339, y=67), H2 22 px
  (y≈120). İki sütun seçenek kartı (411 × 114, aralık 12 px, 1 px çerçeve): solda 52 px gri daire içinde simge, yanında
  ad (14 px, 600) ve açıklama (13 px gri).

## 8. Kayıt düzenleyicisi (tam ekran sayfa)

- Panelin üstüne kayarak açılır: sayfa y=22'de başlar, üst köşeleri 6 px yuvarlak; üstte panelden 22 px görünür.
- Başlık satırı: solda büyük harfli metin düğmesi "İPTAL" (x=33, y=50; 12 px, 500, harf aralığı 0,5 px); ortada
  başlık (13/16 px, 600, y=43) ve altında durum (12/16 px gri, y=62); sağda 36 × 36 simge düğmeleri (sil kırmızı
  x=1333, çoğalt x=1373) ve "KAYDET" (x=1424, 55 × 36; değişiklik yokken soluk).
- Sol sütun: kartların çapa listesi, x=33, ilki y=126, satır aralığı 33 px, 16 px yazı; görünen kartın adı siyah ve
  altı çizili, ötekiler gri. Yeni özellik rozeti olabilir.
- Orta sütun: kartlar x=403, genişlik 707, 1 px çerçeve `rgb(231,231,231)`, köşe 6 px, iç boşluk 16/22 px, kartlar
  arası ≈ 45 px. Kart başlığı 20/27 px, 500. Alan etiketi 12/16 px, 500, siyah; giriş 14/22 px, gri dolgulu
  (`rgb(242,242,242)`), çerçevesiz, ≈ 36 px boy; açıklama 12 px gri. Kart içi eylem: çerçeveli büyük harfli küçük düğme
  ("EKLE", 52 × 36).

## 9. Dosyalar

- H1 solda; sağ üstte simgeli metin eylemleri ("Klasör ekle", "Yükle"). Solda 255 px alt liste: "Dosyalar" (sayısıyla;
  seçili olan gri dolgulu, 36 px) ve "Çöp". Sağda "Tüm dosyalar" (12 px) ve karşısında "0 DOSYA" (11 px büyük harf).
  Ortalanmış boş durum (başlık 16 px 600, metin 14 px, iki büyük harfli metin bağlantısı). Sol altta depolama
  göstergesi: büyük harfli etiket, kalan miktar, soru işareti, altında ince çubuk.

## 10. SEO

- H1 ve altında 14 px gri açıklama; sağ üstte dişli simgeli çerçeveli düğme. Açık gri zeminli özet bandı. İki sütun:
  solda puan kartları (579 × 152, açık gri zemin, köşeli): küçük gri etiket, 40 px büyük sayı ("0/1"), altında kırmızı
  noktalı "1 eksik" ve sağda çerçeveli büyük harfli düğme; sağda başka bir kart. Altında izleme ve bağlantı listeleri.

## 11. Analitik

- H1, sekmeler, sağ üstte altı çizgili tarih aralığı seçici. Sayı karoları (185 × 136): etiket 11 px büyük harf, değer
  28 px, altında değişim (12 px); seçili karo beyaz ve çerçeveli, ötekiler gri. Altında grafik ya da ortalanmış boş
  durum. İlk açılışta tanıtım penceresi.
- Bizde (**Ölçüm**, `next/panel/analytics.tsx`, 0.3.0): aynı başlık ve sağ üstte aralık seçici (7, 30, 90 gün; adres
  `?range=`); iki karo (sayfa görüntüleme, ziyaretçi) ve önceki döneme göre değişim; iki seri tek grafikte
  (`panel/analytics/TrafficChart.tsx`: üzerine gelince ve ok tuşlarıyla günün sayıları, ekran okuyucuya gizli tablo);
  altında en çok görülen sayfalar ve yönlendirenler. Veri `GET /v1/projects/{project}/analytics`'ten gelir (backend
  `docs/API.md` §23.10); ölçülmeyen ya da ziyaret almamış site için ortalanmış boş durum. Sekme ve tanıtım penceresi yok.

## 12. Ayarlar

- Tam ekran sayfa (kayıt düzenleyicisiyle aynı kabuk): başlık "Ayarlar" 16 px, 600, x=33, y=37 (sayfanın içinde);
  sağda ara ve kapat; başlığın altında boydan boya çizgi (y≈87).
- Sol kategori listesi: 14 px, 500, gri; etkin olan siyah ve altı çizili; satır aralığı 28 px; ilki y≈121.
- Orta sütun 560 px (x=604). H1 22/36 px, 600. Kartlar: simge, ad (14 px, 600), açıklama (14 px gri), isteğe bağlı
  12 px rozet ("Özel", "Etkin"); 66 px boy, 1 px çerçeve, aralık 13 px.
- Ayrıntı sayfası: ekmek kırıntısı, H1 22 px, açıklama paragrafı, form satırları. Büyük bir alt alan (müşteri
  bildirimleri, eklentiler) kendi sol gezinmesini getirir: "‹ Ayarlar" geri bağlantısı, başlık, gruplu alt liste.
- İzinler sayfası: siyah birincil ve çerçeveli düğmeler (büyük harf), mavi çerçeveli bilgi notu, büyük harfli grup
  etiketleri, satırlar (daire + ad, sağda büyük harfli eylem), açıklamalı açma-kapama satırı.

## 13. Arama, bildirimler, bildirim çubuğu

- Arama: soluk örtünün üstünde ortalanmış kutu, 500 px (x=506, y=300); büyük giriş (≈ 66 px, 20 px yazı); altında gri
  zeminli ipucu satırı: "/" tuşuyla her yerden aranır.
- Bildirimler: çan düğmesinin altında yüzen panel ≈ 370 × 530: başlık (14 px, 600), sekmeler (okunmamış / tümü), liste
  ya da ortalanmış boş durum (onay simgesi, metin, çerçeveli düğme), altta büyük harfli "tümünü okundu say".
- Bildirim çubuğu: altta ortalanmış siyah çubuk, beyaz 14 px yazı, sağında kapat.

## 14. Mağaza ve uzantılar

Başvurunun ticaret ve uzantı ekranları 22 Aralık 2026'da salt okunur incelendi: iş akışı, yerleşim ve davranış not
edildi, ölçü alınmadı. Bu ekranlar var olan takımın ölçülerini izler: listeler §6'yı, tam ekran düzenleyiciler §8'i,
ayar sayfaları §12'yi. Ekranlar `@perafly/admin` 0.4.0'dadır (`next/store/**`, `next/settings/store/**`,
`next/settings/extensions/**`, `next/settings/assistant.tsx`); izinler ve rotalar [store.md](store.md)'dedir. Hepsi
JavaScript'siz de çalışır: listenin durumu adrestedir, menüler `<details>`, işlemler düz formdur, yan paneller adresle
açılır (istisnaları "Bilinçli sapmalar"da).

- **Mağaza ana sayfası** (`/admin/store`, bizde ek). Mağaza kurulmamışsa "Mağazayı kur"; kuruluysa kurulum listesi
  (ürün, ödeme, gönderim, politikalar), gönderilecek, ödeme bekleyen ve ilgi isteyen siparişler, satış sayıları, stok
  durumu. Sayılar tek özetten gelir (`getStoreSummary`); her kutu rolün açabildiği listenin süzülmüş hâline götürür.
- **Ürünler listesi** (`/admin/store/products`).
  - Başvuruda: sağ üstte "İçe aktar" ve "Ürün ekle"; sekmeler Tümü, Fiziksel, Hizmetler, İndirmeler, Hediye kartları;
    araç satırında arama, "Filtrele" (sağdan kayan panel: görünürlük, kategori; altta "Uygula"), sıralama menüsü,
    "Göster" (sütun seçici: fiyat, stok, görünürlük, yerine getirme, SKU, GTIN, MPN) ve ⋯ menüsü (tümünü dışa aktar,
    yerine getirme profilleri); sayaç ve sayfa başına satır. Tabloda yapışkan ilk sütun (küçük görsel ve ad); fiziksel
    üründe SKU, GTIN ve MPN satır içi düzenlenir; ada tıklamak adı satırda düzenler. Satır menüsü: düzenle, önizle,
    çoğalt, sil. Seçimle toplu dışa aktar ve sil.
  - Bizde: sekmeler Tümü, Fiziksel, Hizmet ve sayıları; arama; süzgeç paneli (görünürlük, stok, kategori, etiket,
    indirimde, öne çıkan); sıralama (son düzenlenen, en eski düzenlenen, en yeni ve en eski eklenen, stok, fiyat, ad);
    "Göster" (fiyat, stok, görünürlük, tür, SKU, GTIN, MPN; seçim tarayıcının çerezinde, ad sütunu hep görünür);
    "Diğer" menüsünde listeyi dışa aktarma (CSV). Satır içi düzenlenen yalnız seçeneksiz ürünün fiyatı ve stoğudur
    (Enter kaydeder; stok sayfanın çizildiği andaki değeri bekler). Satır menüsü: düzenle, önizle, çoğalt, gizle ya da
    yayınla, sil. Toplu işlem: yayınla, gizle, öne çıkar, etiket ve kategori ekle ya da çıkar, seçilenleri dışa aktar,
    sil. Her şey sunucuda süzülür, sıralanır ve sayfalanır. Kategoriler (`/admin/store/categories`: üç düzeye kadar
    ağaç, ürün sayıları, kardeşler arasında taşıma, yan panelde ekle ve düzenle) ve içe aktarma
    (`/admin/store/products/import`: CSV, kip, önce deneme, sonra onay) bu ögenin altındadır.
- **Ürün düzenleyicisi** (`/admin/store/products/new`, `/admin/store/products/[product]`, tam ekran).
  - Başvuruda: üst çubukta iptal, ortada ürünün adı ve türü, sağda sil, çoğalt ve kaydet (değişiklik olana dek
    pasif). Çapa listesi: Ayrıntılar (ad, zengin metin açıklama, düğme metni), Formlar, Görseller (ilki öne çıkan),
    Envanter (fiyat ve indirimli fiyat, stok ya da sınırsız, SKU, GTIN, MPN, çeşitler, adet sınırları), Ödeme
    seçenekleri (abonelik), Sipariş yerine getirme (profil, ağırlık ve boyutlar), Kuruluş (görünürlük, etiketler,
    kategoriler), Vergiler, Satış araçları (eklentiler, öne çıkan ürün, ilgili ürünler, değerlendirmeler), Pazarlama
    (SEO ve adres önizlemesi).
  - Bizde: aynı üst çubuk (sil, çoğalt, kaydet; kaydet değişiklik olana dek kapalı). Kartlar: Ayrıntılar (düğme metni
    dahil) · Görseller · Fiyat ve envanter (en çok üç seçenek ve çeşit tablosu) · Gönderim (ağırlık; seçeneksiz üründe
    boyutlar) · Düzen (görünürlük ve planlı yayın, kategoriler, etiketler) · Vergi · Satış araçları (öne çıkarma, adet
    sınırı, ilgili ürünler) · Pazarlama (arama sonucu önizlemesi) · Özel alanlar (mağaza ayarındaki ürün alanları).
    Koşullu alanlar JavaScript'siz CSS ile açılır. Kaydetmek stoğa dokunmaz: stok `?stock=<varyant>` ile açılan yan
    paneldedir (ekle ya da çıkar, değer yaz, takibi bırak ya da başlat, not). Yalnız okuyan rolde alanlar kapalıdır.
- **Siparişler listesi** (`/admin/store/orders`).
  - Başvuruda: başlık ve açıklama, sağ üstte "Verileri dışa aktar ▾"; sekmeler tüm durumlar, beklemede, yerine
    getirildi, iptal edildi; arama (müşteri, e-posta, ürün, SKU, sipariş numarası); filtre paneli (ürün, ödeme durumu,
    ürün türü, teslimat yöntemi, ödeme sıklığı); sıralama (en eski, en yeni, en düşük ve en yüksek tutar); boş durum.
  - Bizde: "Verileri dışa aktar" menüsü (sekme ve tarih aralığıyla ya da seçili satırlarla; yalnız müşterileri de
    okuyabilen role görünür); sekmeler Tümü, Gönderilecek, Gönderildi, İptal edildi, Ödeme bekleniyor, Yarım kalan;
    arama; süzgeç (ödeme, gönderim, teslimat yöntemi); tarih aralığı; sıralama (tarih, tutar, numara); ilgi isteyen
    siparişlerin şeridi (`?attention=true`); müşteriye göre süzme (`?customer=`). Sayı yalnız Gönderilecek, Ödeme
    bekleniyor ve ilgi isteyenlerde görünür.
- **Sipariş sayfası** (`/admin/store/orders/[order]`, tam ekran; başvuruda incelenmedi). Baş satırda sipariş numarası,
  tarihi, ödeme, gönderim ve ilgi çipleri; sağda "Kargoya ver" ve "Diğer" menüsü (iade, iptal). Kartlar: ürünler (satır
  başına gönderilen, iptal edilen, stoğa dönen adet), gönderimler (kargo ve takip), ödeme (toplamlar, alınan, iade
  edilen, bekleyen iade, iadeler), müşteri, teslimat ve adresler, müşterinin notu ve ek alanları, zaman çizelgesi ve iç
  not. İşlemler adresle açılan yan paneldedir (`?act=ship|cancel|refund`): kısmi gönderim, iptal, iade (tutar, stoğa
  dönecek adet, bildirim). İade ve ödenmiş siparişin iptali yalnız iade izni olan role görünür ve işlem anahtarı taşır.
- **Müşteriler** (`/admin/store/customers`, `/admin/store/customers/[customer]`; başvurunun incelemesinde ayrı not yok).
  Liste: arama (ad, e-posta, telefon), e-posta izni süzgeci, sıralama (son sipariş, harcama, ad), sayfalar. Müşteri
  ödenmiş siparişi olan kişidir, site kullanıcısı değildir. Müşterinin sayfası tam ekrandır: üstte sayılar (sipariş,
  harcama, son ve ilk sipariş); kartlar iletişim ve e-posta izni, etiketler, iç not, son 10 sipariş ("Tüm siparişleri"
  sipariş listesini bu müşteriyle süzer). Yazabilen rolde tek form, kaydet baş satırda.
- **İndirimler** (`/admin/store/discounts`, `/new`, `/[discount]`).
  - Başvuruda: başlık ve açıklama, "İndirim ekle"; sekmeler aktif, planlandı, aktif değil; arama (ad ya da kod),
    sıralama, boş durum.
  - Bizde: aynı başlık ve "İndirim oluştur"; sekmeler Etkin, Zamanlandı, Etkin değil; arama; süzgeç (kodla ya da
    otomatik); sıralama menüsü yok. Düzenleyici tam ekran, kartlar: Ayrıntılar (ad; kodla ya da kendiliğinden; kod) ·
    İndirim (yüzde, tutar ya da ücretsiz gönderim) · Uygulandığı yer (bütün sipariş, seçilen ürünler, seçilen
    kategoriler) · Koşullar (en düşük sepet tutarı, kullanım sınırı, müşteri başına bir kez) · Tarihler · Durum.
- **Satış araçları** (`/admin/store/selling-tools`).
  - Başvuruda: iki sütunlu kartlar (çizim, kalın başlık, açıklama) üç bölümde: başka yollarla satış (özel ürünler,
    sosyal kataloglar, ürün akışı, satış noktası), vitrini yönetme (değerlendirmeler, ürün rozetleri, ilgili ürünler,
    bekleme listeleri, müşteri bildirimleri), satışları izleme (muhasebe, adres oluşturucu); altta ayarlara götüren
    kapatılabilir şerit.
  - Bizde: aynı kartlar ve üç bölüm: başka yollarla satış (satış ve pazarlama uzantıları, ör. ürün akışı), vitrini
    yönetme (indirimler, öne çıkan ürünler, düşük stok uyarıları), satışları izleme (raporlama uzantıları, mağazayla
    çalışan otomasyonlar, bütün uzantılar); altta mağaza ayarlarına götüren şerit. Her kart aracın kendi sayfasını
    açar; bu sürümde karşılığı olmayan araçlar çizilmez.
- **Mağaza ayarları** (`/admin/settings/store` ve sekiz sayfa).
  - Başvuruda: Ayarlar → Satış'ta satır kartları: işletme bilgileri, ödemeler (sağlayıcıyı bağla, ek yöntemler, para
    birimi, çoklu para birimi), müşteri hesapları, düşük stok uyarıları, sepet (sepeti atla, ayrılmış sepet ve geri
    sayım, sepete ekleme onayı, alışverişe devam), ödeme adımı (kendi alan adında ödeme, terk edilmiş sepet
    hatırlatması, en düşük tutar, sonraki sipariş numarası, bülten onayı, varsayılan ülke, ek alanlar, politikalar,
    ödeme sayfasının stili), faturalar, vergiler (otomatik ya da elle; dahil ya da hariç), gönderim (seçenekler,
    etiket uzantıları, teslim alma, yerel teslimat, yerine getirme profilleri), bekleme listeleri, değerlendirmeler.
  - Bizde: dağıtım sayfası aynı sırayla kartlar (ödemeler ve teslim alma kartı durumunu da söyler); sayfalar
    İşletme bilgileri (ad ve iletişim, para birimi, sipariş bildirimi, sonraki sipariş numarası, ürün ve kategori
    yolları, dönüş sayfaları), Ödemeler (salt okunur: bağlı mı, mod, anahtarın son dört karakteri, bağlandığı gün),
    Ödeme adımı (en düşük tutar, bülten onayı, varsayılan ülke, ek alanlar yan pencerede, politikalar), Gönderim
    (seçenekler tablosu ve yan pencere: sabit, ağırlığa göre, ücretsiz; teslim alma ayrı form), Vergiler (dahil ya da
    hariç, varsayılan ve ülke oranları, gönderimin vergisi), Sepet (sepeti atla, stoğun ayrılma süresi, sepete ekleme
    gösterimi, alışverişe devam), Düşük stok uyarıları (eşik ve adres; eşik ürün listesinin "Stoku azalan" süzgecini de
    belirler), Ürün alanları (tablo ve yan pencere). Ayar izni olmayan rol alanları kapalı görür.
- **Uzantılar kataloğu** (`/admin/settings/extensions`).
  - Başvuruda: Ayarlar'ın içinde kendi sol gezinmesi ("‹ Ayarlar", bağlı uzantılar, kategoriler); ana alanda tanıtım
    şeridi, dil, ülke ve etiket süzgeç çipleri, arama, kategori başına başlık, "Tümünü görüntüle" ve dörtlü kart sırası
    (başlık, yuvarlak logo, fiyat satırı, kırpılmış açıklama, etiketler). Bağlı uzantılarda boş durum ve altında katalog.
  - Bizde: Uzantılar kategorisinin altında açılan alt gezinme (Tümü, Bağlı, her kategori, Yapay zekâ asistanı); başta
    tanıtım ve sekmeler (Tümü, Bağlı, kategoriler: Satış, Pazarlama, Otomasyon, Raporlama) ve arama; "Tümü"nde kategori
    başlıkları, "Tümünü görüntüle" ve kart sırası; "Bağlı"da boş durum ve altında katalog. Süzgeç çipi yok. Katalog
    API'den bütün gelir, sekme ve arama adreste durur ve sunucuda uygulanır.
- **Uzantının sayfası** (`/admin/settings/extensions/[extension]`).
  - Başvuruda: solda geri bağlantısı, ad ve yuvarlak logo, kısa açıklama, "Bağla", fiyatlandırma; sağda görsel
    karuseli, temel özellikler, hakkında, ülkeler ve diller, destek bağlantıları, ilgili uzantılar.
  - Bizde: solda yuvarlak simge, ad, kısa açıklama, durum, "Bağla" ya da "Ayır", fiyat satırı; sağda temel özellikler,
    hakkında, ayar formu (`settingsSchema`'dan; bağlamak ve kaydetmek aynı form), bağlıysa salt okunur bilgiler (akış
    adresi, MCP adresi, sırrın son dört hanesi), işlemler (deneme teslimi, sırrı yenileme), olay gönderen uzantıda
    sayfalı son teslimler, destek bağlantısı ve aynı kategorideki öteki uzantılar. Sır bir kez, yalnız eylemin
    yanıtında görünür. Yönetemeyen kişi ayarları, son hatayı ve teslimleri görmez (API `manageable` der).
- **Yapay zekâ asistanı** (`/admin/settings/assistant`; başvuruda karşılığı incelenmedi). Asistan uzantısı açıksa
  sitenin MCP adresi (kopyalanır) ve üç adım: asistanın bağlantı ayarlarını açmak, bu adresle bağlantı eklemek, site
  hesabıyla oturum açıp onaylamak (oturum ve onay Perafly'ın sayfasında). Altta bağlı asistanlar: ad ve adres,
  onaylayan kullanıcı, bağlandığı ve son kullanıldığı gün, "Bağlantıyı kes" (onay sorulur). Kişi kendi bağlantılarını,
  kullanıcıları yönetebilen herkesinkini görür.

## Bilinmeyenler

Ölçülmemiş her ayrıntıda (üzerine gelme, odak halkası, geçiş süresi, dar ekran, dolu liste satırı) düzenleyici
kabuğunun kararları geçerlidir (`editor/shell/ui.css`): aynı ürünün iki ekranı gibi görünmelidirler.

## Bilinçli sapmalar

Panel 10 Aralık 2026'da bu belgeye göre kuruldu. Başvurudan ayrıldığı yerler ve nedenleri:

| Yer | Başvuruda | Bizde | Neden |
| --- | --- | --- | --- |
| Menü | Satış, pazarlama, randevu, finans bölümleri | Satış yerleşik **Mağaza** bölümüdür (0.4.0); pazarlama, randevu ve finans yok | Platformda karşılığı olmayan bölüm çizilmez (mimari K6) |
| Analitik | Trafik, etkileşim, satış sekmeleri; seçili karo; ilk açılışta tanıtım penceresi | Tek ekran (**Ölçüm**): iki karo, iki seri tek grafikte, sayfa ve yönlendiren listeleri | Platform yalnız trafiği ölçer; tek ekranda tanıtılacak bir şey yok |
| Ana sayfa | Kart şeritleri, tanıtım bantları, "ana sayfayı özelleştir" | Bekleyen işler ve kısa yollar | Aynı yerde, sitenin kendi verisi |
| "Başlarken" | Madde ziyaretle tamamlanır | Yapılan işle tamamlanır | Ziyaret etmek işi yapmak değildir (`core/checklist.ts`) |
| Tam ekran sayfalar | Panelin üstüne aşağıdan kayarak açılır | Ayrı rota, görünüş aynı | Adresi paylaşılabilir, yenilenince yerinde kalır |
| Tür seçme penceresi | "Ne eklemek istiyorsunuz?" | Yok: "Oluştur" menüsü doğrudan koleksiyonun yeni kaydına gider | Koleksiyonların tek kayıt türü vardır |
| Kayıt düzenleyicisi | Çoğalt düğmesi; değişiklik yokken soluk "Kaydet" | Veri kaydında çoğalt yok (ürün düzenleyicisinde var); "Kaydet" değişiklik olana dek kapalı, kaydedilmemiş değişiklikle çıkış sorulur | Veri kaydının çoğaltma ucu yok |
| Liste | Filtre ve sırala açılır kutuları | Aynı; JavaScript'siz çalışmazlar (sekmeler çalışır) | Kutular takımın yüzen panelidir |
| Dolu liste satırı | Ölçülemedi (deneme hesabı boş) | 57 px satır, 14 px yazı, 40 px küçük görsel | Takımla tutarlı |
| Bilgi notu | Mavi çerçeveli | Mavi çerçeve ve %6 mavi zemin | Renk tonu ölçülmedi: yaklaşık |
| Ayarlar | Başta arama | Yok | Panelin araması ayarları da bulur (mağaza ayarlarının sayfaları, uzantılar ve asistan dahil) |
| Bildirimler | Okunmamış ve tümü sekmeleri, "tümünü okundu say" | Bekleyen kayıtların listesi | Bildirim kaydı tutulmuyor: sayılar kayıtların durumundan okunur |
| Üst bilgi, logo | Ürünün kendi işareti | Sitenin işareti, yoksa adının baş harfi | Panel sitenindir |

Mağaza ve uzantı ekranları 22 Aralık 2026'da (0.4.0) §14'e göre eklendi. Onlarda başvurudan ayrılan yerler (backend
`docs/DEVELOPMENT_STEPS.md` §18, "Başvuru üründe olup bu sürümde olmayanlar"):

| Yer | Başvuruda | Bizde | Neden |
| --- | --- | --- | --- |
| Ürün türleri | Fiziksel, hizmet, indirme, hediye kartı | Fiziksel ve hizmet | Bu sürümün kapsamı dışında |
| Abonelik | Düzenleyicide "Ödeme seçenekleri", sipariş süzgecinde ödeme sıklığı | Yok | Bu sürümün kapsamı dışında |
| Ürüne özel formlar ve eklentiler | Düzenleyicide "Formlar" kartı, satış araçlarında eklentiler | Yok | Bu sürümün kapsamı dışında |
| Yerine getirme profilleri | Liste sütunu, listenin ⋯ menüsü, düzenleyici kartı, gönderim ayarı | Yok; sütun seçicide onun yerine ürün türü | Bu sürümün kapsamı dışında |
| Değerlendirmeler, rozetler | Satış araçlarında; değerlendirmeler ayrıca düzenleyicide ve satış ayarlarında | Yok | Bu sürümün kapsamı dışında |
| Bekleme listesi, "stoğa girince haber ver" | Satış araçlarında ve satış ayarlarında | Yok | Bu sürümün kapsamı dışında |
| Satış noktası, sosyal kataloglar | Satış araçlarında | Yalnız ürün akışı uzantısı | Bu sürümün kapsamı dışında |
| Müşteri hesapları | Satış ayarlarında: alışveriş yapan sitede hesap açar | Yok | Bu sürümün kapsamı dışında |
| Terk edilmiş sepet hatırlatması | Ödeme adımı ayarında | Yok | Bu sürümün kapsamı dışında |
| Para birimi | Ödemeler sayfasında, çoklu para birimiyle | Tek para birimi, İşletme bilgileri sayfasında | Bu sürümün kapsamı dışında |
| Vergi hesabı | Otomatik ya da elle | Oranları mağaza yazar (varsayılan ve ülke oranları) | Bu sürümün kapsamı dışında |
| Kargo | Gönderim etiketi uzantıları, bağlı kargo şirketleri | Sabit, ağırlığa göre ya da ücretsiz seçenekler | Bu sürümün kapsamı dışında |
| Yerel teslimat | Gönderim ayarında | Yok; teslim alma var | Bu sürümün kapsamı dışında |
| Faturalar | Satış ayarlarında | Yok | Bu sürümün kapsamı dışında |
| Müşteri bildirimleri | Ayarlarda kendi alt gezinmesi, e-posta önizlemesi ve düzenleyicisi | Yok | Bu sürümün kapsamı dışında |
| Ödemeler | Sağlayıcıyı bağlama kartı | Salt okunur durum; anahtarı takım Perafly panelinden ya da CLI'dan bağlar | Ödeme anahtarı yalnız takım kimliğiyle ve kişi girişiyle bağlanır; site oturumu, ajan anahtarı ve asistan bağlayamaz |
| Uzantılar | Üçüncü tarafların uzantıları ve logoları | Yalnız Perafly'ın kendi uzantıları, yuvarlak simgeyle | Kayıt defteri kodda ve kapalıdır; üçüncü taraf markası ve logosu yoktur |
| Sipariş sekmeleri | Sekmelerde sayı | Sayı yalnız Gönderilecek, Ödeme bekleniyor ve ilgi isteyenlerde | Sözleşmede kaynağı yok: API öteki sekmelerin sayısını vermez |
| İndirimler listesi | Sıralama menüsü | Yok | API indirimleri sıralatmaz |
| JavaScript'siz çalışma | | Dört denetim JavaScript ister: ürün görsellerinin sırası, ilgili ürün seçimi, indirim kapsamına ürün ekleme, zengin metin açıklama | Bu sürümün kapsamı dışında |
