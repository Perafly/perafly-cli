# Blok yazmak

Bir blok türü verisi (`BlockMeta`, `core/types.ts`) ile onu çizen React bileşeninin (`BlockDef`, `react/types.ts`)
birleşimidir. Türler sitenin `@site/blocks` modülündeki katalogdadır. Bu belge bir türün nasıl yazıldığını, hazır
bölümlerin içindeki metinlerin neden ve nasıl ayrı öge olduğunu ve çizim kurallarını anlatır.

## İskelet

```tsx
import { cn } from "@/lib/cn";
import { legacy, plainParas } from "@perafly/admin/core/upgrade";
import { defineBlock, type BlockProps } from "@perafly/admin/react/types";

export interface ServicesProps {
  items: { title: string; text: string }[];
  align: "left" | "center";
}

function Services({ props, attrs, slots, edit, mark }: BlockProps<ServicesProps>) {
  const content = slots.content;
  return (
    <section {...attrs} className="py-24">
      <div className="container-x">
        {edit || !content.empty ? (
          <div {...content.attrs} className={cn("flex flex-col gap-5", props.align === "center" && "items-center text-center")}>
            {content.children}
          </div>
        ) : null}
        {/* kartlar: bölümün ayarı */}
      </div>
    </section>
  );
}

export const services = defineBlock<ServicesProps>({
  type: "services",
  label: "Hizmetler",
  group: "section",
  root: true,
  description: "Başlığın altında hizmet kartları.",
  fields: [
    { type: "list", name: "items", label: "Kartlar", itemLabel: "Kart", fields: [
      { type: "text", name: "title", label: "Başlık", max: 80 },
      { type: "text", name: "text", label: "Metin", max: 240 },
    ] },
    { type: "select", name: "align", label: "Başlığın yeri", design: true, options: [
      { value: "left", label: "Solda" },
      { value: "center", label: "Ortada" },
    ] },
  ],
  defaults: { items: [], align: "left" },
  slots: [{ name: "content", label: "Başlık ve metin" }],
  upgrade: () => ({
    props: {},
    slots: {
      content: [
        { type: "heading", props: { eyebrow: "Hizmetler", text: "Neler *yapıyoruz*", level: "h2", size: "lg", align: "left" } },
        { type: "text", props: { text: plainParas("Kısa bir giriş."), size: "lead", tone: "default", align: "left", width: "3xl", leading: "relaxed" } },
      ],
    },
  }),
  component: Services,
});
```

Katalog bütün türleri bir listede toplar (`BLOCK_LIST`) ve adlarına göre bir harita kurar (`BLOCKS`).

## Bölüm ve öge

| | Bölüm | Öge |
| --- | --- | --- |
| `root` | `true` | yok |
| `group` | `"section"` (hazır bölüm) ya da `"layout"` (boş bölüm, sütunlar) | `"element"`, `"layout"`, `"data"` |
| Nerede durur | Sayfanın kökünde | Bir yuvanın içinde |
| Düzenleyicide | "Bölüm ekle" penceresi, şablonlar | "Blok ekle" menüsü (`category`: temel, gösterim, düzen, veri) |

## Bölümün iskeleti, ögeleri

Hazır bir bölümde iki tür şey vardır:

- **İskelet**: görsel, kart ve madde listeleri, yerleşim, hizalama, zemin, site verisinden gelen her şey (telefon,
  adres, sorular). Bunlar bölümün **ayarıdır** (`fields`).
- **Kişinin yazdığı metinler**: üst etiket ve başlık, giriş ve açıklama paragrafları, düğmeler. Bunlar bölümün
  **yuvalarındaki ögelerdir** (Başlık, Metin, Düğme).

Metinler öge olunca kişi tuvalde başlığa tıklar, başlığın kendi panelini (boy, düzey, hizalama) görür; düğmeyi
sürükleyip başka bir yere koyar, siler, yanına yeni bir düğme ya da metin bırakır. Bölüm yalnız iskeletini taşır.

Kural: **yazılan her metin bir ögedir**, site verisi ve tekrar eden liste öyle kalır. Kart listesi gibi aynı biçimde
tekrar eden içerik bölümün liste alanıdır; tek tek ögeye bölünmez.

## Alanlar

