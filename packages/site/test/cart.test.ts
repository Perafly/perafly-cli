import { describe, expect, test } from "vitest";
import { CART_STORAGE_KEY, createCart, formatMoney, orderFromReturnUrl, priceRange, productUrl, variantFor } from "../src/index";

const memoryStorage = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k), data };
};

describe("cart", () => {
    test("add, set, remove, clear; quantities stay within 1–99; listeners hear every change", () => {
        const storage = memoryStorage();
        const cart = createCart({ storage });
        const seen: number[] = [];
        const stop = cart.subscribe((lines) => seen.push(lines.length));
        cart.add("rec_a");
        cart.add("rec_a", 2);
        cart.add("termos", 200);
        expect(cart.lines()).toEqual([{ product: "rec_a", quantity: 3 }, { product: "termos", quantity: 99 }]);
        expect(cart.count()).toBe(102);
        cart.set("rec_a", 0);
        expect(cart.lines()).toEqual([{ product: "termos", quantity: 99 }]);
        cart.remove("termos");
        expect(storage.data.has(CART_STORAGE_KEY)).toBe(false);
        stop();
        cart.add("x");
        expect(seen).toEqual([1, 1, 2, 1, 0]);
    });

    test("a damaged or hand-edited cart is cleaned, never trusted", () => {
        const storage = memoryStorage();
        storage.setItem(CART_STORAGE_KEY, JSON.stringify([
            { product: "a", quantity: 2.5 }, { product: "b", quantity: 500, price: 1 }, { product: "b", quantity: 1 }, "x", null,
            { product: "c", variant: 7, quantity: 1 }, { product: "d", variant: "", quantity: 1 }, { product: "e", variant: null, quantity: 1 }, { product: "b", variant: "var_1", quantity: 2 }
        ]));
        expect(createCart({ storage }).lines()).toEqual([{ product: "b", quantity: 99 }, { product: "e", quantity: 1 }, { product: "b", variant: "var_1", quantity: 2 }]);
        storage.setItem(CART_STORAGE_KEY, "{not json");
        expect(createCart({ storage }).lines()).toEqual([]);
    });

    test("lines are keyed by product and variant; a string is the product without a variant", () => {
        const cart = createCart({ storage: memoryStorage() });
        cart.add({ product: "prd_a", variant: "var_red" });
        cart.add({ product: "prd_a", variant: "var_blue" }, 2);
        cart.add({ product: "prd_a", variant: "var_red" }, 3);
        cart.add("prd_b");
        cart.add({ product: "prd_b", variant: null });
        expect(cart.lines()).toEqual([
            { product: "prd_a", variant: "var_red", quantity: 4 }, { product: "prd_a", variant: "var_blue", quantity: 2 }, { product: "prd_b", quantity: 2 }
        ]);
        cart.set({ product: "prd_a", variant: "var_blue" }, 5);
        cart.remove({ product: "prd_a", variant: "var_red" });
        cart.remove("prd_a");
        expect(cart.lines()).toEqual([{ product: "prd_a", variant: "var_blue", quantity: 5 }, { product: "prd_b", quantity: 2 }]);
        cart.set({ product: "prd_a", variant: "var_blue" }, 0);
        expect(cart.count()).toBe(2);
    });

    test("a 0.2.0 cart moves to the new key once", () => {
        const storage = memoryStorage();
        storage.setItem("perafly:cart", JSON.stringify([{ product: "rec_a", quantity: 2 }, { product: "termos", quantity: 1 }]));
        const cart = createCart({ storage });
        expect(cart.lines()).toEqual([{ product: "rec_a", quantity: 2 }, { product: "termos", quantity: 1 }]);
        expect(storage.data.has("perafly:cart")).toBe(false);
        expect(JSON.parse(storage.data.get(CART_STORAGE_KEY)!)).toEqual(cart.lines());
        // A new cart already there wins; the old key is still removed
        storage.setItem("perafly:cart", JSON.stringify([{ product: "old", quantity: 1 }]));
        expect(createCart({ storage }).lines()).toEqual([{ product: "rec_a", quantity: 2 }, { product: "termos", quantity: 1 }]);
        expect(storage.data.has("perafly:cart")).toBe(false);
        // A damaged old cart is dropped; a custom key never migrates
        storage.data.clear();
        storage.setItem("perafly:cart", "{not json");
        expect(createCart({ storage }).lines()).toEqual([]);
        storage.setItem("perafly:cart", JSON.stringify([{ product: "x", quantity: 1 }]));
        expect(createCart({ storage, key: "shop" }).lines()).toEqual([]);
        expect(storage.data.has("perafly:cart")).toBe(true);
    });

    test("without storage the cart lives in memory", () => {
        const cart = createCart({ storage: null });
        cart.add("a");
        expect(cart.lines()).toEqual([{ product: "a", quantity: 1 }]);
    });
});

describe("return address and money", () => {
    test("order and view token from the thank-you address", () => {
        const token = `pfv_${"A".repeat(40)}`;
        expect(orderFromReturnUrl(`https://shop.example/siparis?order=rec_1&token=${token}`)).toEqual({ order: "rec_1", token });
        expect(orderFromReturnUrl("/siparis?order=rec_1&token=nope")).toBeNull();
        expect(orderFromReturnUrl("/sepet")).toBeNull();
    });

    test("minor units as money", () => {
        expect(formatMoney(509000, "TRY", "tr-TR")).toMatch(/5\.090,00/);
        expect(formatMoney(1999, "USD", "en-US")).toBe("$19.99");
    });
});

describe("storefront helpers", () => {
    const product = (optionNames: string[], variants: { id: string; options: Record<string, string> }[]) => ({ optionNames, variants });

    test("productUrl: the template with the slug, else the API's address", () => {
        expect(productUrl({ product: "/urun/{slug}" }, { slug: "çay bardağı", url: "/x" })).toBe("/urun/%C3%A7ay%20barda%C4%9F%C4%B1");
        expect(productUrl("/en/product/{slug}", { slug: "mug" })).toBe("/en/product/mug");
        expect(productUrl({ product: "" }, { slug: "mug", url: "/urun/mug" })).toBe("/urun/mug");
        expect(productUrl({ product: "https://evil.example/{slug}" }, { slug: "mug", url: null })).toBeNull();
        expect(productUrl(null, { slug: "mug" })).toBeNull();
    });

    test("variantFor: every option chosen, or the one variant of a simple product", () => {
        const simple = product([], [{ id: "var_1", options: {} }]);
        expect(variantFor(simple)?.id).toBe("var_1");
        const shirt = product(["Renk", "Beden"], [
            { id: "var_rs", options: { Renk: "Kırmızı", Beden: "S" } }, { id: "var_rm", options: { Renk: "Kırmızı", Beden: "M" } }
        ]);
        expect(variantFor(shirt, { Renk: "Kırmızı", Beden: "M" })?.id).toBe("var_rm");
        expect(variantFor(shirt, { Renk: "Kırmızı" })).toBeNull();
        expect(variantFor(shirt, { Renk: "Mavi", Beden: "M" })).toBeNull();
        expect(variantFor(product([], []))).toBeNull();
    });

    test("priceRange: one price or a range, from minor units", () => {
        expect(priceRange({ price: { minMinor: 1999, maxMinor: 1999 } }, "USD", "en-US")).toBe("$19.99");
        expect(priceRange({ price: { minMinor: 1000, maxMinor: 2550 } }, "USD", "en-US")).toBe("$10.00 – $25.50");
    });
});
