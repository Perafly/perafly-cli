/*
 * Panelin bilgi mimarisinin testleri: sitenin tarifi (`NAV`) ile rolün okuyabildiği koleksiyonların birleşmesi ve kayıt
 * düzenleyicisinin kartları.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { CONTENT_SECTION, formGroups, resolveNav, sectionOf, type NavCollection, type NavSection } from "./admin";

const list = (name: string, label?: string): NavCollection => ({ name, label: label ?? null, kind: "list" });
const single = (name: string, label?: string): NavCollection => ({ name, label: label ?? null, kind: "single" });

const STORE: NavSection = { id: "store", label: "Mağaza", items: [{ collection: "products", label: "Ürünler" }, { collection: "orders" }] };
const INBOX: NavSection = { id: "inbox", label: "Talepler", group: "audience", items: [{ collection: "requests" }] };

test("tarifsiz site: listeler İçerik bölümünde, tekiller ayarlarda, gizli koleksiyon hiçbir yerde", () => {
  const nav = resolveNav([], [list("services", "Hizmetler"), single("settings", "Site ayarları"), list("pages"), list("posts")], ["pages"]);
  assert.deepEqual(nav.sections.map((section) => section.id), [CONTENT_SECTION]);
  assert.deepEqual(nav.sections[0].items.map((entry) => [entry.collection, entry.label, entry.href]), [
    ["services", "Hizmetler", "/admin/content/services"],
    ["posts", "posts", "/admin/content/posts"],
  ]);
  assert.equal(nav.sections[0].href, "/admin/sections/content");
  assert.deepEqual(nav.settings, [{ collection: "settings", label: "Site ayarları", single: true, href: "/admin/content/settings/single" }]);
  assert.deepEqual(nav.problems, []);
});

test("tarif: bölümler sırasıyla, ögenin adı tariften; okunamayan koleksiyon atlanır, boş bölüm görünmez", () => {
  const nav = resolveNav([STORE, INBOX], [list("products", "products"), list("services", "Hizmetler")]);
  // Siparişler ve talepler bu rolde okunamıyor: Mağaza tek ögeyle kalır, Talepler görünmez
  assert.deepEqual(nav.sections.map((section) => [section.id, section.group, section.items.map((entry) => entry.label)]), [
    ["store", "site", ["Ürünler"]],
    ["content", "site", ["Hizmetler"]],
  ]);
  assert.deepEqual(nav.problems, []);
  assert.equal(sectionOf(nav, "products")?.id, "store");
  assert.equal(sectionOf(nav, "requests"), null);
});

test("tarif: grup, açıklama ve tekil koleksiyonun bölümde durması", () => {
  const sections: NavSection[] = [INBOX, { id: "site-content", label: "Sayfa içeriği", description: " Ana sayfanın metinleri. ", items: [{ collection: "home" }] }];
  const nav = resolveNav(sections, [list("requests", "Talepler"), single("home", "Ana sayfa"), single("settings")]);
  assert.deepEqual(nav.sections.map((section) => [section.id, section.group, section.description]), [
    ["inbox", "audience", ""],
    ["site-content", "site", "Ana sayfanın metinleri."],
  ]);
  assert.deepEqual(nav.sections[1].items, [{ collection: "home", label: "Ana sayfa", single: true, href: "/admin/content/home/single" }]);
  // Bölüme konan tekil ayarlarda yinelenmez
  assert.deepEqual(nav.settings.map((entry) => entry.collection), ["settings"]);
});

test("hatalar: geçersiz ya da yinelenen bölüm kimliği, iki bölümde geçen koleksiyon", () => {
  const sections: NavSection[] = [
    { id: "Mağaza", label: "Mağaza", items: [{ collection: "products" }] },
    STORE,
    { id: "store", label: "İkinci", items: [{ collection: "discounts" }] },
    { id: "other", label: "Öteki", items: [{ collection: "orders" }, { collection: "discounts" }] },
  ];
  const nav = resolveNav(sections, [list("products"), list("orders"), list("discounts")]);
  assert.deepEqual(nav.sections.map((section) => [section.id, section.items.map((entry) => entry.collection)]), [
    ["store", ["products", "orders"]],
    ["other", ["discounts"]],
  ]);
  assert.equal(nav.problems.length, 3);
});

test("site İçerik bölümünü kendisi tanımlarsa kalan listeler onun sonuna eklenir", () => {
  const nav = resolveNav([{ id: CONTENT_SECTION, label: "Yazılar", items: [{ collection: "posts" }] }], [list("authors"), list("posts")]);
  assert.deepEqual(nav.sections.map((section) => [section.label, section.items.map((entry) => entry.collection)]), [["Yazılar", ["posts", "authors"]]]);
});

const FIELDS = [
  { name: "title", type: "text", label: "Başlık" },
  { name: "cover", type: "image" },
  { name: "price", type: "number" },
  { name: "body", type: "richtext", label: "Açıklama" },
  { name: "gallery", type: "image" },
  { name: "faq", type: "list", label: "" },
  { name: "sections", type: "blocks", label: "Bölümler" },
];

test("kartlar: tarif yoksa türe göre; kartların sırası ilk alanlarının sırası", () => {
  assert.deepEqual(formGroups(FIELDS), [
    { label: "Ayrıntılar", fields: ["title", "price"] },
    { label: "Görseller", fields: ["cover", "gallery"] },
    { label: "Açıklama", fields: ["body"] },
    { label: "faq", fields: ["faq"] },
    { label: "Bölümler", fields: ["sections"] },
  ]);
  assert.deepEqual(formGroups([]), []);
});

test("kartlar: tarif varsa o; bilinmeyen ad atılır, yinelenen bir kez, kalanlar Diğer'e", () => {
  const groups = formGroups(FIELDS, { groups: [{ label: "Ürün", fields: ["title", "nope", "price"] }, { label: "Boş", fields: ["title"] }, { label: "Medya", fields: ["cover", "gallery"] }] });
  assert.deepEqual(groups, [
    { label: "Ürün", fields: ["title", "price"] },
    { label: "Medya", fields: ["cover", "gallery"] },
    { label: "Diğer", fields: ["body", "faq", "sections"] },
  ]);
});
