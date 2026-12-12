import { describe, expect, test } from "vitest";
import { createCart, formatMoney, orderFromReturnUrl } from "../src/index";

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
        expect(storage.data.has("perafly:cart")).toBe(false);
        stop();
        cart.add("x");
        expect(seen).toEqual([1, 1, 2, 1, 0]);
    });

    test("a damaged or hand-edited cart is cleaned, never trusted", () => {
        const storage = memoryStorage();
        storage.setItem("perafly:cart", JSON.stringify([{ product: "a", quantity: 2.5 }, { product: "b", quantity: 500, price: 1 }, { product: "b", quantity: 1 }, "x", null]));
        expect(createCart({ storage }).lines()).toEqual([{ product: "b", quantity: 99 }]);
        storage.setItem("perafly:cart", "{not json");
        expect(createCart({ storage }).lines()).toEqual([]);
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
