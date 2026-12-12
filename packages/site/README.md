# @perafly/site

Content for sites published with [Perafly](https://perafly.com): a typed client for the project's collections, sign-in
for the site's own users and roles, and the small pieces a site needs so that Perafly Studio can preview drafts and
edit the page visually.

- **No dependencies.** One `fetch`-based client that runs on the server, at the edge and in the browser.
- **One API.** Everything here calls the open API (`/v1`). Studio uses the same endpoints, so an admin panel you
  write yourself can do whatever Studio does.
- **Three entry points.** `@perafly/site` (client, helpers), `@perafly/site/next` (Next.js App Router),
  `@perafly/site/react` (the Studio bridge loader).

> Status: `0.1.0` on npm (`npm install @perafly/site`); `0.2.0` ready, not published (store, cart, traffic summary). The
> example site in this repository (`examples/content-site`) installs it from npm, together with `@perafly/admin`.

## Contents

1. [Quick start (Next.js)](#1-quick-start-nextjs)
2. [The client](#2-the-client)
3. [Drafts, publishing and revisions](#3-drafts-publishing-and-revisions)
4. [Site users, roles and your own admin panel](#4-site-users-roles-and-your-own-admin-panel)
5. [Media](#5-media)
   - [Store](#5a-store)
   - [Traffic summary](#5b-traffic-summary)
6. [Next.js helpers](#6-nextjs-helpers)
7. [Visual editing: `data-pf` and the edit bridge](#7-visual-editing-data-pf-and-the-edit-bridge)
8. [Errors and limits](#8-errors-and-limits)
9. [Development](#9-development)

## 1. Quick start (Next.js)

A published project already has these environment variables; for local work put them in `.env.local`
(`perafly env ls` shows the public ones, `perafly data keys` creates the secret key):

| Variable | Used for |
| --- | --- |
| `PERAFLY_PROJECT_ID` | The project (`prj_…`) |
| `PERAFLY_API_URL` | The API origin (`https://api.perafly.com`) |
| `PERAFLY_SECRET_KEY` | Server-side reads (`pfk_…`); falls back to `PERAFLY_PUBLISHABLE_KEY` |
| `PERAFLY_WEBHOOK_SECRET` | Verifying the change hook (`pfw_…`) |

```ts
// lib/content.ts
import { serverClient } from "@perafly/site/next";

export interface Post { title: string; slug: string; body: string }

export const getPosts = async () => (await serverClient()).collection<Post>("posts").list({ sort: "-createdAt" });
```

```tsx
// app/blog/[slug]/page.tsx
import { notFound } from "next/navigation";
import { editable } from "@perafly/site";
import { serverClient } from "@perafly/site/next";

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
    const perafly = await serverClient();
    const post = await perafly.collection<Post>("posts").first({ filter: { slug: (await params).slug } });
    if (!post) notFound();
    const edit = editable("posts", post);
    return (
        <article>
            <h1 {...edit("title")}>{post.title}</h1>
            <div {...edit("body")} dangerouslySetInnerHTML={{ __html: post.body }} />
        </article>
    );
}
```

```ts
// app/api/perafly/revalidate/route.ts — the collection's change hook points here
import { revalidateHandler } from "@perafly/site/next";
export const POST = revalidateHandler();

// app/api/perafly/preview/route.ts — Studio opens drafts through here
import { previewHandler } from "@perafly/site/next";
export const GET = previewHandler();
```

```tsx
// app/layout.tsx — lets Studio edit the page visually; does nothing for visitors
import { PeraflyBridge } from "@perafly/site/react";
<body>{children}<PeraflyBridge /></body>
```

Then tell the project where things are (once):

```bash
perafly data apply content/schema.json        # collections, with hook.path = /api/perafly/revalidate
perafly studio --preview-path /api/perafly/preview
perafly studio                                # opens Studio
```

`richtext` values are sanitized by the API when they are written (a fixed set of tags and attributes, no scripts, no
event handlers), which is why rendering them as HTML is safe.

## 2. The client

```ts
import { createClient } from "@perafly/site";

const perafly = createClient({
    project: "prj_…",            // id or project name
    key: "pfp_…",                // publishable key (browser-safe) or secret key (pfk_…, server only)
    // token: "pfu_…",           // a site session instead of a key; a string or a function called per request
    // baseUrl: "https://api.perafly.com",
    // draft: true,              // read the draft view by default
    // fetch, init               // your fetch; extra fetch options for every request, or per request
});
```

The client is stateless: it stores nothing and sets no cookie. The secret key is refused in a browser.

| Credential | Sees | Notes |
| --- | --- | --- |
| Publishable key `pfp_…` | What the collection's rules make `public` | Published view only; never drafts |
| Secret key `pfk_…` | Every collection | Server only |
| Site session `pfu_…` | What its role grants | A site user, a team member in Studio, or a read-only preview |

### Collections

```ts
const posts = perafly.collection<Post>("posts");

await posts.list({ filter: { category: "news", views: { gte: 100 } }, sort: "-createdAt", limit: 20 });
await posts.all({ sort: "title" });               // follows cursors; up to `max` records (default 1000)
await posts.first({ filter: { slug: "hello" } }); // or null
await posts.get("rec_…");                         // or null
await posts.create({ title: "Hello", slug: "hello" });
await posts.update("rec_…", { title: "Hello again", subtitle: null }); // null removes a field
await posts.delete("rec_…");
```

Filters and sorting work on indexed fields and on `id`, `createdAt`, `updatedAt`. Operators: `eq` (the default),
`ne`, `gt`, `gte`, `lt`, `lte`, `in`. `list` returns `{ data, nextCursor }`.

### Singles

A `kind: "single"` collection has one record (a home page, site settings).

```ts
const home = perafly.single<Home>("home");
await home.get();                  // null before the first write
await home.save({ title: "Welcome" });
```

### Schema

`perafly.collections.list()` and `.get(name)` return the field definitions (labels, help texts, types, block types).
A site session gets the collections it may read, which is all a generated form needs.

### Field values

| Type | Value |
| --- | --- |
| `text`, `select`, `date` | `string` (`date`: ISO 8601) |
| `number`, `boolean` | `number`, `boolean` |
| `richtext` | Sanitized HTML `string` |
| `image` | `{ src, alt?, width?, height? }` (`ImageValue`) |
| `link` | `{ href, label?, newTab? }` (`LinkValue`) |
| `object` | `{ …fields }` |
| `list` | `Array` of the item type |
| `blocks` | `[{ type: "<block name>", …fields }]` (`Block`) |
| `file`, `relation` | Storage path; id of the related record |
| `json` | Anything |

An update replaces a top-level field whole: nested values are not merged.

## 3. Drafts, publishing and revisions

In a collection with `drafts: true` a record has a **published** view (what the site shows) and a **draft**. Writes go
to the draft. Records carry `_status` (`draft`, `published`, `changed`) and `_publishedAt`.

```ts
await posts.list({}, { draft: true });                 // the draft view (not with a publishable key)
await posts.update(id, { title: "New" });              // saves a draft; the site does not change
await posts.publish(id);                               // now it does
await posts.update(id, { title: "Fix" }, { publish: true });
await posts.unpublish(id);

const [latest] = await posts.revisions(id);            // one per publish, newest first, last 20
await posts.restore(id, latest.id);                    // back into the draft; publish to go live
```

Drafts skip `required` checks, so half-written content can be saved; publishing validates the whole record.

A collection without drafts has one state per record. Reading it with `draft: true` returns that state, so a preview
can read every collection the same way; publishing, unpublishing and revisions answer `drafts_disabled` there.

## 4. Site users, roles and your own admin panel

Site users belong to one project. They are not Perafly accounts: they sign in to *your* site or to Studio, and can do
only what their role grants.

```ts
const session = await perafly.auth.login(email, password);   // { token: "pfu_…", expiresAt, user, role, grants, project }
const me = perafly.withToken(session.token);

await me.auth.me();
await me.auth.update({ currentPassword, newPassword });
await me.auth.logout();
await perafly.auth.forgotPassword(email);                     // always resolves
await perafly.auth.setPassword({ token: "pfi_…", password }); // the invitation or reset link's token
```

Where the token lives is your decision. On a server-rendered site keep it in an `HttpOnly` cookie and call the API
from the server (the example site's `/admin` does this with Server Actions); the token then never reaches browser
JavaScript.

A role's grants are data:

```ts
await me.roles.create({
    name: "writer", label: "Writer",
    grants: { content: { "*": ["read"], posts: ["read", "create", "update"] }, media: "write", users: false }
});
await me.users.create({ email: "ada@example.com", role: "writer" });   // sends an invitation; setPasswordUrl is returned once
await me.users.update("usr_…", { role: "editor" });
```

- `content`: per collection (or `*`), any of `read`, `create`, `update`, `delete`, `publish`. A collection's own row
  replaces `*`; an empty row closes it.
- `media`: `none`, `read`, `write`. `users`: may manage users and roles.
- Nobody can grant more than they hold (`grant_exceeds_own`). The built-in `admin` role cannot be changed.

`can(session.grants, "posts", "publish")`, `canMedia(grants, true)` and `canManageUsers(grants)` answer the same
questions the server does; use them to show or hide controls. `covers(session.grants, role.grants)` is the rule behind
`grant_exceeds_own`: when it is false, this session cannot create, change, delete or hand out that role, so an admin
panel can show the role read-only instead of letting the save fail. The server stays the judge.

Every user has a role. A role that people still have cannot be deleted (`role_in_use`): give them another one first.
A session's `role` is `null` for a team member (their rights come from the team role) and in a preview session.

Invitation and reset links open the site's own password page: `https://<site>/admin/set-password?token=pfi_…` by
default (the page of `@perafly/admin`), or the project's `setPasswordPath` if it is set. That page calls
`auth.setPassword`.

You rarely need to build this yourself: `@perafly/admin` is the finished panel every Perafly site can install at its own
`/admin` (content, files, users, roles, account; Turkish or English). The example site in this repository uses it
(`examples/content-site`).

## 5. Media

```ts
await me.media.list({ prefix: "public/images/" });
const object = await me.media.upload("public/images/hero.jpg", file);   // Blob, ArrayBuffer, typed array or string
await me.media.move({ from: "public/a.jpg", to: "public/b.jpg" });
await me.media.delete({ path: "public/b.jpg" });
```

Files under `public/` are served at `https://<site>/_files/<path after public/>`; that is the `src` to store in an
`image` field (`object.url`, or the path `/_files/images/hero.jpg`).

## 5a. Store

A site can sell. Products, orders, discounts and customers are the project's own collections (set them up once with
`perafly store setup`); the site reads products like any collection. What a collection can't do safely is Perafly's:
checkout prices the order on the server, holds the stock for 30 minutes and opens a payment page on the **site owner's**
Efespay account (the key is connected once with `perafly store payments connect`; it never reaches the site).

```tsx
"use client";
import { createClient, createCart, formatMoney } from "@perafly/site";
import { useCart } from "@perafly/site/react";

const perafly = createClient({ project: process.env.NEXT_PUBLIC_PERAFLY_PROJECT_ID!, key: process.env.NEXT_PUBLIC_PERAFLY_KEY });
const cart = createCart(); // localStorage; product references and quantities only, never prices

export function AddToCart({ product }: { product: string }) {
    const { add } = useCart(cart);
    return <button onClick={() => add(product)}>Add to cart</button>;
}

export async function pay(customer: { email: string; name: string; shippingAddress: { line1: string; city: string } }) {
    const { paymentUrl } = await perafly.store.checkout({ lines: cart.lines(), ...customer, locale: "en" });
    location.assign(paymentUrl); // Efespay's hosted page; it returns to the store's success path
}
```

The thank-you page reads the order with the view token the payment page appends (`?order=rec_…&token=pfv_…`):

```ts
import { orderFromReturnUrl } from "@perafly/site";
const ref = orderFromReturnUrl(location.href);
if (ref) {
    const order = await perafly.store.order(ref.order, ref.token); // no customer details come back
    if (order.status === "paid") cart.clear();
}
```

| Call | Credential | What it does |
| --- | --- | --- |
| `store.checkout(input)` | publishable key | Lines (record id or slug, 1–99 each), customer, address, optional discount code → `{ order, paymentUrl }` |
| `store.order(id, token)` | none (the view token) | The order for the thank-you page |
| `store.settings()` | site session or team key | Currency, shipping, return paths, whether payments are connected |
| `store.fulfill(id, input)` | team key, or a session whose role updates `orders` | Marks a paid order as shipped and emails the customer |

Errors carry a stable `code`: `store_out_of_stock` (`available`), `store_product_unavailable`, `store_discount_invalid`
(`reason`), `store_payments_not_configured`, `store_payment_unavailable` (nothing was charged, the stock was put back).

## 5b. Traffic summary

`analytics({ range })` (`7d`, `30d` default, `90d`) returns page views and visitors with the previous period, a daily
series, top pages and referrers. A site session needs the `analytics` permission (the `admin` role has it); a team key
needs `usage.read`. `measured: false` means the host's traffic is not collected yet.

## 6. Next.js helpers

`@perafly/site/next` needs the App Router (Next.js 14 or newer).

### `serverClient(options?)`

The client for Server Components, Route Handlers and Server Actions, configured from the environment.

- **Normally** it reads the published view with the project key. Reads are tagged `perafly` and
  `perafly:<collection>` and kept for `revalidate` seconds (default 60; `false` keeps them until the hook says
  otherwise; `0` disables caching).
- **In Draft Mode** it reads drafts with the visitor's preview token and caches nothing. `perafly.draft` is `true`.
  Collections without drafts are read as they are. If the preview session has ended, the page falls back to the
  published view instead of failing.

Pages stay static: cookies are read only once Draft Mode is on.

### `revalidateHandler(options?)`

`POST` handler for the change hook. It verifies `Perafly-Signature` (HMAC-SHA256 over `"<t>.<raw body>"`, five-minute
window, constant-time), then expires the collection's tag so the next visitor gets the new content.

```ts
export const POST = revalidateHandler({
    paths: (event) => (event.collection === "posts" ? ["/blog"] : []),   // extra revalidatePath calls
    onEvent: async (event) => { /* reindex search… */ }
});
```

Events: `record.created`, `record.updated`, `record.deleted`; in a collection with drafts, `record.published` and
`record.unpublished` (saving a draft sends nothing). Outside Next.js use `verifySignature(secret, rawBody, header)` and
`parseHookEvent(rawBody)` from `@perafly/site`.

### `previewHandler()` and `exitPreviewHandler()`

`GET <previewPath>?token=<pfu_…>&to=<path>` is what Studio opens. The handler asks the API who the token is, accepts
only a read-only `preview` session, turns Draft Mode on, stores the token in an `HttpOnly` cookie that expires with it,
and redirects to `to` (a path on the site; anything else becomes `/`).

Inside Studio's frame the site is a third party, so on https both cookies are `SameSite=None; Secure; Partitioned`. A
browser that refuses third-party cookies even when partitioned shows the published page in the frame; the preview in a
new tab works everywhere.

## 7. Visual editing: `data-pf` and the edit bridge

Mark what an element shows:

```tsx
const edit = editable("home", home);            // a record, an id, or "single"
<h1 {...edit("title")}>{home.title}</h1>
<img {...edit("hero")} src={home.hero.src} alt={home.hero.alt ?? ""} />
{home.sections.map((section, i) => (
    <section key={i} {...edit("sections", i)}>
        <h2 {...edit("sections", i, "heading")}>{section.heading}</h2>
    </section>
))}
```

The attribute's value is `collection:record:field`, for example `home:single:sections[0].heading`. It reveals nothing
that reading the content does not, so it can stay in production markup; pass `false` as the third argument of
`editable` to render it only in a preview.

`<PeraflyBridge />` (or `connectStudio()` from `@perafly/site` on a site without React) does nothing unless the page is
framed. In a frame it posts `pf:hello` to the allowed Studio origin and, when that origin answers as the framing
window, loads `<studio origin>/studio/bridge.js`. `studioOrigin` defaults to `https://perafly.com`; pass
`["https://perafly.com", "http://localhost:5281"]` to also edit from a local Studio.

### Edit bridge (protocol v1)

Messages are `postMessage` objects `{ type: "pf:…", … }` between Studio (the parent window) and the page (the frame).

**Trust.** The page loads the bridge only from an allowed origin that proved to be its parent. The bridge accepts
messages only from the parent window at the origin it was loaded from, and posts only to that origin. Studio accepts
messages only from its frame's window at the site's origin. The page never receives a token, and unsaved rich text is
never sent to it: it appears after saving, when the page reloads with the draft.

| Direction | Message | Meaning |
| --- | --- | --- |
| page → Studio | `pf:hello { v }` | A Perafly site is in the frame (sent by the loader) |
| Studio → page | `pf:init { v }` | Load the bridge; later, repeat `pf:ready` |
| page → Studio | `pf:ready { v, path, title, targets }` | Bridge running. `targets`: the page's `data-pf` values (at most 500) |
| page → Studio | `pf:navigate { v, path, title, targets }` | The path or the set of marked fields changed (client-side navigation) |
| page → Studio | `pf:select { target, rect }` | An editable element was clicked. `rect`: its box in the frame's viewport |
| Studio → page | `pf:mode { edit, accent?, accentText? }` | Edit mode: clicks on marked elements select instead of acting. Colors are `#rrggbb` |
| Studio → page | `pf:highlight { target }` | Outline that field (or the closest marked field around it) and scroll to it; `null` clears |
| Studio → page | `pf:patch { target, value }` | Show an unsaved value in place |
| Studio → page | `pf:refresh` | Reload to show saved drafts; the scroll position is kept |

`pf:patch` is deliberately narrow. A string, number, boolean or `null` changes the element's text, and only when the
element holds a single text node (or nothing). `{ src, alt? }` changes an `<img>` (the element or the first one inside
it); `src` must be a path on the site or an `https:` address. For the new address to be the one that shows, `srcset`
and `sizes` are cleared on the image, and `srcset` on the `<source>` elements of its `<picture>`. `{ href, label? }`
changes an `<a>`; `href` must be a path, a fragment, or `https:`, `http:`, `mailto:`, `tel:`. Nothing is ever written
as HTML and no node is removed, so the site's framework keeps owning its DOM.

A site can handle `pf:refresh` itself: cancel the `perafly:refresh` event on `window` and refresh softly
(`router.refresh()`).

After every `pf:ready` Studio sends its state again (`pf:mode`, then `pf:highlight`).

## 8. Errors and limits

Every failed call throws `PeraflyError` with `status`, `code`, `detail`, `field`, `requestId` and `retryAfter`.

```ts
import { isPeraflyError } from "@perafly/site";

try { await posts.publish(id) } catch (error) {
    if (isPeraflyError(error, "validation_error")) showFieldError(error.field);   // "sections[0].heading"
    else if (isPeraflyError(error, "forbidden")) showNoAccess();
    else throw error;
}
```

Common codes: `validation_error` (400, `field`), `unauthorized` (401), `invalid_credentials` (401), `forbidden` (403),
`grant_exceeds_own` (403), `record_not_found` (404; `get` returns `null` instead), `drafts_disabled` (409),
`cannot_change_self` (409), `plan_limit_site_users` (402), `rate_limited` (429, `retryAfter`). `network_error` has
status 0. The full list is in the API reference.

Rate limits: 600 requests a minute for a site session or the secret key; 300 reads and 30 writes a minute per visitor
with the publishable key; 10 sign-in attempts a minute per visitor, and five failed attempts per email in 15 minutes.
Record requests with a key, a site user or a preview count toward the plan's monthly data requests.

## 9. Development

```bash
npm run typecheck   # sources and tests; then the sources alone, without Node's types
npm test            # vitest; `next` and `react` are replaced with in-memory stubs
npm run build       # dist/ (ESM + types)
```

The build tools are the CLI repository's own (run `npm install` at the repository root). One copy follows this source
and is refreshed by a script, never edited by hand: Studio's (`npm run studio:sdk` in `perafly-frontend`). The example
site installs the package from npm; to try an unpublished change in a site, use `npm run admin:pack -- --to <site>
--install` at the repository root (it packs this package together with `@perafly/admin`).
The Studio side of the protocol lives in `perafly-frontend` (`public/studio/bridge.js` and the Studio pages); the API
contract is `perafly-backend/docs/API.md` §20 and §23.
