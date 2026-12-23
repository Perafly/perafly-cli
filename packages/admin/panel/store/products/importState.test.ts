/*
 * İçe aktarmanın boyut sınırı: API UTF-8 baytı sayar (backend `CSV_MAX_BYTES`), karakter değil.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_IMPORT_BYTES, utf8Bytes } from "./importState";

test("sınır API'ninkidir: 1536 KiB", () => {
    assert.equal(MAX_IMPORT_BYTES, 1536 * 1024);
});

test("bayt sayısı: Türkçe harfler iki bayttır", () => {
    assert.equal(utf8Bytes("abc"), 3);
    assert.equal(utf8Bytes("şğı"), 6);
    assert.equal(utf8Bytes(""), 0);
    // Karakterde sınırın altında, baytta üstünde olan metin
    const text = "ş".repeat(MAX_IMPORT_BYTES / 2 + 1);
    assert.ok(text.length < MAX_IMPORT_BYTES);
    assert.ok(utf8Bytes(text) > MAX_IMPORT_BYTES);
});
