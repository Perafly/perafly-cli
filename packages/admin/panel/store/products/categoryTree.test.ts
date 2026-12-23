/*
 * Kategori ağacı: sıra ve derinlik, üst kategori seçenekleri (üç düzey), kardeşler arasında taşıma, yeni sıra.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { categoryTree, depthOf, descendantsOf, edgesOf, heightOf, moveWithin, nextPosition, parentChoices } from "./categoryTree";

const c = (id: string, parentId: string | null, position: number) => ({ id, name: id, parentId, position });

const ALL = [c("giyim", null, 1), c("ev", null, 0), c("ust", "giyim", 0), c("tisort", "ust", 0), c("alt", "giyim", 1), c("yetim", "yok", 5)];

test("ağaç sırası ve derinlik; üst kategorisi olmayan üst düzeydedir", () => {
    assert.deepEqual(
        categoryTree(ALL).map(({ category, depth }) => `${depth}:${category.id}`),
        ["0:ev", "0:giyim", "1:ust", "2:tisort", "1:alt", "0:yetim"]
    );
    assert.equal(depthOf(ALL, "tisort"), 2);
    assert.deepEqual([...descendantsOf(ALL, "giyim")].sort(), ["alt", "tisort", "ust"]);
    assert.equal(heightOf(ALL, "giyim"), 2);
    assert.equal(heightOf(ALL, "ust"), 1);
    assert.equal(heightOf(ALL, "ev"), 0);
});

test("üst kategori seçenekleri üç düzeyi aşmaz, kendi altına taşınmaz", () => {
    assert.deepEqual(
        parentChoices(ALL, null).map(({ category }) => category.id),
        ["ev", "giyim", "ust", "alt", "yetim"]
    );
    // "ust"un bir alt düzeyi var: yalnız üst düzey kategorilerin altına girebilir
    assert.deepEqual(
        parentChoices(ALL, "ust").map(({ category }) => category.id),
        ["ev", "giyim", "yetim"]
    );
    // "giyim" iki düzey derin: hiçbir yere taşınamaz
    assert.deepEqual(parentChoices(ALL, "giyim"), []);
});

test("kardeşler arasında taşıma yalnız değişen sıraları verir", () => {
    assert.deepEqual(moveWithin(ALL, "alt", "up"), [
        { id: "alt", position: 0 },
        { id: "ust", position: 1 },
    ]);
    assert.deepEqual(moveWithin(ALL, "ev", "up"), []);
    assert.deepEqual(moveWithin(ALL, "yetim", "down"), []);
    assert.deepEqual(moveWithin(ALL, "bilinmeyen", "down"), []);
    // Aynı sıradaki kardeşler (eşit `position`) yeniden numaralanır
    const ties = [c("a", null, 0), c("b", null, 0), c("d", null, 0)];
    assert.deepEqual(moveWithin(ties, "d", "up"), [
        { id: "d", position: 1 },
        { id: "b", position: 2 },
    ]);
});

test("yeni sıra ve kenarlar", () => {
    assert.equal(nextPosition(ALL, null), 6);
    assert.equal(nextPosition(ALL, "giyim"), 2);
    assert.equal(nextPosition(ALL, "tisort"), 0);
    assert.deepEqual(edgesOf(ALL, "ust"), { first: true, last: false });
    assert.deepEqual(edgesOf(ALL, "alt"), { first: false, last: true });
});
