/*
 * Eski biçimden geçişin testleri (`BlockMeta.upgrade`): metinleri ayarlarında taşıyan eski bölüm, okunurken yuvalı
 * biçime geçer; yuvası olan blok geçmez; yeni blok ve şablon da aynı yoldan kurulur.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createBlock, normalizeDoc, seedBlock } from "./normalize";
import { parseParas } from "./paras";
import type { AnyMeta, Catalog, Props } from "./types";
import { legacy, plainParas } from "./upgrade";

/** Eski hâlinde başlığı ve düğmesi ayarlarında duran bölüm; bugün ikisi de yuvasında */
const LEGACY = { title: "Neden biz?", buttonLabel: "Teklif al", buttonHref: "/teklif-al" };

const metas: AnyMeta[] = [
  {
    type: "promo",
    label: "Tanıtım",
    group: "section",
    root: true,
    fields: [{ type: "select", name: "align", label: "Hiza", options: [{ value: "left", label: "Sol" }, { value: "center", label: "Orta" }] }],
    defaults: { align: "left" },
    slots: [
      { name: "content", label: "Metin" },
      { name: "actions", label: "Düğmeler", accepts: ["button"] },
    ],
    upgrade: (raw: Props) => {
      const old = { ...LEGACY, ...raw };
      const title = String(old.title);
      const label = String(old.buttonLabel);
      return {
        props: raw,
        slots: {
          content: title ? [{ type: "heading", props: { text: title } }] : [],
          actions: label ? [{ type: "button", props: { label, href: old.buttonHref } }] : [],
        },
      };
    },
  },
  {
    type: "heading",
    label: "Başlık",
    group: "element",
    main: "text",
    fields: [{ type: "text", name: "text", label: "Metin" }],
    defaults: { text: "Başlık" },
  },
  {
    type: "button",
    label: "Düğme",
    group: "element",
    main: "label",
    fields: [
      { type: "text", name: "label", label: "Metin" },
      { type: "url", name: "href", label: "Adres" },
    ],
    defaults: { label: "Düğme", href: "" },
  },
];
const catalog: Catalog = new Map(metas.map((meta) => [meta.type, meta]));

test("yuvası olmayan eski blok okunurken yuvalı biçime geçer", () => {
  const raw = { v: 1, blocks: [{ id: "home-promo", type: "promo", props: { title: "Kendi başlığım", align: "center" } }] };
  const { doc, dropped } = normalizeDoc(raw, catalog);
  assert.equal(dropped, 0);
  const [block] = doc.blocks;
  assert.deepEqual(block.props, { align: "center" });
  assert.deepEqual(block.slots, {
    content: [{ id: "home-promo-0", type: "heading", props: { text: "Kendi başlığım" } }],
    actions: [{ id: "home-promo-1", type: "button", props: { label: "Teklif al", href: "/teklif-al" } }],
  });
});

test("geçiş belirlenimcidir: aynı belge her okunuşta aynı kimlikleri verir", () => {
  const raw = { v: 1, blocks: [{ id: "promo-a", type: "promo", props: {} }, { id: "promo-b", type: "promo", props: { buttonLabel: "" } }] };
  const first = normalizeDoc(raw, catalog).doc;
  assert.deepEqual(normalizeDoc(raw, catalog).doc, first);
  // Boşaltılmış eski düğme taşınmaz; ikinci okumada belge (artık yuvalı) aynı kalır
  assert.deepEqual(first.blocks[1].slots?.actions, []);
  assert.deepEqual(normalizeDoc(first, catalog).doc, first);
});

test("yuvası olan blok geçmez: kişinin boşalttığı yuva boş kalır", () => {
  const raw = { v: 1, blocks: [{ id: "promo-c", type: "promo", props: { title: "Eski" }, slots: { content: [], actions: [] } }] };
  const [block] = normalizeDoc(raw, catalog).doc.blocks;
  assert.deepEqual(block.slots, { content: [], actions: [] });
});

test("yeni blok ve yuvasız şablon geçişten kurulur", () => {
  let n = 0;
  const id = () => `b${String(n++).padStart(3, "0")}`;
  const fresh = createBlock(catalog, "promo", id);
  assert.equal(fresh?.slots?.content[0].props.text, "Neden biz?");
  assert.equal(fresh?.slots?.actions[0].props.label, "Teklif al");
  const seeded = seedBlock(catalog, { type: "promo", props: { title: "Şablon başlığı", buttonLabel: "" } }, id);
  assert.equal(seeded?.slots?.content[0].props.text, "Şablon başlığı");
  assert.deepEqual(seeded?.slots?.actions, []);
  // Tarif yuvalarını kendisi veriyorsa geçiş çağrılmaz
  const given = seedBlock(catalog, { type: "promo", slots: { content: [{ type: "heading", props: { text: "Elle" } }] } }, id);
  assert.equal(given?.slots?.content[0].props.text, "Elle");
  assert.deepEqual(given?.slots?.actions, []);
});

test("geçişin kurduğu blok da yuvanın kurallarına uyar", () => {
  const raw = { v: 1, blocks: [{ id: "promo-d", type: "promo", props: {} }] };
  const [block] = normalizeDoc(raw, catalog).doc.blocks;
  assert.ok(block.slots?.actions.every((child) => child.type === "button"));
});

test("eski ayar türü tutmuyorsa ya da yazılmamışsa eski varsayılan gelir", () => {
  const defaults = { title: "Varsayılan", count: 3, on: true, items: ["a"] };
  assert.deepEqual(legacy({}, defaults), defaults);
  assert.deepEqual(legacy({ title: "", count: "4", on: null, items: { 0: "x" }, extra: 1 }, defaults), { title: "", count: 3, on: true, items: ["a"] });
  assert.deepEqual(legacy({ title: "Yazılan", count: 0, on: false, items: [] }, defaults), { title: "Yazılan", count: 0, on: false, items: [] });
});

test("eski düz metin metin bloğuna biçimsiz paragraflar olarak geçer", () => {
  assert.equal(plainParas("Tek paragraf"), "Tek paragraf");
  assert.equal(plainParas("Bir\r\n\r\n  İki *vurgu*\nsatır  \n\n\n"), "Bir\n\nİki *vurgu*\nsatır");
  const value = plainParas("- liste değil\n\n# başlık değil\n\n> alıntı değil\n\n\\ ters bölü\n\n  - girintili");
  const paras = parseParas(value);
  assert.deepEqual(
    paras.map((para) => para.style),
    ["p2", "p2", "p2", "p2", "p2"],
  );
  assert.deepEqual(
    paras.map((para) => para.text),
    ["- liste değil", "# başlık değil", "> alıntı değil", "\\ ters bölü", "- girintili"],
  );
  assert.equal(plainParas("  \n\n "), "");
});