| `type` | Değer | Seçenekler |
| --- | --- | --- |
| `text` | metin | `max`, `multiline`, `markup` (biçimli metin: `*vurgu*`, `**kalın**`, bağlantı, değişken), `paras` (paragraf biçimleri), `placeholder` |
| `url` | adres | sitede yol (`/teklif-al`), parça (`#form`), `https:`, `http:`, `mailto:`, `tel:` |
| `number` | sayı | `min`, `max`, `step` |
| `boolean` | doğru/yanlış | |
| `select` | seçeneklerden biri | `options: [{ value, label }]` |
| `color` | `#rrggbb` ya da palet sırası `@1`…`@5`; boş: renk yok | |
| `image` | `{ src, alt }` | |
| `list` | öge listesi | `fields` (tek değerli alt alanlar), `max`, `itemLabel`, `title` |

Her alanın ortak seçenekleri: `label`, `help` (alanın altındaki açıklama), `design: true` (panelin "Tasarım"
sekmesinde durur; yoksa "İçerik"), `group` (panelde başlık altında toplar).

Türün öteki ayarları:

| Ad | Ne işe yarar |
| --- | --- |
| `defaults` | Yeni bloğun ayarları; belgede eksik ayar da buradan tamamlanır |
| `summary` | Katmanlar listesinde türün adının yanındaki metnin alanı ("Başlık · Neden biz?"). Yuvalı bölümde gerekmez: liste yuvalardaki ilk metni kendisi gösterir |
| `main` | Bloğun asıl metni: tuvalde boşken de yer tutar (başlığın metni, düğmenin yazısı) |
| `note` | Panelin başındaki açıklama: içerik başka yerden geliyorsa nereden ("Sorular Site ayarları'ndan düzenlenir") |
| `quick` | Tuvaldeki araç çubuğunda da görünen seçim alanları |
| `layouts` | "Yerleşimler" panelindeki hazır dizilişler: `{ name, label, props }` |
| `sizing` | Serbest ızgaraya ilk konduğundaki boyutu |
| `part: "footer"` | Yalnız alt bilginin belgesinde durur |

## Yuvalar

```ts
slots: [
  { name: "content", label: "Başlık ve metin" },
  { name: "actions", label: "Düğmeler", accepts: ["button"], max: 4 },
]
```

| Ad | |
| --- | --- |
| `name` | Belgede `block.slots[name]` |
| `label` | Katmanlar listesinde yuvanın başlığı |
| `accepts` | Kabul edilen türler; yoksa bölüm olmayan her öge |
| `max` | En çok öge (varsayılan 24) |
| `grid` | Serbest ızgara: ögeler kutularda durur, sürüklenip boyutlandırılır |

Bileşen her yuvayı `slots.ad` olarak alır (`SlotView`):

| | |
| --- | --- |
| `attrs` | Yuvanın ögelerini **doğrudan** içeren ögeye yayılır |
| `children` | O ögenin çocukları; araya başka öge girmez |
| `empty` | Yuvada hiç öge yok |

### Yuvayı çizme kuralları

1. `{...slot.attrs}` alan öge `{slot.children}`'dan başka bir şey içermez.
2. Başlık ya da metin alabilen yuva düz bir `div`'dir, `Reveal` değildir: o ögeler kendi açılışlarını yapar; aynı
   ögede iki animasyon birbirini bozar. Yalnız düğme alan yuva, düğmeleri eskiden saran `Reveal` olabilir.
3. Aradaki boşluk yuvanın `gap`'idir (`flex flex-col gap-5`); yuvanın bölümdeki yeri yuva ögesinin `mt-…`'sidir.
4. Yayında boş yuva hiçbir şey çizmez (`edit || !slot.empty`); düzenleyicide (`edit`) her zaman çizilir: motor içine
   "buraya bırakın" kutusunu koyar. Izgaranın bir sütunu gibi yerleşimin ihtiyaç duyduğu öge boşken de kalabilir.
5. Hizalama bölümün ayarıdır ve yuvaya sınıf olarak uygulanır: ortalı bölümde yuva `items-center text-center`,
   düğme satırı `justify-center`. Yuvadaki ögeler kendi hizalarını "sola" bırakır, bölümden alır.

## Ortak ögeler

