import { describe, expect, test } from "vitest";
import { actionsFor, can, canManageUsers, canMedia, canReadAnalytics, canRefund, canStore, canStoreSettings, covers, type Grants, type StoreGrants } from "../src/index";

const grants = (input: Partial<Grants>): Grants => ({ content: {}, media: "none", users: false, ...input });
const ALL = ["read", "create", "update", "delete", "publish"] as const;
const ADMIN = grants({ content: { "*": [...ALL] }, media: "write", users: true });
const EDITOR = grants({ content: { "*": [...ALL] }, media: "write" });
const store = (input: Partial<StoreGrants>): StoreGrants => ({ products: "none", orders: "none", customers: "none", discounts: "none", settings: false, refunds: false, ...input });
const STORE_ALL = store({ products: "write", orders: "write", customers: "write", discounts: "write", settings: true, refunds: true });
// The role setupStore creates (docs/API.md §24)
const STORE_MANAGER = grants({ store: store({ products: "write", orders: "write", discounts: "write", customers: "read" }) });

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

    test("store areas by level; settings and refunds are their own flags", () => {
        expect(canStore(STORE_MANAGER, "products", "write")).toBe(true);
        expect(canStore(STORE_MANAGER, "customers")).toBe(true);
        expect(canStore(STORE_MANAGER, "customers", "write")).toBe(false);
        expect(canStoreSettings(STORE_MANAGER)).toBe(false);
        expect(canRefund(STORE_MANAGER)).toBe(false);
        expect(canRefund(grants({ store: STORE_ALL }))).toBe(true);
        expect(canStoreSettings(grants({ store: STORE_ALL }))).toBe(true);
    });

    test("a role saved before the store, or a damaged section, gives nothing in the store", () => {
        expect(canStore(ADMIN, "orders")).toBe(false);
        expect(canStore(null, "orders")).toBe(false);
        expect(canStoreSettings(undefined)).toBe(false);
        const odd = { ...grants({}), store: { products: "owner", orders: "write", settings: "yes", refunds: 1 } } as unknown as Grants;
        expect(canStore(odd, "products")).toBe(false);
        expect(canStore(odd, "orders", "write")).toBe(true);
        expect(canStore(odd, "discounts")).toBe(false);
        expect(canStoreSettings(odd)).toBe(false);
        expect(canRefund(odd)).toBe(false);
        const proto = { ...grants({}), store: Object.create({ refunds: true, products: "write" }) } as Grants;
        expect(canRefund(proto)).toBe(false);
        expect(canStore(proto, "products")).toBe(false);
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

    test("store: no area can be raised above the holder's level", () => {
        const holder = grants({ store: store({ products: "write", orders: "read" }) });
        expect(covers(holder, grants({ store: store({ products: "read", orders: "read" }) }))).toBe(true);
        expect(covers(holder, grants({ store: store({ products: "write" }) }))).toBe(true);
        expect(covers(holder, grants({ store: store({ orders: "write" }) }))).toBe(false);
        expect(covers(holder, grants({ store: store({ customers: "read" }) }))).toBe(false);
        expect(covers(holder, grants({ store: store({ discounts: "read" }) }))).toBe(false);
    });

    test("store: settings and refunds cannot be handed out without holding them", () => {
        expect(covers(STORE_MANAGER, grants({ store: store({ settings: true }) }))).toBe(false);
        expect(covers(STORE_MANAGER, grants({ store: store({ refunds: true }) }))).toBe(false);
        expect(covers(grants({ store: STORE_ALL }), grants({ store: store({ refunds: true, settings: true }) }))).toBe(true);
        expect(covers(grants({ store: store({ refunds: true }) }), grants({ store: store({ settings: true }) }))).toBe(false);
    });

    test("store: a missing section is all none, on either side", () => {
        expect(covers(EDITOR, STORE_MANAGER)).toBe(false);
        expect(covers(STORE_MANAGER, EDITOR)).toBe(false);
        expect(covers(grants({}), grants({ store: store({}) }))).toBe(true);
        expect(covers(grants({ store: store({}) }), grants({}))).toBe(true);
        expect(covers({ ...ADMIN, store: STORE_ALL }, { ...EDITOR, store: STORE_ALL })).toBe(true);
        expect(covers(null, grants({ store: store({ products: "read" }) }))).toBe(false);
    });
});
