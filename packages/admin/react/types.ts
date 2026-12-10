/*
 * Blokların React yarısı: bir blok türü nasıl çizilir.
 *
 * Bir blok türü iki şeyden oluşur: verisi (`BlockMeta`: adı, alanları, yuvaları; ../core/types.ts) ve onu
 * çizen bileşen. İkisi birlikte `BlockDef`'tir ve builder/blocks altında tanımlanır.
 *
 * BLOK BİLEŞENİNİN KURALLARI
 *
 * Aynı bileşen iki yerde çalışır: yayındaki sayfada sunucu bileşeni olarak, düzenleyicinin tuvalinde tarayıcıda.
 * Bu yüzden blok dosyası:
 *
 *   - `"use client"` taşımaz, kanca (`useState`, `useEffect`…) çağırmaz, `async` değildir;
 *   - sunucuya özgü hiçbir şey içe aktarmaz (`server-only`, `@/lib/content`, `next/headers`);
 *   - site içeriğini (telefon, hizmetler, sorular) `data`'dan okur, kendisi okumaz;
 *   - etkileşim ya da animasyon gerekiyorsa onu ayrı bir `"use client"` bileşenine bırakır ve ona yalnız düz veri
 *     verir (`data` fonksiyon taşır: istemci bileşenine olduğu gibi verilemez).
 *
 * Düzenleyici bloğu sayfada işaretleriyle bulur; bunun için:
 *
 *   - `attrs` bloğun en dıştaki GERÇEK ögesine yayılır (`<section {...attrs}>`): tek kök öge, sarmalayıcı yok;
 *   - her yuva için `slots.ad.attrs`, o yuvanın bloklarını DOĞRUDAN içeren ögeye yayılır ve `slots.ad.children`
 *     o ögenin çocukları olur (araya başka öge girmez);
 *   - yerinde yazılabilen her metin için `mark("alan")`, o metni DOĞRUDAN içeren ögeye yayılır (aşağıda);
 *   - düzenleyicide (`edit`) blok her zaman bir öge çizer: gösterecek içeriği yoksa `EmptyBlock` (./Empty.tsx).
 *     Yayında içeriği olmayan blok `null` dönebilir.
 *
 * YERİNDE YAZMA
 *
 * Tuvalde bir metne çift tıklayan kişi onu yerinde yazar. Bunun için blok, metnin ögesini işaretler:
 *
 *   <h2 {...mark("title")} className="…"><Rich value={props.title} data={data} /></h2>
 *   <p {...mark(listPath("items", index, "text"))}>{item.text}</p>          liste ögesi (../core/path.ts)
 *
 * İşaretli ögenin çocukları yalnız o alanın çıktısıdır: biçimli alanda (`markup: true`) `<Rich>`, düz alanda metnin
 * kendisi. Yanına simge, etiket ya da başka bir alan konmaz (onlar kardeş öge olur). Çok satırlı alan paragraflara
 * bölünüyorsa işaret, paragrafları doğrudan içeren ögeye konur. Alan boşken de öge çizilir (düzenleyicide), yoksa
 * yazılacak yer kalmaz. İşaret yayındaki sayfada boştur.
 *
 * SERBEST IZGARA
 *
 * Yuvası serbest ızgara olan blok (`SlotDef.grid`), yuvanın ögesine `pfg` sınıfını verir ve onu `pfg-wrap` sınıflı
 * bir ögeyle sarar (./frame.css); satır sayısını `--pfg-rows` ve `--pfg-mrows` ile söyler
 * (`slots.ad.extent`: blokların kapladığı son satır). Hücreleri çizici kurar: blok bileşeni kutusunu bilmez, yalnız
 * bir hücrede durduğunu bilir (`cell`). Kutusunu dolduran blok (`sizing.fill`: görsel, şekil) `cell` iken kendi
 * oranını bırakıp hücrenin boyunu alır (`h-full`).
 */
import type { ComponentType, ReactNode } from "react";
import type { SiteData } from "@site/data";
import type { BlockMeta, Props } from "../core/types";

/** Bir ögeye yayılan `data-*` öznitelikleri. Yayındaki sayfada (tema ve animasyon işaretleri dışında) boştur */
export type Attrs = Readonly<Record<string, string>>;

/** Bir yuvanın çizilmiş hâli */
export interface SlotView {
  /** Yuvanın bloklarını doğrudan içeren ögeye yayılır */
  attrs: Attrs;
  /** Yuvadaki bloklar. Düzenleyicide boş yuvada "buraya bırakın" kutusu; yayında boş yuvada `null` */
  children: ReactNode;
  /** Yuvada hiç blok yok: yayında boş bir sütunu hiç çizmemek için */
  empty: boolean;
  /** Serbest ızgarada blokların kapladığı son satır: `d` masaüstünde, `m` telefonda. Izgara olmayan yuvada yoktur */
  extent?: { d: number; m: number };
}

export interface BlockProps<P extends object = Props> {
  /** Bloğun ayarları: alan tanımlarına göre temizlenmiş, her alan dolu (../core/normalize.ts) */
  props: P;
  /** Site içeriği: `const { SITE, CONTACT, SERVICES, FAQ, STATS, waLink } = data` (lib/contentModel.ts) */
  data: SiteData;
  /** Bloğun kök ögesine yayılır */
  attrs: Attrs;
  /** Yuva adı → çizilmiş yuva. Tanımdaki (`slots`) her yuva burada vardır */
  slots: Readonly<Record<string, SlotView>>;
  /** Düzenleyicinin tuvalinde çiziliyor */
  edit: boolean;
  /** Blok serbest ızgaranın bir hücresinde duruyor: genişliği ve (kutusunu dolduruyorsa) boyu hücreden gelir */
  cell: boolean;
  /** Yerinde yazılabilen metnin ögesine yayılır: `mark("title")`, liste ögesinde `mark(listPath("items", 0, "text"))` */
  mark: (field: string) => Attrs;
}

/** Bir blok türü: verisi ve bileşeni */
export interface BlockDef<P extends object = Props> extends BlockMeta<P> {
  component: ComponentType<BlockProps<P>>;
}

/** Ayar tipi bilinmeyen bir tür: katalog her türü kendi ayar tipiyle taşır */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyDef = BlockDef<any>;

/**
 * Blok tanımı: ayar tipini (`P`) alanlara, varsayılanlara ve bileşene birlikte bağlar.
 *
 *   export const heading = defineBlock<HeadingProps>({ type: "heading", label: "Başlık", … });
 */
export const defineBlock = <P extends object>(def: BlockDef<P>): BlockDef<P> => def;
