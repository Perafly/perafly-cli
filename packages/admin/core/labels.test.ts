/*
 * Çekirdeğin arayüze verdiği metinler iki dildedir: `tr` bugünkü metnin aynısıdır, `en` İngilizcedir. Metin üreten
 * işlevler dili parametre alır (varsayılan `tr`); seçenek listeleri dışa Türkçe adlarıyla bugünkü biçiminde açılır
 * (sitenin blok tanımları onları seçenek olarak kullanır), arayüz aynı listeyi kendi dilinde bir işlevden alır.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { EFFECTS, FITS, IMAGE_BLENDS, SHAPES, effects, fits, imageBlends, shapes } from "./image";
import { UI_LANGS, type UiLang } from "./lang";
import { ARTS, FILTERS, THEMES, arts, filters, themes } from "./look";
import { HIGHLIGHTS, highlights } from "./markup";
import { EASES, MOTION_ON, MOTION_PRESETS, eases, motionKinds, motionLabel, motionPresets } from "./motion";
import { PARA_FORMATS, paraFormats } from "./paras";
import { pathProblemIn, type PathRules } from "./paths";
import { SAVED_FALLBACK, normalizeSaved } from "./saved";
import { FONT_PACKS, FONTS, PALETTE_LABELS, fontPacks, fonts, paletteLabels } from "./theme";
import type { AnyMeta, Catalog } from "./types";

/**
 * Her liste: dışa açılan Türkçe hâli, dilden üreten işlevi ve ögelerinin metin taşıyan alanları (`keys`; ögesi düz
 * metin olan listede boş). `unique`: bir dilde iki öge aynı adı taşımaz.
 */
const LISTS: { name: string; constant: readonly unknown[]; of: (lang: UiLang) => readonly unknown[]; keys: string[]; unique: boolean }[] = [
  { name: "FITS", constant: FITS, of: fits, keys: ["label"], unique: true },
  { name: "SHAPES", constant: SHAPES, of: shapes, keys: ["label"], unique: true },
  { name: "EFFECTS", constant: EFFECTS, of: effects, keys: ["label", "hint"], unique: true },
  { name: "IMAGE_BLENDS", constant: IMAGE_BLENDS, of: imageBlends, keys: ["label"], unique: true },
  { name: "THEMES", constant: THEMES, of: themes, keys: ["label"], unique: true },
  { name: "ARTS", constant: ARTS, of: arts, keys: ["label"], unique: true },
  { name: "FILTERS", constant: FILTERS, of: filters, keys: ["label"], unique: true },
  { name: "HIGHLIGHTS", constant: HIGHLIGHTS, of: highlights, keys: ["label"], unique: true },
  { name: "MOTION_ON", constant: MOTION_ON, of: motionKinds, keys: ["label", "hint"], unique: true },
  { name: "EASES", constant: EASES, of: eases, keys: ["label"], unique: true },
  // Hazır ayarların adları türlerine göre ayrılır ("Yüksel" hem görününce hem kaydırırken): aşağıda tür tür denetlenir
  { name: "MOTION_PRESETS", constant: MOTION_PRESETS, of: motionPresets, keys: ["label"], unique: false },
  // Türler birden çok yazı tipinde aynıdır ("Geometrik")
  { name: "FONTS", constant: FONTS, of: fonts, keys: ["kind"], unique: false },
  { name: "FONT_PACKS", constant: FONT_PACKS, of: fontPacks, keys: ["name"], unique: true },
  { name: "PALETTE_LABELS", constant: PALETTE_LABELS, of: paletteLabels, keys: [], unique: true },
];

const textsOf = (item: unknown, keys: string[]): string[] => (typeof item === "string" ? [item] : keys.map((key) => String((item as Record<string, unknown>)[key])));

/** Ögenin metin olmayan alanları: değer, anahtar, yol, hâl, sıra */
const restOf = (item: unknown, keys: string[]): unknown =>
  typeof item === "string" ? null : Object.fromEntries(Object.entries(item as Record<string, unknown>).filter(([key]) => !keys.includes(key)));

test("dışa açılan listeler Türkçedir; işlev iki dilde aynı ögeleri, yalnız metinleri farklı verir", () => {
  for (const { name, constant, of, keys, unique } of LISTS) {
    const tr = of("tr");
    const en = of("en");
    assert.deepEqual(tr, constant, name);
    assert.ok(tr.length > 0, name);
    assert.equal(en.length, tr.length, name);
    tr.forEach((item, index) => {
      assert.deepEqual(restOf(en[index], keys), restOf(item, keys), `${name}[${index}]`);
      for (const text of [...textsOf(item, keys), ...textsOf(en[index], keys)]) assert.ok(text.trim().length > 0, `${name}[${index}]`);
    });
    if (unique) {
      for (const lang of UI_LANGS) {
        const names = of(lang).flatMap((item) => textsOf(item, keys));
        assert.equal(new Set(names).size, names.length, `${name} (${lang})`);
      }
    }
  }
  for (const { on } of MOTION_ON) {
    for (const lang of UI_LANGS) {
      const presets = motionPresets(lang).filter((preset) => preset.on === on);
      assert.equal(new Set(presets.map((preset) => preset.label)).size, presets.length, `${on} (${lang})`);
    }
  }
});

