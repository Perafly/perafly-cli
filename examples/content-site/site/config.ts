/*
 * `@site/config`: what the admin panel (`@perafly/admin`, at /admin) knows about this site. Read on the server and in
 * the browser.
 *
 * The panel builds its lists and forms from the collections in content/schema.json. This file only says where each
 * collection sits in the sidebar (`NAV`), how its list and form look (`VIEWS`) and which page of the site shows a
 * record (`publicPath`). A collection that is not named here still shows up: a list under "Content", a single under
 * Settings. What a person may do is decided by their role, on the API; nothing in this file grants anything.
 *
 * Reference: node_modules/@perafly/admin/docs/adapters.md (`@site/config`), docs/architecture.md §4 (`NAV`, `VIEWS`).
 */
import type { CollectionView, NavSection } from "@perafly/admin/core/admin";
import type { SiteConfig } from "@perafly/admin/contract";

/*
 * The site as the panel shows it. `lang` is the panel's language ("en" or "tr"); the site's own language is separate.
 * `timeZone` is the zone the panel shows dates and times in; the site prints post dates in UTC as well (lib/content.ts).
 *
 * No logo or mark: the sign-in page writes the name and the sidebar draws its first letter. To add them, put the files
 * in `public/` and give their real sizes (both must be readable on white):
 *
 *     logo: { src: "/logo.svg", width: 240, height: 48 },    wide logo: the sign-in page
 *     mark: { src: "/mark.png", width: 512, height: 512 },   square mark: the sidebar
 *
 * `url` is only shown by the page editor's search preview, and this site has no page editor. The panel reads the
 * site's address from the Perafly project.
 */
export const ADMIN: SiteConfig["ADMIN"] = {
    name: "Content site",
    url: "",
    lang: "en",
    timeZone: "UTC",
};

/**
 * No page editor: this site's sections are its own components (components/site/Sections.tsx), not editor blocks. The
 * editor's routes are not installed, and "Website", "Pages" and "SEO" do not appear in the panel.
 */
export const BUILDER = false;

/**
 * The first parts of the addresses that this site's code owns: the panel, the API routes, the journal and the
 * pictures in `public/images`. Only the page editor reads this list (it refuses to put a page there).
 */
export const PATH_RULES: SiteConfig["PATH_RULES"] = {
    builtin: [],
    reserved: ["admin", "api", "blog", "images"],
    templateParents: {},
};

/** The page of the site that shows a record ("View live", and where "Preview draft" opens); `null` when there is none */
export const publicPath: SiteConfig["publicPath"] = (collection, record) => {
    switch (collection) {
        // Site settings are the header and the footer of every page
        case "settings":
        case "home":
            return "/";
        case "posts": {
            // The same address the site links to (components/site/PostCard.tsx); the journal while there is no slug yet
            const slug = record?.slug;
            return typeof slug === "string" && slug ? `/blog/${encodeURIComponent(slug)}` : "/blog";
        }
        default:
            // Authors have no page of their own: they are shown on their posts
            return null;
    }
};

/** Shortcuts at the top of a record's page ("Call", "Send an email"): none */
export const quickLinks: SiteConfig["quickLinks"] = () => [];

/** Records counted apart on the panel's home page ("3 new"): none, editors write everything here themselves */
export const pending: SiteConfig["pending"] = () => null;

/*
 * The sidebar's sections, after "Files": the home page, then the journal. Site settings (a single in no section) stays
 * under Settings. Labels are in the panel's language (`ADMIN.lang`).
 */
export const NAV: readonly NavSection[] = [
    { id: "home-page", label: "Home page", items: [{ collection: "home" }] },
    { id: "journal", label: "Journal", description: "Posts and the people who write them.", items: [{ collection: "posts" }, { collection: "authors" }] },
];

/** How each collection looks in the panel: list columns and the cards of its form. Field names are content/schema.json's */
export const VIEWS: Readonly<Record<string, CollectionView>> = {
    home: {
        description: "The page visitors land on: the hero at the top and the sections under it.",
        groups: [
            { label: "Hero", fields: ["eyebrow", "title", "lead", "cta"] },
            { label: "Hero image", fields: ["hero"] },
            { label: "Sections", fields: ["sections"] },
        ],
    },
    posts: {
        description: "Journal posts. A published post has its own page at /blog/<slug>.",
        image: "cover",
        columns: ["title", "publishedOn"],
        createLabel: "New post",
        empty: { title: "No posts yet", text: "A new post stays a draft until you publish it." },
        groups: [
            { label: "Post", fields: ["title", "excerpt", "body"] },
            { label: "Cover image", fields: ["cover"] },
            { label: "Details", fields: ["slug", "author", "publishedOn", "tags"] },
        ],
    },
    authors: {
        description: "The people who write the journal. A post shows its author's name, role, photo and bio.",
        image: "photo",
        columns: ["name", "role"],
        createLabel: "Add author",
        empty: { title: "No authors yet", text: "Add an author, then choose them on a post." },
        groups: [
            { label: "Author", fields: ["name", "role", "bio"] },
            { label: "Photo", fields: ["photo"] },
        ],
    },
    settings: {
        description: "The site's name and tagline, the header links and the footer.",
        groups: [
            { label: "Site", fields: ["siteName", "tagline"] },
            { label: "Header", fields: ["navigation"] },
            { label: "Footer", fields: ["footerNote", "social"] },
        ],
    },
};
