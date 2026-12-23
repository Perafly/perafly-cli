import assert from "node:assert/strict";
import { test } from "node:test";
import { idsOf, safeFilename } from "./csv";

test("dosya adı güvenli karakterlere iner ve .csv ile biter", () => {
    assert.equal(safeFilename("products-2026-12-22.csv", "products"), "products-2026-12-22.csv");
    assert.equal(safeFilename('a"b\r\nc;d', "x"), "a-b-c-d.csv");
    assert.equal(safeFilename("../../etc/passwd", "x"), "..-..-etc-passwd.csv");
    assert.equal(safeFilename("", "orders"), "orders.csv");
    assert.equal(safeFilename("ürünler", "products"), "r-nler.csv");
    assert.ok(safeFilename("a".repeat(500), "x").length <= 124);
});

test("seçili kimlikler: tekrarsız, biçimi bozuk olan atlanır, en çok 100", () => {
    assert.deepEqual(idsOf(new URLSearchParams("ids=prd_1&ids=prd_2,prd_1&ids=bad id&ids=")), ["prd_1", "prd_2"]);
    const many = new URLSearchParams(Array.from({ length: 150 }, (_, index) => ["ids", `prd_${index}`]));
    assert.equal(idsOf(many).length, 100);
    assert.deepEqual(idsOf(new URLSearchParams("q=x")), []);
});