test("Türkçe adlar değişmedi, İngilizceleri yerinde", () => {
  assert.deepEqual(FITS.map((item) => item.label), ["Sığdır", "Doldur", "Şekil"]);
  assert.deepEqual(fits("en").map((item) => item.label), ["Fit", "Fill", "Shape"]);
  assert.deepEqual(THEMES.map((item) => item.label).slice(0, 3), ["En açık 1", "En açık 2", "Açık 1"]);
  assert.deepEqual([...PALETTE_LABELS], ["En açık", "Açık", "Vurgu", "Koyu", "En koyu"]);
  assert.deepEqual(paletteLabels("en"), ["Lightest", "Light", "Accent", "Dark", "Darkest"]);
  assert.deepEqual(HIGHLIGHTS.map((item) => item.label), ["Fosforlu kalem", "Kalın alt çizgi", "Dalgalı alt çizgi", "Çerçeve", "Yuvarlak çerçeve", "Üstünü çiz"]);
  assert.deepEqual(PARA_FORMATS.map((item) => item.label), ["Başlık 1", "Başlık 2", "Başlık 3", "Başlık 4", "Paragraf 1", "Paragraf 2", "Paragraf 3", "Eş aralıklı"]);
  assert.deepEqual(FONT_PACKS.map((pack) => pack.name), ["Endüstriyel", "Yalın", "Geometrik", "Güçlü", "Teknik", "Afiş", "Klasik", "Dergi", "Kurumsal"]);
  assert.deepEqual(FONTS.map((font) => font.kind).slice(0, 3), ["Geometrik", "Yalın", "Yalın"]);
  assert.equal(EFFECTS[1].hint, "Yakınlaşma: üzerine gelince görsel yavaşça büyür");
  assert.equal(effects("en")[1].hint, "Zoom: the image slowly grows on hover");
  assert.equal(MOTION_PRESETS[0].label, "Belir");
  assert.equal(motionPresets("en")[0].label, "Pop");
});

test("tetikleyicinin adı: varsayılan Türkçe, `en` İngilizce", () => {
  assert.equal(motionLabel("appear"), "Görününce");
  assert.equal(motionLabel("appear", "tr"), "Görününce");
  assert.equal(motionLabel("appear", "en"), "On appear");
  assert.equal(motionLabel("follow", "en"), "Follow pointer");
});

const RULES: PathRules = { builtin: ["/", "/iletisim"], reserved: ["admin", "api"], templateParents: { "/hizmetlerimiz": "hizmet sayfalarına" } };

test("adres sorunu arayüzün dilinde; kural iki dilde aynı", () => {
  assert.equal(pathProblemIn(RULES, null), "Adres küçük harf, rakam ve tireden oluşur; Türkçe karakter ve boşluk içermez. Örnek: /kampanyalar");
  assert.equal(pathProblemIn(RULES, "/iletisim"), "Bu adres sitenin yerleşik bir sayfasına ait.");
  assert.equal(pathProblemIn(RULES, "/admin/x"), '"/admin" ile başlayan adresler site tarafından kullanılıyor.');
  assert.equal(pathProblemIn(RULES, "/hizmetlerimiz/vinc"), "/hizmetlerimiz altındaki adresler hizmet sayfalarına ayrılmıştır.");
  assert.match(pathProblemIn(RULES, null, "en") ?? "", /^A URL uses only lowercase letters/);
  assert.equal(pathProblemIn(RULES, "/iletisim", "en"), "This URL belongs to one of the site's built-in pages.");
  assert.equal(pathProblemIn(RULES, "/api", "en"), 'URLs starting with "/api" are used by the site.');
  assert.equal(pathProblemIn({ ...RULES, templateParents: { "/services": "service pages" } }, "/services/crane", "en"), "URLs under /services are reserved for service pages.");
  for (const path of ["/kampanyalar", "/a/b"]) {
    assert.equal(pathProblemIn(RULES, path), null);
    assert.equal(pathProblemIn(RULES, path, "en"), null);
  }
});

const catalog: Catalog = new Map<string, AnyMeta>([["band", { type: "band", label: "Bant", group: "section", root: true, fields: [], defaults: {} }]]);

test("adı olmayan kaydedilen bölüm arayüzün dilindeki varsayılan adı alır", () => {
  const raw = { v: 1, items: [{ id: "kayit1", block: { id: "bandaaa", type: "band", props: {} } }, { id: "kayit2", label: "Benim", block: { id: "bandbbb", type: "band", props: {} } }] };
  assert.deepEqual(normalizeSaved(raw, catalog).map((item) => item.label), ["Kaydedilen bölüm", "Benim"]);
  assert.deepEqual(normalizeSaved(raw, catalog, "en").map((item) => item.label), ["Saved section", "Benim"]);
  assert.deepEqual(SAVED_FALLBACK, { tr: "Kaydedilen bölüm", en: "Saved section" });
});
