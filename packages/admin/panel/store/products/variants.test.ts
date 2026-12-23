/*
 * Seçenekler ve varyant tablosu: değerlerin okunuşu, birleşimler, tablonun yeniden kurulması, formdan okuma.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { blankRow, combinationCount, combinations, matrixRows, optionInput, optionValuesFrom, optionsFrom, optionsOfProduct, rowOfVariant, rowsFrom, variantInput, variantKey } from "./variants";

const form = (values: Record<string, string>) => (name: string) => values[name] ?? "";

test("değerler: kırpılır, tekrar eden bir kez", () => {
    assert.deepEqual(optionValuesFrom(" Kırmızı, mavi ,KIRMIZI,, Mavi\nYeşil "), ["Kırmızı", "mavi", "Yeşil"]);
    assert.deepEqual(optionValuesFrom(""), []);
});

test("birleşimler ilk seçenek en dışta", () => {
    const options = [
        { name: "Renk", values: ["Kırmızı", "Mavi"] },
        { name: "Beden", values: ["S", "M", "L"] },
    ];
    assert.equal(combinationCount(options), 6);
    const all = combinations(options);
    assert.equal(all.length, 6);
    assert.deepEqual(all[0], { key: variantKey(["Kırmızı", "S"]), options: { Renk: "Kırmızı", Beden: "S" }, label: "Kırmızı / S" });
    assert.equal(all[5].label, "Mavi / L");
    assert.deepEqual(combinations([]), []);
    assert.deepEqual(combinations([{ name: "Renk", values: [] }]), []);
});

test("tablo yeniden kurulunca aynı birleşim yazılanıyla ve kimliğiyle kalır", () => {
    const red = { ...blankRow(variantKey(["Kırmızı"])), id: "var_1", price: "10", sku: "K" };
    const blue = { ...blankRow(variantKey(["Mavi"])), id: "var_2", price: "12" };
    const rows = matrixRows([{ name: "Renk", values: ["Mavi", "Yeşil"] }], [red, blue], { price: "9" });
    assert.deepEqual(
        rows.map((row) => [row.key, row.id, row.price]),
        [
            [variantKey(["Mavi"]), "var_2", "12"],
            [variantKey(["Yeşil"]), "", "9"],
        ]
    );
});

test("seçeneksizden seçenekliye: ilk satır tek varyantın kimliğini alır", () => {
    const rows = matrixRows([{ name: "Beden", values: ["S", "M"] }], [], { price: "5", id: "var_simple" });
    assert.equal(rows[0].id, "var_simple");
    assert.equal(rows[1].id, "");
    assert.equal(rows[1].price, "5");
});

test("seçenek girdileri", () => {
    assert.deepEqual(optionsFrom(form({})), { options: [] });
    assert.deepEqual(optionsFrom(form({ [optionInput(0, "name")]: "Renk", [optionInput(0, "values")]: "a, b" })), { options: [{ name: "Renk", values: ["a", "b"] }] });
    assert.deepEqual(optionsFrom(form({ [optionInput(0, "name")]: "Renk" })), { problem: { field: "opt.0.values", kind: "optionValues" } });
    assert.deepEqual(optionsFrom(form({ [optionInput(1, "values")]: "a" })), { problem: { field: "opt.1.name", kind: "optionName" } });
    assert.deepEqual(
        optionsFrom(form({ [optionInput(0, "name")]: "Renk", [optionInput(0, "values")]: "a", [optionInput(1, "name")]: "renk", [optionInput(1, "values")]: "b" })),
        { problem: { field: "opt.1.name", kind: "optionName" } }
    );
    const many = Array.from({ length: 11 }, (_, index) => `v${index}`).join(",");
    assert.deepEqual(
        optionsFrom(form({ [optionInput(0, "name")]: "A", [optionInput(0, "values")]: many, [optionInput(1, "name")]: "B", [optionInput(1, "values")]: many })),
        { problem: { field: "opt.1.values", kind: "tooMany" } }
    );
});

test("ürünün seçenekleri ve satırları", () => {
    const variants = [
        { id: "var_1", options: { Renk: "Kırmızı", Beden: "S" }, priceMinor: 4990, salePriceMinor: null, sku: "K-S", gtin: null, mpn: null, weightGrams: 250, image: null, stock: 3 },
        { id: "var_2", options: { Renk: "Kırmızı", Beden: "M" }, priceMinor: 5000, salePriceMinor: 4500, sku: null, gtin: "12345678", mpn: null, weightGrams: null, image: "/a.png", stock: null },
    ];
    assert.deepEqual(optionsOfProduct(["Renk", "Beden"], variants), [
        { name: "Renk", values: ["Kırmızı"] },
        { name: "Beden", values: ["S", "M"] },
    ]);
    assert.deepEqual(rowOfVariant(variants[0], ["Renk", "Beden"], "tr"), {
        key: variantKey(["Kırmızı", "S"]),
        id: "var_1",
        price: "49,90",
        sale: "",
        sku: "K-S",
        gtin: "",
        mpn: "",
        weight: "250",
        image: "",
        stock: "3",
    });
    assert.equal(rowOfVariant(variants[1], ["Renk", "Beden"], "en").sale, "45");
    assert.equal(rowOfVariant(variants[1], ["Renk", "Beden"], "en").stock, "");
});

test("formdaki satırlar", () => {
    const rows = rowsFrom(form({ "var.count": "2", [variantInput(0, "price")]: " 10 ", [variantInput(1, "sku")]: "B" }));
    assert.equal(rows.length, 2);
    assert.equal(rows[0].price, "10");
    assert.equal(rows[1].sku, "B");
    assert.equal(rowsFrom(form({ "var.count": "x" })).length, 0);
    assert.equal(rowsFrom(form({ "var.count": "99999" })).length, 200);
});