Sitenin katalogunda üç temel öge hazır bölümlerin metinlerini taşır. Seçenekleri hazır bölümlerin bugünkü
ölçüleridir; yeni bir bölüm yazarken bu boyları kullanın, kendi boyunuzu uydurmayın.

**Başlık** (`heading`): `{ eyebrow, text, level, size, align, reveal }`

| `size` | Kullanım |
| --- | --- |
| `sm` | Kart ve küçük alt başlık |
| `md` | Form ve kutu başlığı |
| `ml` | Alt bilginin çağrısı |
| `lg` | Bölüm başlığı (varsayılan) |
| `xl` | İç sayfanın başlığı (h1). Satırı `max-w-4xl`, üst etiketle arası daha açık |
| `display` | Ana sayfanın açılış başlığı (h1). `xl` gibi geniş |

`level`: `h1`…`h4` (sayfada tek `h1`). `reveal`: `fade` (kaydırınca belirir) ya da `lines` (sayfa açılır açılmaz
satır satır gelir; sayfanın en üstündeki başlık için; tuvalde bölünmez ki yerinde yazılabilsin).

**Metin** (`text`): `{ text, size, tone, align, width, leading }`. Boş satır yeni paragraftır; paragraf biçimleri
(`#` başlık, `>` alıntı, `-` madde) yazılabilir.

| Seçenek | Değerler |
| --- | --- |
| `size` | `xs` dipnot, `sm`, `md` (varsayılan), `lead` bölüm başlığının altındaki giriş, `lg` |
| `tone` | `default`, `muted` soluk, `faint` silik, `bright` parlak |
| `width` | `3xl` (varsayılan), `2xl`, `xl`, `full` |
| `leading` | `relaxed` (varsayılan), `normal` |

**Düğme** (`button`): `{ label, to, href, message, variant, size, icon, align }`

