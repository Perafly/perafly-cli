import { describe, expect, test } from "vitest";
import { can, canManageUsers, canMedia, editable, fieldPath, parseTarget, type Grants } from "../src/index";

describe("data-pf", () => {
    test("fieldPath joins names with dots and indexes with brackets", () => {
        expect(fieldPath("title")).toBe("title");
        expect(fieldPath("seo", "description")).toBe("seo.description");
        expect(fieldPath("sections", 0, "items", 12, "label")).toBe("sections[0].items[12].label");
    });

    test("editable marks a record's field; no record or `enabled: false` renders nothing", () => {
        const post = { id: "rec_8KqZ", title: "Hi" };
        expect(editable("posts", post)("title")).toEqual({ "data-pf": "posts:rec_8KqZ:title" });
        expect(editable("posts", "rec_8KqZ")("sections", 2, "heading")).toEqual({ "data-pf": "posts:rec_8KqZ:sections[2].heading" });
        expect(editable("home", "single")("title")).toEqual({ "data-pf": "home:single:title" });
        expect(editable("home", null)("title")).toEqual({});
        expect(editable("home", "single", false)("title")).toEqual({});
    });

    test("a value that is not exactly collection:record:field is never rendered or read", () => {
        expect(editable("Bad Name", "single")("title")).toEqual({});
        expect(editable("posts", "rec_1")("title\" onclick=\"x")).toEqual({});
        expect(editable("posts", "../x")("title")).toEqual({});
        expect(parseTarget("posts:rec_8KqZ:sections[2].heading")).toEqual({ collection: "posts", record: "rec_8KqZ", field: "sections[2].heading" });
        for (const bad of ["", "posts", "posts:rec_1", "posts:rec_1:title:extra", "posts:usr_1:title", "posts:rec_1:", "posts:rec_1:.title", "posts:rec_1:a[x]", "posts:rec_1:a..b", `posts:rec_1:${"a".repeat(600)}`, null, 5]) {
            expect(parseTarget(bad)).toBeNull();
        }
    });
});

describe("grants", () => {
    const grants: Grants = { content: { "*": ["read"], posts: ["read", "update"], secrets: [] }, media: "read", users: false };

    test("a collection's own row replaces `*`", () => {
        expect(can(grants, "pages", "read")).toBe(true);
        expect(can(grants, "pages", "update")).toBe(false);
        expect(can(grants, "posts", "update")).toBe(true);
        expect(can(grants, "secrets", "read")).toBe(false);
        expect(can(grants, "constructor", "read")).toBe(true);
        expect(can({ content: {}, media: "none", users: false }, "toString", "read")).toBe(false);
        expect(can(null, "posts", "read")).toBe(false);
    });

    test("media and users", () => {
        expect(canMedia(grants)).toBe(true);
        expect(canMedia(grants, true)).toBe(false);
        expect(canMedia({ ...grants, media: "write" }, true)).toBe(true);
        expect(canMedia(undefined)).toBe(false);
        expect(canManageUsers(grants)).toBe(false);
        expect(canManageUsers({ ...grants, users: true })).toBe(true);
    });
});
