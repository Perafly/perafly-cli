import assert from "node:assert/strict";
import { test } from "node:test";
import { trapTarget } from "./focusTrap";

test("odak tuzağı: uçlarda başa ya da sona döner, arada tarayıcıya bırakır", () => {
    assert.equal(trapTarget(2, 3, false), 0);
    assert.equal(trapTarget(0, 3, true), 2);
    assert.equal(trapTarget(1, 3, false), null);
    assert.equal(trapTarget(1, 3, true), null);
    assert.equal(trapTarget(0, 3, false), null);
});

test("odak tuzağı: odak içeride değilse ilk ya da son öğeye, öğe yoksa panelin kendisine", () => {
    assert.equal(trapTarget(-1, 3, false), 0);
    assert.equal(trapTarget(-1, 3, true), 2);
    assert.equal(trapTarget(5, 3, false), 0);
    assert.equal(trapTarget(-1, 0, false), -1);
    assert.equal(trapTarget(0, 1, false), 0);
    assert.equal(trapTarget(0, 1, true), 0);
});
