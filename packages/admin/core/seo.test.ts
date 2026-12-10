/* Arama görünümü raporunun testleri: sayfa ayarlarının ve belgedeki görsellerin sayımı. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { seoReport, type SeoInput } from "./seo";
import type { AnyMeta, Block, Catalog } from "./types";

const metas: AnyMeta[] = [
  { type: "image", label: "Görsel", group: "element", fields: [{ type: "image", name: "image", label: "Görsel" }, { type: "text", name: "caption", label: "Yazı" }], defaults: { image: { src: "", alt: "" }, caption: "" } },
  {
    type: "gallery",
    label: "Galeri",
    group: "section",
    root: true,
    fields: [{ type: "list", name: "tiles", label: "Karolar", fields: [{ type: "image", name: "image", label: "Görsel" }, { type: "text", name: "caption", label: "Yazı" }] }],
    defaults: { tiles: [] },
    slots: [{ name: "content", label: "İçerik" }],
  },
];
const catalog: Catalog = new Map(metas.map((meta) => [meta.type, meta]));

const image = (id: string, src: string, alt: string): Block => ({ id, type: "image", props: { image: { src, alt }, caption: "" } });

const page = (path: string, blocks: Block[], settings: Partial<SeoInput> = {}): SeoInput => ({
  path,
  name: path,
  title: "Başlık",
  description: "Açıklama",
  image: "",
  noindex: false,
  doc: { v: 1, blocks },
  ...settings,
});

test("görseller: alan, liste alt alanı ve yuvadaki bloklar sayılır; adresi boş görsel ve tanınmayan tür sayılmaz", () => {
  const gallery: Block = {
    id: "g",
    type: "gallery",
    props: { tiles: [{ image: { src: "/a.jpg", alt: "A" }, caption: "" }, { image: { src: "/b.jpg", alt: " " }, caption: "" }, { image: { src: "", alt: "" }, caption: "" }, "bozuk"] },
    slots: { content: [image("i1", "/c.jpg", ""), image("i2", "/d.jpg", "D"), { id: "x", type: "bilinmeyen", props: { image: { src: "/e.jpg", alt: "" } } }] },
  };
  const report = seoReport([page("/", [gallery])], catalog);
  assert.deepEqual(report.pages[0], { path: "/", name: "/", title: true, description: true, image: false, noindex: false, images: 4, emptyAlt: 2 });
  assert.deepEqual(report.alt, { done: 2, total: 4 });
});

test("sayfa ayarları: eksik açıklama sayılır, arama motorlarına kapalı sayfa toplamın dışındadır", () => {
  const report = seoReport(
    [page("/", [], { image: "/kapak.jpg" }), page("/hakkimizda", [], { description: "  " }), page("/gizli", [], { title: "", noindex: true }), page("/iletisim", [])],
    catalog,
  );
  assert.deepEqual(report.metadata, { done: 2, total: 3 });
  assert.deepEqual(report.pages.map((row) => [row.path, row.title, row.description, row.image, row.noindex]), [
    ["/", true, true, true, false],
    ["/hakkimizda", true, false, false, false],
    ["/gizli", false, true, false, true],
    ["/iletisim", true, true, false, false],
  ]);
  assert.deepEqual(report.alt, { done: 0, total: 0 });
});
