/*
 * Mağaza listelerinin adresteki durumunun testleri: okuma (geçersiz olan varsayılana düşer), adres yazma, değişiklikte
 * ilk sayfaya dönme, süzgeç açıp kapama, sütun başlığının sırası, API sorgusu, "1–50 / N" ve GET formunun gizli girdileri.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { changeList, filterCount, hiddenInputs, listHref, parseList, queryOf, rangeOf, searchOf, sortLink, toggleFilter, type ListSpec } from "./listState";

const SPEC: ListSpec = {
    sorts: ["-updated", "updated", "name", "-name", "price", "-price"],
    filters: {
        visibility: { values: ["public", "hidden", "scheduled"], multi: true },
        type: { values: ["physical", "service"] },
        category: { multi: true, maxLength: 40 },
    },
};
const BASE = "/admin/store/products";

test("okuma: varsayılanlar ve geçersiz değerler", () => {
    assert.deepEqual(parseList({}, SPEC), { q: "", sort: "-updated", filters: {}, page: 1, size: 50 });
    assert.deepEqual(parseList({ q: "  kırmızı   çanta ", sort: "bogus", page: "0", size: "7", visibility: "secret" }, SPEC), {
        q: "kırmızı çanta",
        sort: "-updated",
        filters: {},
        page: 1,
        size: 50,
    });
    assert.equal(parseList({ q: "x".repeat(300) }, SPEC).q.length, 100);
    assert.equal(parseList({ page: "2.5" }, SPEC).page, 1);
    // Sayfa API'nin en büyük offset'ini aşamaz
    assert.equal(parseList({ page: "9999", size: "100" }, SPEC).page, 51);
});

test("okuma: çok değerli süzgeç virgülle ya da tekrarla; spec sırasıyla, tekrarsız; tek değerlide ilki", () => {
    const fromRecord = parseList({ visibility: ["hidden", "public,hidden"], type: "service,physical" }, SPEC);
    assert.deepEqual(fromRecord.filters, { visibility: ["public", "hidden"], type: ["service"] });
    const fromSearch = parseList(new URLSearchParams("visibility=scheduled&visibility=public&category=cat_2,cat_1&sort=name&size=25&page=3"), SPEC);
    assert.deepEqual(fromSearch, { q: "", sort: "name", filters: { visibility: ["public", "scheduled"], category: ["cat_2", "cat_1"] }, page: 3, size: 25 });
    assert.deepEqual(parseList({ category: "x".repeat(41) }, SPEC).filters, {});
});

test("adres: varsayılanlar yazılmaz; sıra sabittir", () => {
    const state = parseList({ q: "çanta", category: "cat_1", visibility: "public", sort: "name", size: "100", page: "2" }, SPEC);
    assert.equal(searchOf(state, SPEC).toString(), "q=%C3%A7anta&visibility=public&category=cat_1&sort=name&size=100&page=2");
    assert.equal(listHref(BASE, parseList({}, SPEC), SPEC), BASE);
    assert.equal(listHref(BASE, state, SPEC, { page: 3 }), `${BASE}?q=%C3%A7anta&visibility=public&category=cat_1&sort=name&size=100&page=3`);
});

test("değişiklik: arama, süzgeç, sıra ya da boy değişince ilk sayfa", () => {
    const state = parseList({ page: "4", visibility: "public" }, SPEC);
    assert.equal(changeList(state, { q: "a" }).page, 1);
    assert.equal(changeList(state, { sort: "name" }).page, 1);
    assert.equal(changeList(state, { size: 25 }).page, 1);
    assert.equal(changeList(state, { filters: { type: ["service"] } }).page, 1);
    assert.equal(changeList(state, { page: 5 }).page, 5);
    assert.deepEqual(changeList(state, { filters: { visibility: null } }).filters, {});
    assert.deepEqual(changeList(state, { filters: { visibility: [] } }).filters, {});
});

test("süzgeç açıp kapama ve sayısı", () => {
    let state = parseList({}, SPEC);
    state = toggleFilter(state, SPEC, "visibility", "public");
    state = toggleFilter(state, SPEC, "visibility", "hidden");
    assert.deepEqual(state.filters.visibility, ["public", "hidden"]);
    state = toggleFilter(state, SPEC, "visibility", "public");
    assert.deepEqual(state.filters.visibility, ["hidden"]);
    state = toggleFilter(state, SPEC, "type", "physical");
    state = toggleFilter(state, SPEC, "type", "service");
    assert.deepEqual(state.filters.type, ["service"]);
    assert.equal(filterCount(state), 2);
    assert.equal(filterCount(state, ["type"]), 1);
});

test("sütun başlığı: tıklayınca yön değişir, sıralanamayan sütunda bağlantı yok", () => {
    const plain = parseList({}, SPEC);
    assert.deepEqual(sortLink(BASE, plain, SPEC, "name"), { href: `${BASE}?sort=name`, direction: null });
    assert.deepEqual(sortLink(BASE, plain, SPEC, "price", "desc"), { href: `${BASE}?sort=-price`, direction: null });
    const byName = parseList({ sort: "name" }, SPEC);
    assert.deepEqual(sortLink(BASE, byName, SPEC, "name"), { href: `${BASE}?sort=-name`, direction: "asc" });
    // Varsayılan sıra adreste yazılmaz
    const byUpdated = parseList({ sort: "updated" }, SPEC);
    assert.deepEqual(sortLink(BASE, byUpdated, SPEC, "updated"), { href: BASE, direction: "asc" });
    assert.equal(sortLink(BASE, plain, SPEC, "stock"), null);
});

test("API sorgusu: limit, offset ve virgüllü süzgeçler", () => {
    const state = parseList({ q: "x", visibility: "public,hidden", page: "3", size: "25" }, SPEC);
    assert.deepEqual(queryOf(state), { sort: "-updated", limit: 25, offset: 50, q: "x", visibility: "public,hidden" });
    assert.deepEqual(queryOf(parseList({}, SPEC)), { sort: "-updated", limit: 50, offset: 0 });
});

test("sayfa satırı: 1–50 / N, önceki ve sonraki", () => {
    assert.deepEqual(rangeOf(parseList({}, SPEC), 120, 50), { from: 1, to: 50, total: 120, pages: 3, prev: null, next: 2 });
    assert.deepEqual(rangeOf(parseList({ page: "3" }, SPEC), 120, 20), { from: 101, to: 120, total: 120, pages: 3, prev: 2, next: null });
    assert.deepEqual(rangeOf(parseList({}, SPEC), 0, 0), { from: 0, to: 0, total: 0, pages: 1, prev: null, next: null });
    // Çok büyük listede sayfa sayısı API'nin en büyük offset'iyle sınırlıdır
    assert.equal(rangeOf(parseList({ size: "100" }, SPEC), 100000, 100).pages, 51);
});

test("GET formunun gizli girdileri: formun kendi adları ve sayfa taşınmaz", () => {
    const state = parseList({ q: "x", visibility: "public", sort: "name", page: "2", size: "25" }, SPEC);
    assert.deepEqual(hiddenInputs(state, SPEC, ["q"]), [
        ["visibility", "public"],
        ["sort", "name"],
        ["size", "25"],
    ]);
    assert.deepEqual(hiddenInputs(state, SPEC, ["visibility", "type", "category"]), [
        ["q", "x"],
        ["sort", "name"],
        ["size", "25"],
    ]);
});
