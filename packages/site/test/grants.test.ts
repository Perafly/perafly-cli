import { describe, expect, test } from "vitest";
import { actionsFor, can, canManageUsers, canMedia, canReadAnalytics, covers, type Grants } from "../src/index";

const grants = (input: Partial<Grants>): Grants => ({ content: {}, media: "none", users: false, ...input });
const ALL = ["read", "create", "update", "delete", "publish"] as const;
const ADMIN = grants({ content: { "*": [...ALL] }, media: "write", users: true });
const EDITOR = grants({ content: { "*": [...ALL] }, media: "write" });

describe("what a session may do", () => {
    test("a collection's own row replaces `*`; an empty row closes it", () => {
        const g = grants({ content: { "*": ["read"], posts: ["read", "update"], secrets: [] } });
        expect(actionsFor(g, "pages")).toEqual(["read"]);
        expect(actionsFor(g, "posts")).toEqual(["read", "update"]);
        expect(actionsFor(g, "secrets")).toEqual([]);
        expect(can(g, "posts", "update")).toBe(true);
        expect(can(g, "pages", "update")).toBe(false);
        expect(can(g, "secrets", "read")).toBe(false);
    });

    test("no grants, no `*` row and names from the prototype give nothing", () => {
        expect(actionsFor(null, "posts")).toEqual([]);
        expect(actionsFor(undefined, "posts")).toEqual([]);
        expect(actionsFor(grants({ content: { posts: ["read"] } }), "pages")).toEqual([]);
        expect(can(grants({ content: { "*": ["read"] } }), "constructor", "read")).toBe(true);
        expect(can(grants({}), "constructor", "read")).toBe(false);
        expect(can(grants({}), "__proto__", "read")).toBe(false);
    });

    test("traffic summary: only with `analytics`; a role without it cannot hand it out", () => {
        expect(canReadAnalytics(grants({}))).toBe(false);
        expect(canReadAnalytics(grants({ analytics: true }))).toBe(true);
        expect(covers(EDITOR, { ...EDITOR, analytics: true })).toBe(false);
        expect(covers({ ...ADMIN, analytics: true }, { ...EDITOR, analytics: true })).toBe(true);
    });

    test("media levels and user management", () => {
        expect(canMedia(grants({ media: "read" }))).toBe(true);
        expect(canMedia(grants({ media: "read" }), true)).toBe(false);
        expect(canMedia(grants({ media: "write" }), true)).toBe(true);
        expect(canMedia(grants({}))).toBe(false);
        expect(canMedia(null)).toBe(false);
        expect(canManageUsers(ADMIN)).toBe(true);
        expect(canManageUsers(EDITOR)).toBe(false);
    });
});

// The same cases as the server's own tests (perafly-backend tests/siteGrants.test.ts): the two must agree
describe("covers: nobody grants more than they hold", () => {
    test("admin covers everything; an editor cannot hand out user management", () => {
        expect(covers(ADMIN, ADMIN)).toBe(true);
        expect(covers(ADMIN, EDITOR)).toBe(true);
        expect(covers(EDITOR, ADMIN)).toBe(false);
        expect(covers(EDITOR, EDITOR)).toBe(true);
    });

    test("media and user management cannot be raised", () => {
        const holder = grants({ content: { "*": ["read"] }, media: "read", users: true });
        expect(covers(holder, grants({ media: "write" }))).toBe(false);
        expect(covers(holder, grants({ media: "read", users: true }))).toBe(true);
        expect(covers(grants({ media: "write" }), grants({ users: true }))).toBe(false);
    });

    test("widening through `*` is caught", () => {
        const holder = grants({ content: { posts: ["read", "update"] } });
        expect(covers(holder, grants({ content: { posts: ["read"] } }))).toBe(true);
        expect(covers(holder, grants({ content: { "*": ["read"] } }))).toBe(false);
        expect(covers(holder, grants({ content: { pages: ["read"] } }))).toBe(false);
        expect(covers(holder, grants({ content: { posts: ["read", "publish"] } }))).toBe(false);
    });

    test("a collection the holder has closed cannot be reopened by the wanted role's `*`", () => {
        const holder = grants({ content: { "*": ["read", "update"], secrets: [] } });
        expect(covers(holder, grants({ content: { "*": ["read"] } }))).toBe(false);
        expect(covers(holder, grants({ content: { "*": ["read"], secrets: [] } }))).toBe(true);
        expect(covers(holder, grants({ content: { "*": ["read"], secrets: ["read"] } }))).toBe(false);
    });

    test("what the holder has only in one collection cannot be given on `*`", () => {
        const holder = grants({ content: { "*": ["read"], posts: ["read", "update", "publish"] } });
        expect(covers(holder, grants({ content: { "*": ["read"], posts: ["update"] } }))).toBe(true);
        expect(covers(holder, grants({ content: { "*": ["read", "update"] } }))).toBe(false);
    });

    test("no holder covers only an empty role; no wanted role is always covered", () => {
        expect(covers(null, grants({}))).toBe(true);
        expect(covers(null, grants({ content: { "*": ["read"] } }))).toBe(false);
        expect(covers(undefined, grants({ media: "read" }))).toBe(false);
        expect(covers(EDITOR, null)).toBe(true);
    });
});
