/*
 * Metin bloğunun paragrafları. Her paragrafın bir biçimi vardır: başlık, paragraf boyu, eş aralıklı yazı, alıntı ya
 * da liste maddesi. Biçim düzenleyicinin metin araç çubuğundan seçilir.
 *
 * Değer yine düz metindir. Paragraflar boş bir satırla ayrılır (önceden olduğu gibi); paragrafın başındaki işaret
 * biçimini söyler, işaretten sonrası ./markup.ts'in satır içi biçimidir:
 *
 *   # metin          Başlık 1            #p1 metin       Paragraf 1 (büyük)
 *   ## metin         Başlık 2            metin           Paragraf 2: işaretsiz paragraf, bloğun kendi boyunda
 *   ### metin        Başlık 3            #p3 metin       Paragraf 3 (küçük)
 *   #### metin       Başlık 4            #mono metin     Eş aralıklı
 *   > metin          Alıntı
 *   - metin          Madde (işaretli liste)
 *   #1 metin         Numaralı madde: sayı yalnız okunsun diye yazılır, liste sırayla numaralanır
 *
 * Madde işaretinden önceki her iki boşluk bir girinti düzeyidir, en çok `MAX_INDENT`: "  - alt madde". Art arda
 * gelen maddeler tek listedir. İşaretle başlayan işaretsiz paragrafın başına ters bölü yazılır (`\# başlık değil`) ve
 * okurken atılır. Paragrafın içindeki tek satır sonu önceden olduğu gibi satırı kırar.
 *
 * İşaretsiz paragraflardan oluşan metin önceki biçimin aynısıdır: okunuşu da çizilişi de değişmez. Bu biçimi yalnız
 * `paras: true` olan metin alanları taşır (./types.ts `TextField`); öteki alanlarda `#` ve `-` yazıldığı gibidir.
 */
import type { UiLang } from "./lang";

export const PARA_STYLES = ["h1", "h2", "h3", "h4", "p1", "p2", "p3", "mono", "quote", "ul", "ol"] as const;
export type ParaStyle = (typeof PARA_STYLES)[number];

/** Maddenin en çok girinti düzeyi (0 girintisiz) */
export const MAX_INDENT = 2;

export interface Para {
  style: ParaStyle;
  /** Girinti düzeyi, 0 … `MAX_INDENT`. Yalnız madde (`ul`, `ol`) girintili olabilir; ötekinde hep 0 */
  indent: number;
  /** Paragrafın metni, satır içi biçimiyle (./markup.ts), işaretsiz. Paragrafın içinde tek satır sonu olabilir */
  text: string;
}

const FORMAT_LIST: readonly { style: ParaStyle; label: Readonly<Record<UiLang, string>>; key: string }[] = [
  { style: "h1", label: { tr: "Başlık 1", en: "Heading 1" }, key: "1" },
  { style: "h2", label: { tr: "Başlık 2", en: "Heading 2" }, key: "2" },
  { style: "h3", label: { tr: "Başlık 3", en: "Heading 3" }, key: "3" },
  { style: "h4", label: { tr: "Başlık 4", en: "Heading 4" }, key: "4" },
  { style: "p1", label: { tr: "Paragraf 1", en: "Paragraph 1" }, key: "5" },
  { style: "p2", label: { tr: "Paragraf 2", en: "Paragraph 2" }, key: "6" },
  { style: "p3", label: { tr: "Paragraf 3", en: "Paragraph 3" }, key: "7" },
  { style: "mono", label: { tr: "Eş aralıklı", en: "Monospace" }, key: "8" },
];

/** Biçim listesi `lang` dilindeki adlarıyla (düzenleyici `paraFormats(UI_LANG)` kullanır) */
export const paraFormats = (lang: UiLang): readonly { style: ParaStyle; label: string; key: string }[] => FORMAT_LIST.map(({ style, label, key }) => ({ style, label: label[lang], key }));

/**
 * Araç çubuğunun biçim listesi, sırasıyla. `key`: kısayolun rakamı (⌘/Ctrl + Alt + rakam). Alıntı ve listeler bu
 * listede değil, kendi düğmelerindedir.
 */
export const PARA_FORMATS: readonly { style: ParaStyle; label: string; key: string }[] = paraFormats("tr");

export const isListStyle = (style: ParaStyle): style is "ul" | "ol" => style === "ul" || style === "ol";

export const isHeadingStyle = (style: ParaStyle): style is "h1" | "h2" | "h3" | "h4" => style === "h1" || style === "h2" || style === "h3" || style === "h4";

