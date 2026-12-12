/*
 * Yapılı alanların testleri: sadeleştirme (`prune`), gizli girdinin okunması ve hata yolunun insanlar için adı.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { BLOCK_TYPE, blankValue, pathLabel, prune, readStructured, structuredText, type ValueDef } from "./structured";

const CARD: ValueDef = {
  type: "object",
  fields: [
    { name: "title", type: "text", label: "Başlık" },
    { name: "count", type: "number", label: "Sayı" },
    { name: "cover", type: "image", label: "Görsel" },
    { name: "cta", type: "link", label: "Düğme" },
    { name: "featured", type: "boolean", label: "Öne çıkar" },
  ],
};
const CARDS: ValueDef = { name: "cards", label: "Kartlar", type: "list", item: CARD };
const SECTIONS: ValueDef = {
  name: "sections",
  label: "Bölümler",
  type: "blocks",
  blocks: [
    { name: "hero", label: "Giriş", fields: [{ name: "heading", type: "text", label: "Başlık" }, { name: "items", type: "list", label: "Ögeler", item: { type: "text" } }] },
    { name: "divider", label: "Ayraç", fields: [] },
  ],
};

test("metin, sayı, kutu: boş atılır, sayı metni çevrilir, çevrilemeyen olduğu gibi kalır", () => {
  assert.equal(prune({ type: "text" }, "  "), undefined);
  assert.equal(prune({ type: "text" }, " a "), " a ");
  assert.equal(prune({ type: "number" }, "12,5"), 12.5);
  assert.equal(prune({ type: "number" }, ""), undefined);
  assert.equal(prune({ type: "number" }, "on iki"), "on iki");
  assert.equal(prune({ type: "boolean" }, false), false);
  assert.equal(prune({ type: "boolean" }, "on"), undefined);
  assert.equal(prune({ type: "select" }, " Yeni "), "Yeni");
  assert.equal(prune({ type: "file" }, "public/katalog.pdf"), "public/katalog.pdf");
});

test("görsel ve bağlantı: adres yoksa atılır; boş parçalar yazılmaz, ölçü kalır", () => {
  assert.equal(prune({ type: "image" }, { src: " ", alt: "x" }), undefined);
  assert.deepEqual(prune({ type: "image" }, { src: "/a.jpg", alt: "", width: 10, height: 5, extra: 1 }), { src: "/a.jpg", width: 10, height: 5 });
  assert.deepEqual(prune({ type: "link" }, { href: "/x", label: "", newTab: false }), { href: "/x" });
  assert.deepEqual(prune({ type: "link" }, { href: "/x", label: "Git", newTab: true }), { href: "/x", label: "Git", newTab: true });
});

test("nesne listesi: şema sırası, fazladan anahtar düşer, bütünüyle boş öge atılır", () => {
  const value = [
    { featured: true, extra: "x", title: "Bir", count: "3", cover: { src: "/1.jpg", alt: "" }, cta: { href: "", label: "" } },
    { title: "", count: "", cover: { src: "", alt: "" }, cta: { href: "", label: "" } },
  ];
  assert.deepEqual(prune(CARDS, value), [{ title: "Bir", count: 3, cover: { src: "/1.jpg" }, featured: true }]);
  assert.equal(prune(CARDS, []), undefined);
  // Kutu `false` da bir değerdir: öge boş sayılmaz
  assert.deepEqual(prune(CARDS, [{ featured: false }]), [{ featured: false }]);
});

test("blok listesi: tür kalır, alanı olmayan blok da kalır, bilinmeyen tür düşer", () => {
  const value = [
    { [BLOCK_TYPE]: "hero", heading: "Merhaba", items: ["a", "", "b"], stray: 1 },
    { [BLOCK_TYPE]: "divider" },
    { [BLOCK_TYPE]: "gone", heading: "x" },
    "bozuk",
  ];
  assert.deepEqual(prune(SECTIONS, value), [{ type: "hero", heading: "Merhaba", items: ["a", "b"] }, { type: "divider" }]);
});

test("gizli girdi: kayıttaki değerin JSON'u ve okunması; ara hâller aynı değere iner", () => {
  const stored = [{ title: "Bir", count: 3 }];
  assert.equal(structuredText(CARDS, stored), '[{"title":"Bir","count":3}]');
  assert.equal(structuredText(CARDS, undefined), "null");
  const edited = JSON.stringify([{ title: "Bir", count: "3", cover: { src: "", alt: "" }, cta: { href: "", label: "" } }]);
  assert.deepEqual(readStructured(CARDS, edited), { value: stored });
  assert.deepEqual(readStructured(CARDS, ""), { value: undefined });
  assert.deepEqual(readStructured(CARDS, "{bozuk"), { error: true });
});

test("boş değer: türüne göre; blok listesinde verilen türle", () => {
  assert.deepEqual(blankValue(SECTIONS, "hero"), { type: "hero" });
  assert.deepEqual(blankValue(CARD), {});
  assert.deepEqual(blankValue({ type: "image" }), { src: "", alt: "" });
  assert.equal(blankValue({ type: "boolean" }), false);
  assert.equal(blankValue({ type: "text" }), "");
});

test("hata yolu: iç içe nesne, liste ve blok alanları insanlar için", () => {
  const fields = [CARDS, SECTIONS, { name: "faq", label: "Sorular", type: "list", item: { type: "object", fields: [{ name: "answer", type: "text", label: "Cevap" }] } }];
  assert.equal(pathLabel(fields, "cards[1].cover.src"), "Kartlar, 2. öge, Görsel, src");
  assert.equal(pathLabel(fields, "sections[0].heading"), "Bölümler, 1. öge, Başlık");
  assert.equal(pathLabel(fields, "sections[2].items[3]"), "Bölümler, 3. öge, Ögeler, 4. öge");
  assert.equal(pathLabel(fields, "faq[2].answer"), "Sorular, 3. öge, Cevap");
  assert.equal(pathLabel(fields, "cards"), "Kartlar");
  assert.equal(pathLabel(fields, "unknown[0]"), undefined);
  assert.equal(pathLabel(fields, undefined), undefined);
});

test("hata yolu, iki dilde: Türkçe varsayılandır; İngilizcede ögenin sırası İngilizce, alanların adları şemadan", () => {
  const fields = [CARDS, SECTIONS];
  assert.equal(pathLabel(fields, "cards[1].cover.src", "tr"), "Kartlar, 2. öge, Görsel, src");
  assert.equal(pathLabel(fields, "cards[1].cover.src", "en"), "Kartlar, item 2, Görsel, src");
  assert.equal(pathLabel(fields, "sections[2].items[3]", "en"), "Bölümler, item 3, Ögeler, item 4");
  assert.equal(pathLabel(fields, "cards", "en"), "Kartlar");
  assert.equal(pathLabel(fields, "unknown[0]", "en"), undefined);
});

test("karşılaştırma: düzenleyicinin ara hâlleri kayıttaki değerle aynı metne iner (formun değişiklik izlemesi)", () => {
  const stored = [{ title: "Bir", count: 3 }];
  const loaded = structuredText(CARDS, stored);
  // Yazılıp geri silinen sayı metin olarak durur, eklenip boş bırakılan kart ve boş alt alan iz bırakmaz
  assert.equal(structuredText(CARDS, [{ title: "Bir", count: "3", cover: { src: "", alt: "" } }, {}]), loaded);
  assert.equal(structuredText(CARDS, [{ title: "Bir ", count: 3 }]), '[{"title":"Bir ","count":3}]');
  assert.notEqual(structuredText(CARDS, [{ title: "Bir", count: 3, featured: false }]), loaded);
});
