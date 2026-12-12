# Bağdaştırıcılar: `@site/*`

Paket siteyi yalnız sekiz modülden tanır. Her biri sitede bir dosyadır; sitenin `tsconfig.json`'ındaki `"@site/*"`
yolu onları bulur (örnek sitede `builder/*`). Paketin kodu sitenin başka hiçbir dosyasını içe aktarmaz.

Sözleşmenin kaynağı `contract.ts`'tir; bu belge onun özetidir.

Başlangıç noktası paketin `starter/` klasöründedir (`node_modules/@perafly/admin/starter/`): sözleşmeye uyan, yalnız
panel olan sekiz modül ve sözleşme denetimi. Boş bir sitede `npx @perafly/admin init` onları bağdaştırıcı klasörüne
yazar ([install.md](install.md), 4. adım); site büyüdükçe aşağıdaki dışa aktarımları doldurursunuz.

| Modül | Ne verir | Nerede çalışır |
| --- | --- | --- |
| `@site/config` | Site adı, logolar, kodda duran rotalar, kayıtların sitedeki adresi | Sunucu ve tarayıcı |
| `@site/data` | İçerik modeli: düz kaynaktan blokların `data`'sı | Sunucu ve tarayıcı |
| `@site/server` | İçerik ve kayıt okuyucuları, koddaki sayfalar, sayfa meta verisi | Yalnız sunucu (`import "server-only"`) |
| `@site/client` | Sitenin istemci bağlamı, animasyonu kapatma | Tarayıcı |
| `@site/chrome` | Koddaki üst ve alt bilgi, yapısal veri, önizleme çerçevesi | Sunucu bileşenleri |
| `@site/text` | Biçimli metnin görünümü ve değişkenleri | Sunucu ve tarayıcı |
| `@site/blocks` | Blok kataloğu | Sunucu ve tarayıcı |
| `@site/templates` | Bölüm ve sayfa şablonları, kategorileri | Sunucu ve tarayıcı |

## `@site/config`

| Dışa aktarım | |
| --- | --- |
| `ADMIN` | `{ name, url, logo?, mark?, lang?, timeZone? }`: panelde görünen ad, adres, geniş logo (giriş ekranı), kare işaret (kenar çubuğu). Görseller `{ src, width, height }`; panel açık zeminlidir, ikisi de beyazın üstünde okunmalıdır. Logo verilmezse giriş ekranı sitenin adını yazar, işaret verilmezse kenar çubuğu adın baş harfini çizer. `lang` panelin ve düzenleyicinin dilidir: `"tr"` (varsayılan) ya da `"en"`; sitenin kendi dilinden bağımsızdır, derleme anında okunur. `timeZone` tarih ve saatlerin gösterildiği saat dilimidir (IANA adı; varsayılan `Europe/Istanbul`). Sitenin verdiği metinler (`NAV`, `VIEWS`, blok ve alan adları) panelin diline çevrilmez: site onları panelin dilinde yazar |
| `PATH_RULES` | Sitenin kodda duran rotaları: düzenleyici bu adreslere sayfa kurdurmaz |
| `publicPath(collection, record)` | Kaydın sitedeki sayfası ("Sitede gör"); sayfası yoksa `null` |
| `quickLinks(collection, record)` | Kayıt sayfasının başındaki kısa yollar ("Ara", "WhatsApp'tan yaz") |
| `pending(collection)` | Ana sayfada ayrıca sayılan kayıtlar ("3 yeni"); yoksa `null` |
| `NAV` (isteğe bağlı) | Kenar çubuğuna sitenin eklediği bölümler ([architecture.md](architecture.md) §4) |
| `VIEWS` (isteğe bağlı) | Koleksiyonların paneldeki sunumu: sütunlar, sekmeler, kayıt kartları |
| `BUILDER` (isteğe bağlı) | `false`: sayfa düzenleyicisi bu sitede yoktur (yalnız panel). Ortamdaki `SITE_BUILDER=off` ile aynı sonucu verir; düzenleyicinin rotaları kurulmamış sitede böyle yazılır |

## `@site/data`

