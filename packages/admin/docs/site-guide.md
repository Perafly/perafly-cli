# Siteyi düzenleyiciye göre kodlamak

Bu rehber, Perafly'da yayınlanacak bir Next.js sitesinin sayfa düzenleyicisiyle düzenlenebilir olarak nasıl
yazıldığını anlatır. Hedef: site sahibi her sayfayı kendi `/admin`'inde açar, bölümlerin içindeki her başlığa, metne
ve düğmeye tıklar ve onları ayrı ayrı değiştirir. Geliştirici ise siteyi bugünkü gibi React ve Tailwind ile yazar.

Okuma sırası: bu rehber, ardından [blocks.md](blocks.md) (blok yazımının ayrıntısı) ve
[adapters.md](adapters.md) (sitenin pakete verdikleri).

## 1. Neyin kodda, neyin düzenleyicide duracağına karar verin

| Kodda kalır | Düzenleyicide düzenlenir |
| --- | --- |
| Verisi bir koleksiyondan gelen şablon rotaları (`/hizmetler/[slug]`, `/blog/[slug]`, `/bolgeler/[sehir]`) | Sabit sayfalar: ana sayfa, hakkımızda, iletişim, hizmetler, kampanya sayfaları |
| Formların davranışı, API rotaları, arama | Sayfaların bölümleri ve bölümlerin içindeki metinler |
| Site verisi: telefon, adres, çalışma saatleri, sorular (Site ayarları'nda düzenlenir) | Menü, üst bilgi ayarları, alt bilgi, renkler ve yazı tipleri |

Şablon rotaları düzenleyiciye girmez; ama bölümlerinin görünümünü düzenleyicinin bölümleriyle paylaşabilir (bkz. 5).

## 2. Sabit sayfaları belge olarak yazın

Her sabit sayfa kodda bir belgedir (`BUILTIN`): bölümlerin sırası ve ayarları. Hiç kaydedilmemiş sayfa bu belgeden
çizilir; site sahibi düzenleyicide açıp kaydedince kaydı geçerli olur.

```ts
export const ABOUT_PAGE: BuiltinPage = {
  path: "/hakkimizda",
  name: "Hakkımızda",
  doc: {
    v: 1,
    blocks: [
      { id: "about-hero", type: "page-hero", props: { crumb: "Hakkımızda", eyebrow: "Hakkımızda", title: "Güvenilir *manlift kiralama* hizmeti" } },
      { id: "about-story", type: "about-story", props: {} },
      { id: "about-cta", type: "cta-band", props: { title: "Projenizi *güvenle* tamamlayalım" } },
    ],
  },
  // meta verisi, yapısal veri…
};
```

Bölümleri `props` ile kısaca yazmak serbesttir: yuvası olan bir bölüm okunurken geçişinden (`upgrade`) geçer ve
yazdığınız başlık, giriş ve düğme yazısı yuvadaki ögelere dönüşür. Yazmadığınız ayar bölümün varsayılanıdır.

Kimlikler belgede benzersiz, küçük harfli olmalıdır (`[a-z0-9_-]`, 3–24 karakter).

## 3. Her bölümü bir blok olarak yazın

Bir bölümü yazarken şu ayrımı yapın:

| Bölümün ayarı (iskelet) | Yuvadaki öge |
| --- | --- |
| Görseller, kart ve madde listeleri, yerleşim (görsel solda/sağda), hizalama, zemin | Üst etiket ve başlık (Başlık) |
| Site verisinden gelen her şey (telefonlar, sorular, bölge bağlantıları) | Giriş ve açıklama paragrafları (Metin) |
| Aç/kapa gibi yapısal seçimler | Düğmeler ve metin bağlantıları (Düğme) |

Yazılan her metin bir ögedir; tekrar eden içerik (kartlar) bölümün liste alanıdır.

Tipik bir bölüm iki yuva taşır: `content` ("Başlık ve metin") ve `actions` ("Düğmeler", yalnız düğme). Aradaki
boşluklar tek bir `gap` ile verilemiyorsa yuvayı ikiye bölün ve ikisine açık adlar verin ("Başlık", "Metin").

```tsx
<section {...attrs} className="relative py-24 lg:py-32">
  <div className="container-x">
    {edit || !content.empty ? (
      <div {...content.attrs} className={cn("flex flex-col gap-5", center && "items-center text-center")}>
        {content.children}
      </div>
    ) : null}

    {/* iskelet: kartlar, görsel… */}

    {edit || !actions.empty ? (
      <Reveal attrs={actions.attrs} className={cn("mt-10 flex flex-wrap gap-4", center && "justify-center")}>
        {actions.children}
      </Reveal>
    ) : null}
  </div>
</section>
```

Kurallar:

- Başlık ve metin için kendi `<h2>`'nizi ve `<p>`'nizi yazmayın: ortak ögeleri (Başlık, Metin, Düğme) kullanın ve
  boylarını onların seçeneklerinden seçin. Yeni bir boy gerekiyorsa ögeye bir seçenek ekleyin; bölüme özel sınıf
  yazmayın.
- Başlık ya da metin alan yuva düz bir `div`'dir; içine `Reveal` koymayın (ögeler kendi açılışlarını yapar).
- Yuvanın ögesi ile çocukları arasına sarmalayıcı girmez.
- Hizalama bölümün ayarıdır; yuvaya sınıf olarak uygulanır.
- Yayında boş yuva hiçbir şey çizmez; düzenleyicide her zaman çizilir.
- Blok dosyası kanca çağırmaz, `"use client"` değildir; animasyon gerekiyorsa görünümü bir istemci bileşenine
  koyun ve ona yuvayı `{ attrs, children, show }` olarak verin.
- `upgrade({})` bölümün başlangıç içeriğini kurar; "Bölüm ekle" ile eklenen bölüm onunla açılır.

## 4. Site verisini işaretleyin

Telefon, adres, slogan gibi site verileri blokta ayar değildir; `data`'dan okunur ve Stüdyo işaretiyle çizilir:

```tsx
<a href={tel(CONTACT.phones[0])} {...editSettings("phones", 0)}>{CONTACT.phones[0]}</a>
```

Düzenleyici bu metne tıklayan kişiyi Site ayarları'na götürür. Metinlerde değişken de kullanılabilir (`{firma}`,
`{telefon}`; listesi `@site/text`'in `VARIABLES`'ındadır).

