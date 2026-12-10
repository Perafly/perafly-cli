# Tasarım akışları

Site sahibinin düzenleyicide yaptıkları: hangi ekrandan nereye gidilir, bir değişiklik hangi adımlarla yapılır.
Siteyi kodlayan geliştirici bu akışları bozmamak için okur; yeni bir bölüm ya da öge yazarken her akışın o bölümde
de çalıştığını denetler.

## Genel düzen

Düzenleyici sitenin kendi adresindedir: `/admin/pages`. İki görünümü vardır:

- **Sayfalar**: solda sayfa listesi ("Ana menü" ve "Menüde olmayanlar"), sağda seçili sayfanın önizlemesi.
  Önizlemenin üstündeki "Düzenle" sayfayı düzenleyicide açar.
- **Düzenleyici**: üstte araç çubuğu, ortada tuval (sayfanın kendisi), sağda seçili şeyin paneli.

Araç çubuğu: Kaydet, Yayınla, Çık; geri al ve yinele; masaüstü ve telefon görünümü; Site stilleri (fırça);
Önizle (son kaydedilen hâli yeni sekmede).

## Sayfa

| Akış | Adımlar |
| --- | --- |
| Sayfa ekle | Sayfalar → listenin başlığındaki **+** → ad ve adres → boş sayfa ya da bir sayfa şablonu. Sayfa taslak olarak oluşur; sayfa başlığı bölümüyle ve boş bir bölümle açılır, şablondan açılırsa şablonun bölümleriyle (ilk bölüm sayfa başlığıysa başlığı yeni sayfanın adıdır) |
| Menüye koy, sırala | Sayfalar → satırı sürükle: "Ana menü"ye bırakılan sayfa üst bilginin menüsünde görünür; bir sayfanın altına içe bırakılan açılır menü olur |
| Sayfa ayarları | Sayfa ayarları: sekme ve arama başlığı, adres, arama açıklaması, paylaşım görseli, arama motorlarına kapatma, bu sayfada üst ya da alt bilgiyi gizleme |
| Çoğalt, sil, sitede aç | Satırın menüsü |
| Koddaki sayfa | Sitenin kodunda duran sayfa ("Koddaki hâli") düzenleyicide açılır; kaydedilince kaydı geçerli olur |

## Bölüm

| Akış | Adımlar |
| --- | --- |
| Bölüm ekle | Tuvalde iki bölümün arasındaki **Bölüm ekle** → pencere: kategoriler (giriş, hakkımızda, hizmetler, iletişim, güven, görsel, boş) ve hazır bölümler, kaydedilmiş bölümler |
| Seç | Bölümün boş bir yerine tıkla: çerçeve ve araç çubuğu (düzenle, yukarı, aşağı, çoğalt, sil) |
| Düzenle | **Bölümü düzenle** → sağ panel: **İçerik** (bölümün ayarları: görseller, kartlar), **Tasarım** (yerleşim, renk teması, arka plan, boşluklar) |
| Yerleşim değiştir | Panelde **Yerleşimler**: aynı içeriğin başka dizilişi (başlık solda/ortada, görsel sağda/solda) |
| Taşı | Araç çubuğunda yukarı/aşağı ya da katmanlar listesinde sürükle |
| Yeniden kullan | **Bölümü kaydet** → ad ver; "Bölüm ekle" penceresinde kaydedilmiş bölümler arasında durur |

## Öge

Bölümün içindeki her başlık, metin ve düğme ayrı bir ögedir.

| Akış | Adımlar |
| --- | --- |
| Seç | Ögeye tıkla: ince çerçeve ve ögenin araç çubuğu (biçim, düzenle, yukarı, aşağı, çoğalt, sil) |
| Yazı değiştir | Ögeye çift tıkla ve yerinde yaz; ya da **düzenle** → panelin İçerik sekmesi |
| Biçim | Araç çubuğundaki **Aa**: başlıkta düzey ve boy, metinde boy ve hizalama; metnin içinde kalın, vurgu, bağlantı, değişken |
| Ayrıntılı tasarım | Panelin **Tasarım** sekmesi: ögenin seçenekleri (başlıkta boy, düzey, hizalama, açılış; metinde boy, renk, satır aralığı, genişlik; düğmede görünüm, boy, ikon, yerleşim, bağlantı) ve görünüm (zemin, çerçeve, saydamlık) |
| Hareket | Panelin hareket sekmesi: tetikleyici (görününce, üzerine gelince, basınca, sürekli, kaydırırken, imleci izle), hazır ayarlar, süre, gecikme, eğri |
| Taşı | Araç çubuğunda yukarı/aşağı, katmanlar listesinde sürükle, tuvalde aynı yuvanın başka yerine sürükle |
| Öge ekle | Yuvanın içindeki **+** ya da "Blok ekle" menüsü: temel (başlık, metin, düğme, görsel), gösterim, düzen, veri. Bir yuva yalnız kabul ettiği ögeleri alır ("Düğmeler" yuvasına yalnız düğme) |
| Sil | Araç çubuğunda sil. Yuvası boşalan bölüm yayında o yuvayı hiç çizmez |

**Katmanlar** (tuvalin sol üstündeki simge): seçili bölümün ağacı. Bölümün adı ve ilk metni, altında yuvaların
başlıkları ("Başlık ve metin", "Düğmeler") ve her yuvanın ögeleri. Satıra tıklamak ögeyi seçer; göz simgesi gizler;
satırlar sürüklenir.

## Site stilleri

Araç çubuğundaki fırça. Bütün sitenin görünümü:

| Bölüm | |
| --- | --- |
| Renkler | Palet (beş renk) ve bölümlerin renk temaları |
| Yazı tipleri | Başlık ve gövde yazı tipleri, boylar |
| Düğmeler | Düğmelerin biçimi |
| Formlar | Form kutularının biçimi |

"Varsayılana dön" sitenin koddaki görünümüne döndürür.

## Üst bilgi ve alt bilgi

| Akış | Adımlar |
| --- | --- |
| Üst bilgi | Tuvalde üst bilgiye tıkla → **Üst bilgi ayarları**: düzen (logo solda menü ortada, ikisi solda, logo ortada), yükseklik, genişlik, yapışkanlık, zemin (saydam-koyu, düz, geçiş) ve renkleri, yazı rengi, logo boyu |
| Alt bilgi | Tuvalde alt bilgiye tıkla → "Alt bilgiyi düzenle": alt bilgi de bölümlerden oluşan bir belgedir, aynı tuvalde düzenlenir. Kapanış çağrısının başlığı, metni ve düğmeleri ayrı ögelerdir; iletişim bilgileri Site ayarları'ndan, menü sütunu kaydedilmiş menüden gelir |

## Kaydet ve yayınla

| | |
| --- | --- |
| Kaydet | Taslağı kaydeder; sitede görünmez. Önizle son kaydedilen hâli gösterir |
| Yayınla | Kaydedilmiş hâli sitede yayına alır |
| Çık | Kaydedilmemiş değişiklik varsa sorar |

Eski biçimde kaydedilmiş bir sayfayı açmak değişiklik sayılmaz: sayfa yeni biçimiyle okunur, kişi bir şey
değiştirmedikçe "Kaydet" etkin olmaz.