| Dışa aktarım | |
| --- | --- |
| `SiteSource` (tip) | Sunucudan tarayıcıya giden düz kaynak (JSON'a çevrilebilir) |
| `SiteData` (tip) | Blokların okuduğu içerik: `SITE`, `CONTACT`, `FAQ`, `waLink()`… (işlev taşıyabilir) |
| `ClientSiteData` (tip) | İstemci bileşenlerine giden küçük içerik |
| `siteData(source)` | Kaynaktan `SiteData` |
| `slugify(value)` | "Kiralama Rehberi" → `kiralama-rehberi` |
| `isOptimizable(src)` | Görsel Next'in görsel iyileştiricisinden geçebilir mi |
| `socialLinks(source)` | Sitenin sosyal medya adresleri (üst bilginin "Sosyal bağlantılar" ayarı çizer); yoksa boş liste |

Paket bu tiplere birkaç alan yazar: `SiteSource.nav` (kaydedilmiş menü) ve `ClientSiteData.nav`, `header`,
`social`. Tipleriniz bu alanları taşımalıdır (`SourceShape`, `ClientShape`).

## `@site/server`

| Dışa aktarım | |
| --- | --- |
| `isConfigured()` | Bağlı bir Perafly projesi var mı; yoksa panel ve düzenleyici kapalıdır |
| `getContent()`, `getSiteSource()`, `getClientData()` | İçeriğin üç biçimi |
| `getPageRecords()` | `pages` koleksiyonunun kayıtları |
| `getRawChrome()`, `getRawTheme()` | `settings` kaydının düzenleyici alanları, okunduğu gibi (paket doğrular) |
| `BUILTIN` | Koddaki sayfalar: adres → `{ path, name, doc, … }` |
| `NOT_FOUND_METADATA`, `pageMetadata(page, data)` | Next meta verisi |
| `pageJsonLd(page, data)` | Sayfanın yapısal verisi, metin olarak |
| `codeNav()` | Hiç kaydedilmemiş menünün hâli |
| `footerSource(source)` | Alt bilgiyi çizen bloklar için kaynağa eklenenler |
| `extraLinks(data)` | Adres alanlarında sayfalar dışındaki öneriler |

## `@site/client`

| Dışa aktarım | |
| --- | --- |
| `SiteContentProvider` | Sitenin istemci bileşenlerinin içeriği okuduğu bağlam |
| `SiteContentOverride` | Düzenleyicide henüz kaydedilmemiş üst bilgi ayarlarıyla aynı bağlam |
| `disableMotion()` | Giriş animasyonlarını kapatır: tuvalde ve küçük resimlerde blok hemen görünür |

## `@site/chrome`

| Dışa aktarım | |
| --- | --- |
| `SiteHeader` | Koddaki üst bilgi |
| `CodeFooter` | Koddaki alt bilgi: alt bilginin belgesi kaydedilmemişse çizilir |
| `JsonLd` | `<script type="application/ld+json">` |
| `PagePreview` | Sayfalar ekranındaki önizlemenin çerçevesi |
| `NoPreview` | Önizlemesi olmayan sayfanın yerine |

## `@site/text`

| Dışa aktarım | |
| --- | --- |
| `LINK` | Metnin içindeki bağlantının sınıfı |
| `PARA_CLASS` | Metin ögesinin paragraf biçimlerinin sınıfları |
| `VARIABLES` | Metinlerde kullanılabilen değişkenler (`{firma}`, `{telefon}`): düzenleyici listeyi gösterir |
| `siteVars(data)` | Değişkenlerin bu sitedeki değerleri |

## `@site/blocks` ve `@site/templates`

| Dışa aktarım | |
| --- | --- |
| `BLOCK_LIST`, `BLOCKS` | Blok türleri: liste ve ad → tür haritası ([blocks.md](blocks.md)) |
| `SECTION_TEMPLATES`, `SECTION_CATEGORIES` | "Bölüm ekle" penceresinin hazır bölümleri ve kategorileri |
| `PAGE_TEMPLATES`, `PAGE_CATEGORIES` | "Sayfa ekle" penceresinin hazır sayfaları ve kategorileri |

Şablon bir blok tarifidir (`{ type, props, slots? }`). Yuvası olan bir bölümün şablonu `slots` vermezse bölüm
geçişinden (`upgrade`) kurulur: şablon yalnız bölümün ayarlarını ve eski biçimdeki metinlerini yazabilir.

## Sözleşmeyi kanıtlamak

Sitede bir dosya, yalnız tip denetimi için (örnek sitede `builder/contract.ts`):

```ts
import type { ClientShape, Fits, SiteBlocks, SiteChrome, SiteClient, SiteConfig, SiteDataModule, SiteServer, SiteTemplates, SiteText, SourceShape } from "@perafly/admin/contract";
import type * as blocks from "./blocks";
import type * as chrome from "./chrome";
import type * as client from "./client";
import type * as config from "./config";
import type * as data from "./data";
import type * as server from "./server";
import type * as templates from "./templates";
import type * as text from "./text";

export type Contract = [
  Fits<typeof config, SiteConfig>,
  Fits<typeof data, SiteDataModule>,
  Fits<data.SiteSource, SourceShape>,
  Fits<data.ClientSiteData, ClientShape>,
  Fits<typeof server, SiteServer>,
  Fits<typeof client, SiteClient>,
  Fits<typeof chrome, SiteChrome>,
  Fits<typeof text, SiteText>,
  Fits<typeof blocks, SiteBlocks>,
  Fits<typeof templates, SiteTemplates>,
];
```

Eksik ya da imzası tutmayan bir dışa aktarım `tsc`'de o satırda hata verir (TS2344). Modülün fazladan dışa
aktardıkları serbesttir.
