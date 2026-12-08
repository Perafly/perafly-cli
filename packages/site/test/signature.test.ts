import { describe, expect, test } from "vitest";
import { parseHookEvent, verifySignature } from "../src/index";
import { sign } from "./helpers";

const SECRET = "pfw_test_secret";
const BODY = '{"id":"hkd_1","type":"record.published","collection":"posts","record":{"id":"rec_1"}}';
const T = 1765000000;
/** Produced by the API's own signer (perafly-backend `signHook`) for the values above */
const FROM_API = "t=1765000000,v1=98183ce3cf13cdfac68c4727e6d44e283d8ddb37ddec6c70684a85e1972b4401";

describe("verifySignature", () => {
    test("accepts the API's signature", async () => {
        expect(await verifySignature(SECRET, BODY, FROM_API, { now: T })).toBe(true);
        expect(await sign(SECRET, BODY, T)).toBe(FROM_API);
        expect(await verifySignature(SECRET, BODY, ` t=${T} , v1=${FROM_API.split("v1=")[1]} `, { now: T + 300 })).toBe(true);
    });

    test("rejects another secret, a changed body and a changed signature", async () => {
        expect(await verifySignature("pfw_other", BODY, FROM_API, { now: T })).toBe(false);
        expect(await verifySignature(SECRET, `${BODY} `, FROM_API, { now: T })).toBe(false);
        expect(await verifySignature(SECRET, BODY, FROM_API.replace(/.$/, "0"), { now: T })).toBe(false);
        // The timestamp is part of what is signed
        expect(await verifySignature(SECRET, BODY, FROM_API.replace(`t=${T}`, `t=${T + 1}`), { now: T })).toBe(false);
    });

    test("rejects an old or future timestamp", async () => {
        expect(await verifySignature(SECRET, BODY, FROM_API, { now: T + 301 })).toBe(false);
        expect(await verifySignature(SECRET, BODY, FROM_API, { now: T - 301 })).toBe(false);
        expect(await verifySignature(SECRET, BODY, FROM_API, { now: T + 301, tolerance: 600 })).toBe(true);
    });

    test("rejects a missing or malformed header and an empty secret", async () => {
        for (const header of [null, undefined, "", "v1=abc", `t=${T}`, `t=${T},v1=xyz`, `t=${T},v1=${"A".repeat(64)}`, `t=1.5,v1=${"a".repeat(64)}`, `t=,v1=${"a".repeat(64)}`]) {
            expect(await verifySignature(SECRET, BODY, header, { now: T })).toBe(false);
        }
        expect(await verifySignature("", BODY, await sign("", BODY, T).catch(() => FROM_API), { now: T })).toBe(false);
    });
});

describe("parseHookEvent", () => {
    test("returns the event, or null for anything else", () => {
        expect(parseHookEvent(BODY)).toMatchObject({ type: "record.published", collection: "posts", record: { id: "rec_1" } });
        for (const bad of ["", "not json", "null", "[]", '{"type":"record.created"}', '{"type":"x","collection":"posts","record":{}}']) expect(parseHookEvent(bad)).toBeNull();
    });
});