## 5. Şablon rotalarıyla görünümü paylaşın

Şablon rotası bir bölümün görünümünü kendi metinleriyle çağırabilir (hizmet sayfasının üst başlığı, sayfa sonundaki
çağrı bandı). Bu yol düzenleyiciden bağımsızdır ve çıktısı bölüm yuvaya geçtiğinde değişmemelidir: görünüme isteğe
bağlı bir yuva girdisi ekleyin ([blocks.md](blocks.md), "Koddan da çağrılan görünüm").

## 6. Şablonları yazın

"Bölüm ekle" ve "Sayfa ekle" pencereleri `@site/templates`'ten beslenir. Her bölüm türü için en az bir şablon,
her sayfa türü (genel, hakkımızda, hizmetler, iletişim, kampanya, yasal) için bir sayfa şablonu yazın. Şablon bir
blok tarifidir; yuvalı bölümün şablonu `slots` vermeden eski biçimdeki ayarlarını yazabilir.

## 7. Var olan bir bölümü yuvalı yapıya çevirirken

Yayındaki sayfa **aynı** görünmelidir. Çalışma sırası:

1. **Önce** eski biçimde bir test sayfası kurun: bölümün her yerleşimi için bir blok, varsayılandan farklı metinlerle
   (iki paragraflı giriş, boş üst etiket, `*vurgu*`, özel düğme yazısı ve adresi). Her bölümün ekran görüntüsünü iki
   genişlikte (1440 ve 390) alın.
2. Bölümü çevirin: yuvaları tanımlayın, `LEGACY` sabitine eski varsayılanları kopyalayın, `upgrade`'i yazın,
   taşınan ayarları kaldırın.
3. Aynı sayfaların görüntülerini yeniden alın ve piksel piksel karşılaştırın. Sitenin gerçek sayfaları ve
   varsayılan ayarlı bölümler birebir aynı olmalıdır.
4. Düzenleyicide açın: bölümün içindeki başlığa tıklayın (kendi paneli açılmalı), katmanlar listesinde bölümün
   çocuklarını görün. Eski biçimdeki sayfayı açmak "Kaydet"i etkinleştirmemelidir.

Kaçınılmaz farklar şunlardır; raporlayın:

| Durum | Neden |
| --- | --- |
| Eski çok paragraflı giriş metninde paragraflar arası daralır (boş satır yerine 16px) | Metin ögesi paragrafları gerçek `<p>` olarak çizer |
| Üst etiketi boş eski başlığın üstündeki 20px kalkar | Başlık ögesi boş etiketin boşluğunu bırakmaz |
| Açılış zamanlaması: birlikte belirenler sırayla belirir | Her öge kendi açılışını yapar |

## 8. Denetim listesi

- [ ] Sitenin `@site/*` bağdaştırıcıları sözleşmeye uyuyor (`tsc` temiz; [adapters.md](adapters.md)).
- [ ] Her sabit sayfa `BUILTIN`'de bir belge; şablon rotaları kodda.
- [ ] Hazır bölümlerde yazılan her metin bir öge; iskelet bölümün ayarı.
- [ ] Her yuvalı bölümün `upgrade`'i var, `starter`'ı yok; `upgrade({})` bugünkü varsayılan içerik.
- [ ] Bölümler kanca çağırmıyor; animasyon istemci bileşeninde, yuva ona düz veri olarak gidiyor.
- [ ] Site verisi `data`'dan okunuyor ve Stüdyo işaretli.
- [ ] Koddan da çağrılan görünümlerin kod yolu değişmedi.
- [ ] Her bölüm türünün bir "Bölüm ekle" şablonu var.
- [ ] `npx tsc --noEmit -p .`, `npx eslint .`, `npm test`, `npx next build` temiz.
- [ ] Gerçek sayfaların ekran görüntüleri değişiklikten önceki hâliyle aynı.
- [ ] `SITE_BUILDER=off` ile site düzenleyicisiz çalışıyor.