/* İşaretten sonraki boşluk ve metin isteğe bağlıdır: boş biçimli paragraf (yazılmayı bekleyen başlık) işaretiyle kalır */
const HEADING = /^(#{1,4})(?: ([\s\S]*))?$/;
const STYLED = /^#(p1|p3|mono)(?: ([\s\S]*))?$/;
const QUOTE = /^>(?: ([\s\S]*))?$/;
const ITEM = /^( *)(-|#\d{1,3})(?: ([\s\S]*))?$/;
/** İşaretsiz paragrafın başında ters bölüyle yazılan harfler */
const ESCAPED = /^\\([#>\\-])/;
/** İşaretsiz paragrafın kaçış isteyen başı: işaret harfi ya da (kaçış sanılmasın diye) ters bölünün kendisi */
const NEEDS_ESCAPE = /^[#>\\-]/;

const HEADINGS: readonly ParaStyle[] = ["h1", "h2", "h3", "h4"];

/** Tek bir paragrafın okunuşu; boş işaretsiz paragraf `null` */
const readPara = (chunk: string): Para | null => {
  const item = ITEM.exec(chunk.replace(/\s+$/, ""));
  if (item) {
    return { style: item[2] === "-" ? "ul" : "ol", indent: Math.min(MAX_INDENT, Math.floor(item[1].length / 2)), text: (item[3] ?? "").trim() };
  }
  const trimmed = chunk.trim();
  if (!trimmed) return null;
  const heading = HEADING.exec(trimmed);
  if (heading) return { style: HEADINGS[heading[1].length - 1], indent: 0, text: (heading[2] ?? "").trim() };
  const styled = STYLED.exec(trimmed);
  if (styled) return { style: styled[1] as ParaStyle, indent: 0, text: (styled[2] ?? "").trim() };
  const quote = QUOTE.exec(trimmed);
  if (quote) return { style: "quote", indent: 0, text: (quote[1] ?? "").trim() };
  return { style: "p2", indent: 0, text: trimmed.replace(ESCAPED, "$1") };
};

/**
 * Değeri paragraflarına ayırır. Boş bir satırla (içinde yalnız boşluk olan satır da boştur) ayrılır; boş işaretsiz
 * paragraf atılır, boş biçimli paragraf kalır (düzenleyicide yazılmayı bekleyen başlık).
 */
export const parseParas = (value: string): Para[] => {
  const out: Para[] = [];
  for (const chunk of value.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const para = readPara(chunk);
    if (para) out.push(para);
  }
  return out;
};

/**
 * Değerin biçim işaretleri atılmış yazısı: paragrafların metinleri, aralarında boşlukla. Kısa gösterimler içindir
 * (katmanlar listesindeki özet): "# Kiralama rehberi" değil "Kiralama rehberi". Satır içi biçim (`*vurgu*`) kalır;
 * onu `plain` (./markup.ts) atar.
 */
export const parasText = (value: string): string =>
  parseParas(value)
    .map((para) => para.text)
    .filter(Boolean)
    .join(" ");

/** Paragrafların işaretli yazımı: `parseParas`'ın tersi */
export const serializeParas = (paras: readonly Para[]): string => {
  /** Numaralı maddelerin her girinti düzeyindeki sırası: liste dışındaki paragraf sıfırlar */
  const counters: number[] = [];
  return paras
    .map((para) => {
      const text = para.text.replace(/\r\n?/g, "\n");
      if (!isListStyle(para.style)) counters.length = 0;
      switch (para.style) {
        case "h1":
        case "h2":
        case "h3":
        case "h4":
          return `${"#".repeat(Number(para.style.slice(1)))} ${text}`;
        case "p1":
        case "p3":
        case "mono":
          return `#${para.style} ${text}`;
        case "quote":
          return `> ${text}`;
        case "ul":
        case "ol": {
          const indent = Math.min(MAX_INDENT, Math.max(0, Math.floor(para.indent)));
          counters.length = indent + 1;
          if (para.style === "ul") {
            counters[indent] = 0;
            return `${"  ".repeat(indent)}- ${text}`;
          }
          counters[indent] = (counters[indent] ?? 0) + 1;
          return `${"  ".repeat(indent)}#${counters[indent]} ${text}`;
        }
        case "p2": {
          const plain = text.replace(/^\s+/, "");
          return NEEDS_ESCAPE.test(plain) ? `\\${plain}` : plain;
        }
      }
    })
    .join("\n\n");
};

/** Bütün paragraflar işaretsiz mi: metin önceki biçimdedir ve önceki gibi çizilir */
export const isPlain = (paras: readonly Para[]): boolean => paras.every((para) => para.style === "p2");

/* ─── Çizim: paragrafların ögeleri ve liste ağacı (Metin bloğu ve yerinde yazma aynısını kurar) ─── */

/** Paragraf biçiminin ögesi. Madde listenin (`ul`, `ol`) içindeki `li`'dir */
export const PARA_TAG: Readonly<Record<ParaStyle, "h1" | "h2" | "h3" | "h4" | "p" | "blockquote" | "li">> = {
  h1: "h1",
  h2: "h2",
  h3: "h3",
  h4: "h4",
  p1: "p",
  p2: "p",
  p3: "p",
  mono: "p",
  quote: "blockquote",
  ul: "li",
  ol: "li",
};

/** Listenin (`ul`, `ol`) sınıfı */
export const LIST_CLASS = "pf-list";

/** Bir liste ve maddeleri; her madde paragrafın sırası ve maddenin içindeki (girintili) listeler */
export interface ParaList {
  tag: "ul" | "ol";
  items: { index: number; lists: ParaList[] }[];
}

/**
 * Paragrafların çizim ağacı: liste dışı paragraf kendi sırasıdır (sayı), art arda gelen maddeler tek listedir,
 * girintili madde üstündeki maddenin içinde iç içe listedir. Madde üstündeki maddeden en çok bir düzey derin çizilir;
 * türü değişen madde (işaretliden numaralıya) aynı düzeyde yeni bir liste başlatır.
 */
export const paraTree = (paras: readonly { style: ParaStyle; indent: number }[]): (number | ParaList)[] => {
  const out: (number | ParaList)[] = [];
  /** Açık listeler, düzey sırasıyla */
  const open: ParaList[] = [];
  paras.forEach((para, index) => {
    const style = para.style;
    if (!isListStyle(style)) {
      open.length = 0;
      out.push(index);
      return;
    }
    const depth = Math.min(Math.max(0, para.indent), open.length);
    open.length = Math.min(open.length, depth + 1);
    if (open[depth] && open[depth].tag !== style) open.length = depth;
    let list = open[depth];
    if (!list) {
      list = { tag: style, items: [] };
      if (depth === 0) out.push(list);
      else {
        const parent = open[depth - 1].items;
        parent[parent.length - 1].lists.push(list);
      }
      open[depth] = list;
    }
    list.items.push({ index, lists: [] });
  });
  return out;
};
