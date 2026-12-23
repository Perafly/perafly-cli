/*
 * Ürün formunun gövdeye çevrilmesi: yeni ürün, seçeneksiz ürün, seçenekli ürün, geçişler, tutar ve tarih hataları; stok
 * yalnız yeni üründe ve yeni varyantta gider.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_QUANTITY, P, cmFromMm, dimensionsFrom, mmFromCm, productInputFrom, type CurrentProduct, type FormReader } from "./productForm";
import { variantKey } from "./variants";

const reader = (values: Record<string, string | string[]>): FormReader => ({
    get: (name) => {
        const value = values[name];
        return typeof value === "string" ? value : Array.isArray(value) ? (value[0] ?? "") : "";
    },
    getAll: (name) => {
        const value = values[name];
        return typeof value === "string" ? [value] : Array.isArray(value) ? value : [];
    },
    has: (name) => name in values,
});

const ZONE = "Europe/Istanbul";

const SIMPLE: CurrentProduct = {
    id: "prd_1",
    type: "physical",
    optionNames: [],
    variants: [{ id: "var_s", options: {}, priceMinor: 1000, salePriceMinor: null, sku: "S", gtin: null, mpn: null, weightGrams: null, image: null, stock: 4 }],
    images: [{ src: "/a.png", alt: "A", width: 100, height: 80 }],
};

const OPTIONED: CurrentProduct = {
    id: "prd_2",
    type: "physical",
    optionNames: ["Renk"],
    variants: [
        { id: "var_r", options: { Renk: "Kırmızı" }, priceMinor: 1000, salePriceMinor: null, sku: null, gtin: null, mpn: null, weightGrams: null, image: null, stock: 1 },
        { id: "var_b", options: { Renk: "Mavi" }, priceMinor: 1200, salePriceMinor: null, sku: null, gtin: null, mpn: null, weightGrams: null, image: null, stock: 2 },
    ],
    images: [],
};

test("yeni seçeneksiz ürün: fiyat, stok, görünürlük", () => {
    const read = productInputFrom(reader({ name: "  Kupa ", price: "49,90", stock: "5", visibility: "public", tags: "ev, mutfak", cat: ["cat_1", "bad id", "cat_1"], description: "<p>x</p>" }), { current: null, timeZone: ZONE });
    assert.ok("input" in read);
    const { input } = read;
    assert.equal(input.name, "Kupa");
    assert.equal(input.type, "physical");
    assert.equal(input.priceMinor, 4990);
    assert.equal(input.salePriceMinor, null);
    assert.equal(input.stock, 5);
    assert.deepEqual(input.tags, ["ev", "mutfak"]);
    assert.deepEqual(input.categoryIds, ["cat_1"]);
    assert.equal(input.description, "<p>x</p>");
    assert.equal(input.publishAt, null);
    assert.equal(input.quantityLimit, null);
    assert.equal(input.taxRateBps, null);
    assert.equal(input.variants, undefined);
});

test("sınırsız stok ve hizmet", () => {
    const read = productInputFrom(reader({ name: "Ders", type: "service", price: "100", unlimited: "on", weight: "500" }), { current: null, timeZone: ZONE });
    assert.ok("input" in read);
    assert.equal(read.input.type, "service");
    assert.equal(read.input.stock, null);
    assert.equal(read.input.weightGrams, null);
});

test("var olan ürünün kaydı stok yazmaz, türü değiştirmez, görselin ölçüsünü korur", () => {
    const read = productInputFrom(
        reader({ name: "Kupa", type: "service", price: "12", stock: "99", "img.count": "2", "img.0.src": "/a.png", "img.0.alt": "Yeni", "img.1.src": "/b.png" }),
        { current: SIMPLE, timeZone: ZONE }
    );
    assert.ok("input" in read);
    assert.equal(read.input.stock, undefined);
    assert.equal(read.input.type, undefined);
    assert.equal(read.input.priceMinor, 1200);
    assert.deepEqual(read.input.images, [{ src: "/a.png", alt: "Yeni", width: 100, height: 80 }, { src: "/b.png" }]);
});

test("tutar ve indirim hataları", () => {
    assert.deepEqual(productInputFrom(reader({ name: "A" }), { current: null, timeZone: ZONE }), { problem: { field: "price", kind: "required" } });
    assert.deepEqual(productInputFrom(reader({ name: "A", price: "1.000,5" }), { current: null, timeZone: ZONE }), { problem: { field: "price", kind: "amount" } });
    assert.deepEqual(productInputFrom(reader({ name: "A", price: "10", onSale: "on", sale: "10" }), { current: null, timeZone: ZONE }), { problem: { field: "sale", kind: "sale" } });
    const sale = productInputFrom(reader({ name: "A", price: "10", onSale: "on", sale: "7,5" }), { current: null, timeZone: ZONE });
    assert.ok("input" in sale);
    assert.equal(sale.input.salePriceMinor, 750);
    // Kutu işaretsizse yazılan indirimli fiyat yok sayılır
    const off = productInputFrom(reader({ name: "A", price: "10", sale: "7" }), { current: null, timeZone: ZONE });
    assert.ok("input" in off);
    assert.equal(off.input.salePriceMinor, null);
    assert.deepEqual(productInputFrom(reader({ price: "1" }), { current: null, timeZone: ZONE }), { problem: { field: "name", kind: "required" } });
});

test("zamanlanmış görünürlük tarih ister", () => {
    assert.deepEqual(productInputFrom(reader({ name: "A", price: "1", visibility: "scheduled" }), { current: null, timeZone: ZONE }), { problem: { field: "publishAt", kind: "required" } });
    const read = productInputFrom(reader({ name: "A", price: "1", visibility: "scheduled", publishAt: "2026-12-24T09:30" }), { current: null, timeZone: ZONE });
    assert.ok("input" in read);
    assert.equal(read.input.publishAt, "2026-12-24T06:30:00.000Z");
});

test("adet sınırı ve vergi", () => {
    assert.deepEqual(productInputFrom(reader({ name: "A", price: "1", qlimit: "on", qmin: "5", qmax: "2" }), { current: null, timeZone: ZONE }), { problem: { field: "qmax", kind: "quantity" } });
    const read = productInputFrom(reader({ name: "A", price: "1", qlimit: "on", qmax: "3", tax: "18" }), { current: null, timeZone: ZONE });
    assert.ok("input" in read);
    assert.deepEqual(read.input.quantityLimit, { min: null, max: 3 });
    assert.equal(read.input.taxRateBps, 1800);
    assert.deepEqual(productInputFrom(reader({ name: "A", price: "1", tax: "120" }), { current: null, timeZone: ZONE }), { problem: { field: "tax", kind: "percent" } });
});

test("adet sınırı API'nin sınırında: her biri 1–99; API'nin alan yolları kendi girdisine bağlanır", () => {
    assert.equal(MAX_QUANTITY, 99);
    const ok = productInputFrom(reader({ name: "A", price: "1", qlimit: "on", qmin: "1", qmax: "99" }), { current: null, timeZone: ZONE });
    assert.ok("input" in ok);
    assert.deepEqual(ok.input.quantityLimit, { min: 1, max: 99 });
    assert.equal(ok.fields["quantityLimit.min"], P.quantityMin);
    assert.equal(ok.fields["quantityLimit.max"], P.quantityMax);
    assert.deepEqual(productInputFrom(reader({ name: "A", price: "1", qlimit: "on", qmax: "100" }), { current: null, timeZone: ZONE }), { problem: { field: P.quantityMax, kind: "quantityRange" } });
    assert.deepEqual(productInputFrom(reader({ name: "A", price: "1", qlimit: "on", qmin: "0" }), { current: null, timeZone: ZONE }), { problem: { field: P.quantityMin, kind: "quantityRange" } });
    assert.deepEqual(productInputFrom(reader({ name: "A", price: "1", qlimit: "on", qmin: "2,5" }), { current: null, timeZone: ZONE }), { problem: { field: P.quantityMin, kind: "quantityRange" } });
});

test("seçenekli ürün: bütün varyantlar, kimlikler, alan yolları", () => {
    const read = productInputFrom(
        reader({
            name: "Tişört",
            // Seçeneksiz ürünün fiyat girdisi: yeni birleşimlerin ilk fiyatı
            price: "11",
            "opt.0.name": "Renk",
            "opt.0.values": "Kırmızı, Yeşil",
            "var.count": "2",
            "var.0.key": variantKey(["Kırmızı"]),
            "var.0.id": "var_r",
            "var.0.price": "10",
            "var.0.sale": "8",
            "var.0.stock": "50",
            "var.1.key": variantKey(["Mavi"]),
            "var.1.id": "var_b",
            "var.1.price": "12",
        }),
        { current: OPTIONED, timeZone: ZONE }
    );
    assert.ok("input" in read);
    assert.deepEqual(read.input.optionNames, ["Renk"]);
    assert.equal(read.input.variants?.length, 2);
    const [red, green] = read.input.variants ?? [];
    assert.equal(red.id, "var_r");
    assert.deepEqual(red.options, { Renk: "Kırmızı" });
    assert.equal(red.priceMinor, 1000);
    assert.equal(red.salePriceMinor, 800);
    assert.equal(red.stock, undefined);
    // Yeni birleşim kimliksizdir; artık olmayan "Mavi" gönderilmez (kaldırılır)
    assert.equal(green.id, undefined);
    assert.deepEqual(green.options, { Renk: "Yeşil" });
    assert.equal(green.priceMinor, 1100);
    assert.equal(read.fields["variants[1].priceMinor"], "var.1.price");
});

test("var olan ürüne eklenen varyant başlangıç stokunu gönderir; var olanınki gönderilmez", () => {
    const read = productInputFrom(
        reader({
            name: "Tişört",
            "opt.0.name": "Renk",
            "opt.0.values": "Kırmızı, Mavi, Yeşil, Sarı",
            "var.count": "4",
            "var.0.key": variantKey(["Kırmızı"]),
            "var.0.id": "var_r",
            "var.0.price": "10",
            "var.0.stock": "77",
            "var.1.key": variantKey(["Mavi"]),
            "var.1.id": "var_b",
            "var.1.price": "12",
            "var.2.key": variantKey(["Yeşil"]),
            "var.2.price": "10",
            "var.2.stock": "5",
            // Bilinmeyen kimlik yenidir: stoku da başlangıç stokudur
            "var.3.key": variantKey(["Sarı"]),
            "var.3.id": "var_forged",
            "var.3.price": "10",
        }),
        { current: OPTIONED, timeZone: ZONE }
    );
    assert.ok("input" in read);
    const [red, blue, green, yellow] = read.input.variants ?? [];
    assert.equal(red.stock, undefined);
    assert.equal(blue.stock, undefined);
    assert.equal(green.id, undefined);
    assert.equal(green.stock, 5);
    assert.equal(yellow.id, undefined);
    assert.equal(yellow.stock, null);
    assert.equal(read.fields["variants[2].stock"], "var.2.stock");
    assert.deepEqual(
        productInputFrom(
            reader({ name: "Tişört", "opt.0.name": "Renk", "opt.0.values": "Kırmızı, Yeşil", "var.count": "2", "var.0.key": variantKey(["Kırmızı"]), "var.0.id": "var_r", "var.0.price": "10", "var.1.key": variantKey(["Yeşil"]), "var.1.price": "10", "var.1.stock": "-1" }),
            { current: OPTIONED, timeZone: ZONE }
        ),
        { problem: { field: "var.1.stock", kind: "integer" } }
    );
});

test("seçenekli ürün: yeni birleşimin fiyatı yazılmamışsa o satır işaretlenir", () => {
    const read = productInputFrom(
        reader({ name: "Tişört", "opt.0.name": "Renk", "opt.0.values": "Kırmızı, Yeşil", "var.count": "1", "var.0.key": variantKey(["Kırmızı"]), "var.0.id": "var_r", "var.0.price": "10" }),
        { current: OPTIONED, timeZone: ZONE }
    );
    assert.deepEqual(read, { problem: { field: "var.1.price", kind: "required" } });
});

test("yeni seçenekli ürün varyant stoklarını gönderir; boş stok takip edilmez", () => {
    const read = productInputFrom(
        reader({
            name: "Tişört",
            "opt.0.name": "Beden",
            "opt.0.values": "S, M",
            "var.count": "2",
            "var.0.key": variantKey(["S"]),
            "var.0.price": "10",
            "var.0.stock": "3",
            "var.0.id": "var_forged",
            "var.1.key": variantKey(["M"]),
            "var.1.price": "10",
        }),
        { current: null, timeZone: ZONE }
    );
    assert.ok("input" in read);
    assert.equal(read.input.variants?.[0].stock, 3);
    assert.equal(read.input.variants?.[0].id, undefined);
    assert.equal(read.input.variants?.[1].stock, null);
    assert.equal(read.fields["variants[1].priceMinor"], "var.1.price");
});

test("seçeneksizden seçenekliye: tek varyant ilk birleşimde kalır", () => {
    const read = productInputFrom(reader({ name: "Kupa", price: "10", "opt.0.name": "Boy", "opt.0.values": "Küçük, Büyük" }), { current: SIMPLE, timeZone: ZONE });
    assert.ok("input" in read);
    assert.equal(read.input.variants?.[0].id, "var_s");
    // Tek varyantın stoku onda kalır (gönderilmez); yeni birleşimin stoku yazılmamışsa takip edilmez
    assert.equal(read.input.variants?.[0].stock, undefined);
    assert.equal(read.input.variants?.[1].id, undefined);
    assert.equal(read.input.variants?.[1].stock, null);
    assert.equal(read.input.variants?.[1].priceMinor, 1000);
    assert.equal(read.input.priceMinor, undefined);
});

test("seçenekliden seçeneksize: tek varyant kimliğiyle, seçeneksiz", () => {
    const read = productInputFrom(reader({ name: "Tişört", price: "15", sku: "T" }), { current: OPTIONED, timeZone: ZONE });
    assert.ok("input" in read);
    assert.deepEqual(read.input.optionNames, []);
    assert.equal(read.input.variants?.length, 1);
    assert.equal(read.input.variants?.[0].id, "var_r");
    assert.deepEqual(read.input.variants?.[0].options, {});
    assert.equal(read.input.variants?.[0].priceMinor, 1500);
    assert.equal(read.input.variants?.[0].sku, "T");
    assert.equal(read.input.priceMinor, undefined);
});

test("ilgili ürünler: ürünün kendisi ve tekrarlar atlanır, en çok 12", () => {
    const related = ["prd_1", "prd_9", "prd_9", ...Array.from({ length: 20 }, (_, index) => `prd_${index + 10}`)];
    const read = productInputFrom(reader({ name: "Kupa", price: "1", related }), { current: SIMPLE, timeZone: ZONE });
    assert.ok("input" in read);
    assert.equal(read.input.relatedIds?.includes("prd_1"), false);
    assert.equal(read.input.relatedIds?.[0], "prd_9");
    assert.ok((read.input.relatedIds?.length ?? 0) <= 12);
});

test("ölçüler: cm yazılır, mm gider; üçü birlikte ya da hiçbiri", () => {
    assert.equal(mmFromCm("12"), 120);
    assert.equal(mmFromCm("12,5"), 125);
    assert.equal(mmFromCm(" 0.3 "), 3);
    assert.equal(mmFromCm(""), null);
    assert.equal(mmFromCm("1,25"), undefined);
    assert.equal(mmFromCm("-1"), undefined);
    assert.equal(mmFromCm("10000"), 100_000);
    assert.equal(mmFromCm("10000,1"), undefined);
    assert.equal(cmFromMm(125, "tr"), "12,5");
    assert.equal(cmFromMm(125, "en"), "12.5");
    assert.equal(cmFromMm(120), "12");
    // Gidiş-dönüş kesirsiz: her tamsayı mm aynı mm'ye döner
    for (const mm of [0, 1, 9, 10, 125, 99_999, 100_000]) {
        for (const lang of ["tr", "en"] as const) {
            const back = mmFromCm(cmFromMm(mm, lang));
            assert.equal(back, mm);
            assert.ok(Number.isInteger(back));
        }
    }
    const get = (values: Record<string, string>) => (name: string) => values[name] ?? "";
    assert.deepEqual(dimensionsFrom(get({ [P.length]: "30", [P.width]: "20,5", [P.height]: "4" })), { lengthMm: 300, widthMm: 205, heightMm: 40 });
    assert.equal(dimensionsFrom(get({})), null);
    assert.deepEqual(dimensionsFrom(get({ [P.length]: "30", [P.height]: "4" })), { field: P.width, kind: "dimensions" });
    assert.deepEqual(dimensionsFrom(get({ [P.length]: "x" })), { field: P.length, kind: "dimension" });
});

test("seçeneksiz ürünün ölçüleri gövdenin üst düzeyinde; form taşımıyorsa ya da hizmetse gönderilmez", () => {
    const read = productInputFrom(reader({ name: "Kupa", price: "10", dimL: "30", dimW: "20", dimH: "4,5" }), { current: SIMPLE, timeZone: ZONE });
    assert.ok("input" in read);
    assert.deepEqual(read.input.dimensions, { lengthMm: 300, widthMm: 200, heightMm: 45 });
    assert.equal(read.fields["dimensions.widthMm"], P.width);
    const cleared = productInputFrom(reader({ name: "Kupa", price: "10", dimL: "", dimW: "", dimH: "" }), { current: SIMPLE, timeZone: ZONE });
    assert.ok("input" in cleared);
    assert.equal(cleared.input.dimensions, null);
    const absent = productInputFrom(reader({ name: "Kupa", price: "10" }), { current: SIMPLE, timeZone: ZONE });
    assert.ok("input" in absent);
    assert.equal(absent.input.dimensions, undefined);
    const service = productInputFrom(reader({ name: "Ders", type: "service", price: "10", dimL: "1" }), { current: null, timeZone: ZONE });
    assert.ok("input" in service);
    assert.equal(service.input.dimensions, undefined);
    assert.deepEqual(productInputFrom(reader({ name: "Kupa", price: "10", dimL: "30" }), { current: SIMPLE, timeZone: ZONE }), { problem: { field: P.width, kind: "dimensions" } });
});