| Seçenek | Değerler |
| --- | --- |
| `to` | `url` (`href`'e gider), `phone` (site ayarlarındaki ilk telefon), `whatsapp` (site ayarlarındaki numara; sohbet `message` ile açılır) |
| `variant` | `primary`, `outline`, `dark`, `ghost`, `link` (vurgu renginde metin bağlantısı) |
| `size` | `md`, `lg` |
| `icon` | `arrow`, `arrow-up-right` (metnin ardında), `phone`, `whatsapp`, `mail` (önünde), `none` |
| `align` | `start`, `center`, `stretch` (bulunduğu kabın içinde) |

Site verisinden gelen bir düğme (WhatsApp) de sıradan bir düğmedir: `to: "whatsapp"`. Bağlantısı ayarlardaki
numaradan kurulur ve Stüdyo işaretini taşır.

## Eski biçimden geçiş: `upgrade`

Bir bölümün metinleri eskiden ayarıysa, bugün yuvadaki ögeler olmalıdır. Kayıtlı sayfalar, kaydedilmiş bölümler,
kaydedilmiş alt bilgi ve sitenin koddaki belgeleri eski biçimde kalır; motor onları okurken türün geçişinden
geçirir:

- belgede **`slots` anahtarı olmayan** blok okunurken `upgrade(props)` çağrılır: eski ayarlardan bugünkü ayarlar ve
  yuvaların ögeleri kurulur. Yuvası olan blok (boş olsa da) geçmez: kişinin boşalttığı yuva boş kalır;
- tarifi `slots` taşımayan **yeni blok** da buradan kurulur ("Bölüm ekle", şablonlar). `upgrade({})` türün başlangıç
  içeriğidir; geçişi olan türde `starter` yazılmaz;
- kurulan ögelerin kimlikleri bölümün kimliğinden türetilir (`<kimlik>-0`, `<kimlik>-1`…). Geçiş saf ve
  belirlenimci olmalıdır: sunucu ve tarayıcı aynı belgeyi ayrı ayrı okur.

Yardımcılar (`core/upgrade.ts`):

```ts
/** Yuvaya taşınan eski ayarların ESKİ varsayılanları: bugünkü `defaults`'tan kopyalanır */
const LEGACY = {
  eyebrow: "Hizmetler",
  title: "Neler *yapıyoruz*",
  lead: "Kısa bir giriş.",
  buttonLabel: "Tüm hizmetler",
  buttonHref: "/hizmetler",
};

upgrade: (raw) => {
  const old = legacy(raw, LEGACY);     // belgede yazılmamış ya da türü tutmayan ayar → eski varsayılan
  return {
    props: raw,                        // alan tanımında olmayan ayar zaten atılır
    slots: {
      content: [
        ...(old.eyebrow.trim() || old.title.trim()
          ? [{ type: "heading", props: { eyebrow: old.eyebrow, text: old.title, level: "h2", size: "lg", align: "left" } }]
          : []),
        ...(old.lead.trim()
          ? [{ type: "text", props: { text: plainParas(old.lead), size: "lead", tone: "default", align: "left", width: "3xl", leading: "relaxed" } }]
          : []),
      ],
      actions: old.buttonLabel.trim()
        ? [{ type: "button", props: { label: old.buttonLabel, to: "url", href: old.buttonHref, message: "", variant: "outline", size: "lg", icon: "arrow", align: "start" } }]
        : [],
    },
  };
},
```

Kurallar:

- `plainParas(eski)` paragraf biçimi taşımayan eski metni metin ögesinin yazımına çevirir: `-` ile başlayan satır
  listeye, `#` ile başlayan başlığa dönmez.
- Ögeler bütün görsel ayarlarıyla yazılır: ögenin varsayılanı sonradan değişirse dönüştürülmüş bölüm değişmesin.
- Metni boş olan ögeyi kurmayın (boş düğme yazısı: düğme yok; boş üst etiket ve başlık: başlık yok).
- Taşınan ayarları `fields`, `defaults`, ayar tipi ve `quick`'ten çıkarın; onlara bakan `summary` ve `main`'i silin,
  onlardan söz eden `note`, `description`, `help` metinlerini güncelleyin.
- Sitenin koddaki belgelerini ve şablonlarını değiştirmeyin: `props: {}` ile yazılmış bölüm de geçişten geçer.

## Çizim kuralları

Aynı bileşen yayındaki sayfada sunucu bileşeni, tuvalde tarayıcı bileşeni olarak çalışır:

- `"use client"` taşımaz, kanca çağırmaz, `async` değildir; sunucuya özgü bir şey içe aktarmaz;
- site içeriğini `data`'dan okur (`data.CONTACT`, `data.FAQ`, `data.waLink`), kendisi okumaz;
- `attrs` bloğun en dıştaki gerçek ögesine yayılır; düzenleyicide blok her zaman bir öge çizer.

**Animasyonlu bölüm.** Görünüm bir istemci bileşenindeyse (GSAP), blok ona düz veri ve yuvayı çizilmiş hâliyle verir:

```tsx
<HeroView
  content={{ attrs: slots.content.attrs, children: slots.content.children, show: edit || !slots.content.empty }}
  trust={…}
/>
```

İstemci bileşeni `content.show` ise `<div {...content.attrs}>{content.children}</div>` çizer. Animasyon kodu
yalnız bölümün kendi parçalarını hedefler; ögeler kendi açılışlarını yapar.

**Koddan da çağrılan görünüm.** Şablon sayfaları bir bölümün görünümünü metinleriyle çağırıyorsa (çağrı bandı, alt
bilgi, sayfa başlığı) o yolun çıktısı değişmemelidir. Görünüme isteğe bağlı bir yuva girdisi ekleyin; verilmezse
bugünkü HTML'i çizer, verilirse metinlerin yerine yuvayı:

```tsx
export function PageHeroView({ eyebrow, title, lead, content, … }: { …; content?: PageHeroSlot }) {
  …
  {content ? (content.show ? <div {...content.attrs} className="mt-8 flex flex-col gap-6">{content.children}</div> : null) : (
    <>{/* bugünkü üst etiket, başlık, giriş */}</>
  )}
}
```

## Yerinde yazma ve Stüdyo işaretleri

- Bloğun kendi metin alanı tuvalde çift tıklayınca yerinde yazılır: metni doğrudan içeren ögeye `{...mark("alan")}`
  (liste ögesinde `mark(listPath("items", i, "title"))`). Simge ya da başka alan aynı ögeye konmaz; düz metin bir
  simgeyle yan yanaysa `<Marked attrs={mark("alan")}>`.
- Site verisinden gelen metin (telefon, adres, slogan) bloğun alanı değildir: `editSettings("phones", 0)` ile
  işaretlenir; düzenleyici onu Site ayarları'na yönlendirir.
