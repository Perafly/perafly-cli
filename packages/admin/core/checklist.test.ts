/* "Başlarken" listelerinin testleri: maddeler sitenin durumundan çıkar. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { checklist, progress, type ChecklistInput } from "./checklist";

const EMPTY: ChecklistInput = { site: null, collections: [], settings: [], named: false, users: null };
const ALL = { settings: true, edit: true, publish: true };

test("düzenleyicisiz, içeriksiz site: yalnız hesap maddesi", () => {
  const groups = checklist(EMPTY);
  assert.deepEqual(groups.map((group) => [group.id, group.items.map((item) => [item.id, item.done])]), [["team", [["name", false]]]]);
  assert.deepEqual(progress(groups[0]), { done: 0, total: 1 });
});

test("site grubu: her madde kendi durumundan; eksik açıklama ve bekleyen yayın ipucuyla", () => {
  const [site] = checklist({ ...EMPTY, site: { saved: 3, unpublished: 2, nav: true, header: false, theme: true, described: { done: 4, total: 7 }, can: ALL } });
  assert.equal(site.id, "site");
  assert.deepEqual(site.items.map((item) => [item.id, item.done]), [
    ["header", false],
    ["styles", true],
    ["nav", true],
    ["content", true],
    ["seo", false],
    ["publish", false],
  ]);
  assert.match(site.items[4].hint ?? "", /7 sayfadan 3/);
  assert.match(site.items[5].hint ?? "", /2 sayfa/);
  assert.deepEqual(progress(site), { done: 3, total: 6 });
});

test("hiç kayıt yokken yayın maddesi tamam sayılmaz; her şey tamamken ipucu yoktur", () => {
  const untouched = checklist({ ...EMPTY, site: { saved: 0, unpublished: 0, nav: false, header: false, theme: false, described: { done: 5, total: 5 }, can: ALL } })[0];
  assert.equal(untouched.items.find((item) => item.id === "publish")?.done, false);
  assert.equal(untouched.items.find((item) => item.id === "seo")?.done, true);
  const done = checklist({ ...EMPTY, site: { saved: 2, unpublished: 0, nav: true, header: true, theme: true, described: { done: 5, total: 5 }, can: ALL } })[0];
  assert.deepEqual(progress(done), { done: 6, total: 6 });
  assert.ok(done.items.every((item) => item.hint === undefined));
});

test("içerik ve ekip grupları: tekil koleksiyonlar önce, kullanıcı maddesi yalnız yöneten rolde", () => {
  const groups = checklist({
    ...EMPTY,
    settings: [{ label: "Site ayarları", href: "/admin/content/settings/single", saved: true }],
    collections: [
      { label: "Hizmetler", href: "/admin/content/services", records: 5 },
      { label: "Yazılar", href: "/admin/content/posts", records: 0 },
    ],
    named: true,
    users: 1,
  });
  assert.deepEqual(groups.map((group) => group.id), ["content", "team"]);
  assert.deepEqual(groups[0].items.map((item) => [item.label, item.done]), [
    ["Site ayarları: bilgileri doldurun", true],
    ["Hizmetler: ilk kaydı ekleyin", true],
    ["Yazılar: ilk kaydı ekleyin", false],
  ]);
  assert.deepEqual(groups[1].items.map((item) => [item.id, item.done]), [["name", true], ["invite", false]]);
  assert.equal(new Set(groups[0].items.map((item) => item.id)).size, 3);
});

test("maddeler arayüzün dilinde: `en` İngilizce, varsayılan Türkçe; maddeler ve durumları aynı", () => {
  const input: ChecklistInput = {
    site: { saved: 3, unpublished: 1, nav: true, header: false, theme: true, described: { done: 4, total: 7 }, can: ALL },
    settings: [{ label: "Site settings", href: "/admin/content/settings/single", saved: false }],
    collections: [{ label: "Posts", href: "/admin/content/posts", records: 0 }],
    named: false,
    users: 1,
  };
  const tr = checklist(input);
  const en = checklist(input, "en");
  assert.deepEqual(checklist(input, "tr"), tr);
  assert.deepEqual(
    en.map((group) => group.items.map((item) => [item.id, item.done, item.href])),
    tr.map((group) => group.items.map((item) => [item.id, item.done, item.href]))
  );
  assert.deepEqual(en.map((group) => group.label), ["Set up your site", "Add your content", "Set up your team"]);
  assert.deepEqual(tr.map((group) => group.label), ["Sitenizi kurun", "İçeriğinizi ekleyin", "Ekibinizi kurun"]);
  assert.equal(en[0].items[4].hint, "3 of 7 pages are missing a title or description");
  assert.equal(tr[0].items[4].hint, "7 sayfadan 3 tanesinin başlığı ya da açıklaması eksik");
  assert.equal(en[0].items[5].hint, "1 page is waiting to be published");
  assert.equal(tr[0].items[5].hint, "1 sayfa yayınlanmayı bekliyor");
  assert.equal(checklist({ ...input, site: { ...input.site!, unpublished: 2 } }, "en")[0].items[5].hint, "2 pages are waiting to be published");
  assert.deepEqual(en[1].items.map((item) => item.label), ["Site settings: fill in the details", "Posts: add the first record"]);
  assert.deepEqual(en[2].items.map((item) => item.label), ["Add your name to your account", "Invite a teammate"]);
});

test("rolün yapamadığı iş listelenmez: yalnız sayfa yazan rol menüyü ve yayını görmez; hiçbirini yapamayan grubu görmez", () => {
  const site = { saved: 1, unpublished: 1, nav: false, header: false, theme: false, described: { done: 1, total: 2 } };
  const writer = checklist({ ...EMPTY, site: { ...site, can: { settings: false, edit: true, publish: false } } })[0];
  assert.deepEqual(writer.items.map((item) => item.id), ["content", "seo"]);
  const reader = checklist({ ...EMPTY, site: { ...site, can: { settings: false, edit: false, publish: false } } });
  assert.deepEqual(reader.map((group) => group.id), ["team"]);
});

