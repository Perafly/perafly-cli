/*
 * Ürün listesinin adres durumu, sekme sayıları, dönüş adresi ve bildirimler; sütun seçimi.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { listHref, parseList, queryOf } from "../../lib/listState";
import { COLUMN_COOKIE, DEFAULT_COLUMNS, columnsFrom, columnsValue } from "./columns";
import { PRODUCT_LIST, doneOf, productExportOf, safeBack, typeCountQuery, typeCounts, withParam } from "./list";

const BASE = "/admin/store/products";

test("tür sekmeleri tek değerli; ana sayfanın stok bağlantısı geçerli", () => {
    assert.deepEqual(parseList({ type: "physical,service" }, PRODUCT_LIST).filters, { type: ["physical"] });
    assert.deepEqual(parseList({ stock: "low" }, PRODUCT_LIST).filters, { stock: ["low"] });
    assert.deepEqual(parseList({ stock: "out" }, PRODUCT_LIST).filters, { stock: ["out"] });
    assert.deepEqual(parseList({ visibility: "hidden,public", onSale: "true", featured: "nope" }, PRODUCT_LIST).filters, { visibility: ["public", "hidden"], onSale: ["true"] });
    assert.equal(queryOf(parseList({ onSale: "true" }, PRODUCT_LIST)).onSale, "true");
});

test("sekme sayısının sorgusu: aynı arama ve süzgeçler, öteki tür, tek kayıt", () => {
    const all = parseList({ q: "kupa", stock: "low", page: "3" }, PRODUCT_LIST);
    const first = typeCountQuery(all);
    assert.equal(first.type, "physical");
    assert.equal(first.query.type, "physical");
    assert.equal(first.query.q, "kupa");
    assert.equal(first.query.stock, "low");
    assert.equal(first.query.limit, 1);
    assert.equal(first.query.offset, 0);
    assert.equal(typeCountQuery(parseList({ type: "physical" }, PRODUCT_LIST)).type, "service");
    assert.equal(typeCountQuery(parseList({ type: "service" }, PRODUCT_LIST)).type, "physical");
});

test("sekme sayıları", () => {
    const all = parseList({}, PRODUCT_LIST);
    assert.deepEqual(typeCounts(all, 10, { type: "physical", total: 7 }), { all: 10, physical: 7, service: 3 });
    assert.deepEqual(typeCounts(parseList({ type: "physical" }, PRODUCT_LIST), 7, { type: "service", total: 3 }), { physical: 7, service: 3, all: 10 });
    assert.deepEqual(typeCounts(parseList({ type: "service" }, PRODUCT_LIST), 3, { type: "physical", total: 7 }), { service: 3, physical: 7, all: 10 });
    assert.deepEqual(typeCounts(all, 10, null), { all: 10 });
    assert.deepEqual(typeCounts(parseList({ type: "service" }, PRODUCT_LIST), 3, null), { service: 3 });
});

test("dönüş adresi yalnız listenin kendisi", () => {
    const back = listHref(BASE, parseList({ q: "a", page: "2" }, PRODUCT_LIST), PRODUCT_LIST);
    assert.equal(safeBack(back, BASE), back);
    assert.equal(safeBack(BASE, BASE), BASE);
    assert.equal(safeBack("https://evil.example/admin/store/products", BASE), BASE);
    assert.equal(safeBack("/admin/store/productsx", BASE), BASE);
    assert.equal(safeBack("//evil.example", BASE), BASE);
    assert.equal(safeBack(`${BASE}?q=a\nb`, BASE), BASE);
    assert.equal(safeBack("", BASE), BASE);
});

test("bildirim ve hata parametresi", () => {
    assert.equal(withParam(BASE, "done", "deleted"), `${BASE}?done=deleted`);
    assert.equal(withParam(`${BASE}?q=a&done=saved`, "error", "store_conflict"), `${BASE}?q=a&error=store_conflict`);
    assert.equal(doneOf({ done: "deleted" }), "deleted");
    assert.equal(doneOf({ done: "bogus" }), null);
    assert.equal(doneOf({ done: ["deleted"] }), null);
});

test("sütun seçimi", () => {
    assert.equal(COLUMN_COOKIE, "pf_admin_product_columns");
    assert.deepEqual(columnsFrom(undefined), [...DEFAULT_COLUMNS]);
    assert.deepEqual(columnsFrom("mpn,price,bogus,price"), ["price", "mpn"]);
    assert.deepEqual(columnsFrom("bogus"), [...DEFAULT_COLUMNS]);
    assert.deepEqual(columnsFrom(columnsValue([])), []);
    assert.equal(columnsValue(["sku", "price", "x"]), "price,sku");
});

test("dışa aktarmanın gövdesi: seçili satırlar ya da listenin bütün süzgeçleri", () => {
    assert.deepEqual(productExportOf(parseList({ q: "kupa", onSale: "true" }, PRODUCT_LIST), ["prd_1", "prd_2"]), { ids: ["prd_1", "prd_2"] });
    assert.deepEqual(productExportOf(parseList({ q: "kupa", visibility: "public,hidden", stock: "low", onSale: "true", featured: "true" }, PRODUCT_LIST), []), {
        q: "kupa",
        visibility: "public,hidden",
        stock: "low",
        onSale: true,
        featured: true,
    });
    assert.deepEqual(productExportOf(parseList({ featured: "false" }, PRODUCT_LIST), []), {});
    assert.deepEqual(productExportOf(parseList({}, PRODUCT_LIST), []), {});
});
