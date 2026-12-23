# @perafly/site

Content for sites published with [Perafly](https://perafly.com): a typed client for the project's collections, sign-in
for the site's own users and roles, and the small pieces a site needs so that Perafly Studio can preview drafts and
edit the page visually.

- **No dependencies.** One `fetch`-based client that runs on the server, at the edge and in the browser.
- **One API.** Everything here calls the open API (`/v1`). Studio uses the same endpoints, so an admin panel you
  write yourself can do whatever Studio does.
- **Three entry points.** `@perafly/site` (client, helpers), `@perafly/site/next` (Next.js App Router),
  `@perafly/site/react` (the Studio bridge loader).

> Status: `0.3.0` adds the commerce module (catalogue, variants, quote, store admin, extensions, site assistant) to
> `0.2.0` (store checkout, cart, traffic summary). Install it with `npm install @perafly/site`. The example sites in
> this repository (`examples/content-site`, `examples/shop-site`) install it from npm, together with `@perafly/admin`.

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

Change hooks depend on the plan (the free plan has none). There, `perafly data apply content/schema.json --no-hooks`
applies the rest of the file, and `serverClient()` reads show a change when `revalidate` runs out (default 60
seconds) instead of at once.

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
- `store` (optional): `products`, `orders`, `customers`, `discounts` each `none`, `read` or `write`, and the flags
  `settings` and `refunds`. A role without the section has nothing in the store. See [Store](#5a-store).
- Nobody can grant more than they hold (`grant_exceeds_own`). The built-in `admin` role cannot be changed.

`can(session.grants, "posts", "publish")`, `canMedia(grants, true)`, `canManageUsers(grants)`,
`canStore(grants, "orders", "write")`, `canStoreSettings(grants)` and `canRefund(grants)` answer the same questions the
server does; use them to show or hide controls. `covers(session.grants, role.grants)` is the rule behind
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

A site can sell (backend `docs/API.md` §24). Products, categories, discounts, customers and orders are the store's own
resources under `/store/…`, with their own ids (`prd_` product, `var_` variant, `cat_` category, `dsc_` discount,
`cus_` customer, `ord_` order). Turn the store on once with `store.setup()` (or `perafly store setup`); a store from
before the commerce module is imported once by the server. Checkout prices the order on the server, holds the stock
until the payment session ends and opens a payment page on the **site owner's** Efespay account (the key is connected
once with `perafly store payments connect`; it never reaches the site).

Money is always integer minor units (`priceMinor`, `totalMinor`: kuruş, cents). Tax rates are basis points (`2000` is
20%); prices include tax unless the store says otherwise.

### Catalogue (product pages)

Catalogue reads use the project key and carry no stock counts: each variant says whether it is `available`.

```ts
import { serverClient } from "@perafly/site/next";
import { priceRange, productUrl } from "@perafly/site";

const perafly = await serverClient();
const storefront = await perafly.store.storefront();          // currency, ready, pickup, checkout fields, cart, paths
const page = await perafly.store.products.list({ category: "bardak", sort: "-created", limit: 24, offset: 0 });
// { data: CatalogProduct[], total, limit, offset }
for (const product of page.data) {
    const href = productUrl(storefront.paths, product);       // "/urun/<slug>" from the paths setting
    const price = priceRange(product, storefront.currency);   // "₺100,00" or "₺100,00 – ₺150,00"
}
const product = await perafly.store.products.get("cay-bardagi");   // id or slug
const categories = await perafly.store.categories();          // with the number of products on sale in each
```

`products.list` takes `q` (searches name, SKU, tags and category names; Turkish letters folded), `category` (id or
slug, subcategories included), `tag`, `featured`, `onSale`, `ids` (a list or comma-separated, at most 50), `sort`
(`created`, `name`, `price`, `updated`, each with `-`), `limit` (default 24) and `offset`.

Through `serverClient()` these reads (`store.storefront`, `store.products`, `store.categories`) are cached with the
tags `perafly` and `perafly:store` (`STORE_TAG`) for `revalidate` seconds (default 60). There is no store change hook
yet: a stock or price change reaches a cached page within that window. Quote and checkout always read live data, and
everything else in the store, extensions and assistant is `no-store`.

### Variants

A product has 1–100 variants. A simple product has exactly one variant and no `optionNames`; a product with options
has up to three `optionNames` and one variant per combination. `variantFor(product, chosen)` finds the variant for the
options the visitor picked (`null` until every option is chosen); for a simple product it is the one variant.

```ts
import { variantFor } from "@perafly/site";
const variant = variantFor(product, { Renk: "Kırmızı", Beden: "M" });
// variant?.priceMinor, variant?.compareAtMinor (crossed-out price), variant?.available, variant?.maxQuantity
```

### Cart, quote and checkout

```tsx
"use client";
import { createClient, createCart, formatMoney } from "@perafly/site";
import { useCart } from "@perafly/site/react";

const perafly = createClient({ project: process.env.NEXT_PUBLIC_PERAFLY_PROJECT_ID!, key: process.env.NEXT_PUBLIC_PERAFLY_KEY });
const cart = createCart(); // localStorage; product and variant references and quantities only, never prices

export function AddToCart({ product, variant }: { product: string; variant?: string }) {
    const { add } = useCart(cart);
    return <button onClick={() => add({ product, variant })}>Add to cart</button>;
}

const quote = await perafly.store.quote({ lines: cart.lines(), country: "TR", discountCode: "YAZ" });
// lines at today's prices, problems[], discount, shippingOptions[], taxMinor, totalMinor, canCheckout

const { paymentUrl } = await perafly.store.checkout({
    lines: cart.lines(), email, name, shippingAddress: { line1, city, country: "TR" },
    shippingOption: quote.shippingOption ?? undefined, discountCode: "YAZ", acceptPolicies: true,
    expectedTotalMinor: quote.totalMinor, locale: "en"
});
location.assign(paymentUrl); // Efespay's hosted page; it returns to the store's success path
```

Cart lines are `{ product, variant?, quantity }` and are keyed by product and variant: `add("prd_…")` is the product
without a variant, `add({ product, variant })` one of its variants; `set` and `remove` take the same. The cart is kept
under `perafly:cart:v2`; a 0.2.0 cart (`perafly:cart`) is moved there once. `variant` is needed only when the product
has more than one. The 0.2.0 checkout body (`lines[{ product, quantity }]`, `email`, `name`, `shippingAddress`, …) still
works.

The quote's `country` is an estimate for the delivery options and the tax. At checkout the server takes the tax country
from `shippingAddress.country`, or the store's country for pickup and for carts that need no shipping; a `country`
sent with the checkout changes nothing. Show the cart's total as an estimate until the address is known.

`expectedTotalMinor` is the total the customer saw: when the server's differs, no order is placed
(`store_price_changed`, with the server's `totalMinor`). `shippingAddress` is needed when the cart has a physical
product and the order is not picked up (`shippingOption: "pickup"`). `acceptPolicies` must be `true` when the store has
terms. Answers to the store's extra checkout fields go in `extra`, by field name.

The thank-you page reads the order with the view token the payment page appends (`?order=ord_…&token=pfv_…`). No
credential is sent and no customer details come back:

```ts
import { orderFromReturnUrl } from "@perafly/site";
const ref = orderFromReturnUrl(location.href);
if (ref) {
    const order = await perafly.store.order(ref.order, ref.token);   // StoreOrderView
    if (order.paymentStatus === "paid") cart.clear();
}
```

Since 0.3.0 the type of this order is `StoreOrderView` (it was `StoreOrder` in 0.2.0). `StoreOrder` is now the full
order that `store.admin.orders` returns; a page typed with the old name needs the new one.

| Call | Credential | What it does |
| --- | --- | --- |
| `store.storefront()` | project key | What cart and checkout need: currency, `ready`, pickup, checkout fields and policies, cart behaviour, paths |
| `store.products.list(query)` / `.get(idOrSlug)` | project key | Products on sale → `{ data, total, limit, offset }` / one product |
| `store.categories()` | project key | Categories with product counts (the array) |
| `store.quote(input)` | project key | Prices a cart; reserves nothing |
| `store.checkout(input)` | project key | Places the order → `{ order, paymentUrl, expiresAt }` |
| `store.order(id, token)` | none (the view token) | The order for the thank-you page |
| `store.setup()` | team key, or a session with store settings | Turns the store on; safe to repeat |
| `store.settings()` / `.updateSettings(changes)` | site session or team key; changing needs store settings | Each group sent replaces that group whole |
| `store.fulfill(id, input?)` | team key, or a session with orders `write` | Same as `store.admin.orders.fulfill` |

### Store admin

`store.admin` is the panel's side: a team key, or a site session whose role has the store permissions. List methods
return `{ data, total, limit, offset }` (`limit` 1–100, `offset` up to 5,000). A filter that takes several values
accepts a list or a comma-separated string.

```ts
const admin = me.store.admin;
await admin.summary();                                              // counts for the store home and the setup checklist
await admin.products.list({ q: "kupa", visibility: ["public", "scheduled"], stock: "low", sort: "-updated" });
const mug = await admin.products.create({ name: "Kupa", priceMinor: 25000, stock: 10, sku: "KUPA-1" });
await admin.products.update(mug.id, { optionNames: ["Renk"], variants: [{ id: mug.variants[0]!.id, options: { Renk: "Mavi" } }, { options: { Renk: "Yeşil" }, priceMinor: 26000 }] });
await admin.products.adjustStock(mug.id, { variant: "var_…", delta: -1 });           // or { set: 4, expected: 5 }
await admin.products.bulk({ action: "set_visibility", ids: [mug.id], visibility: "hidden" });
await admin.products.import({ csv, dryRun: true });                 // one row per variant
const { filename, csv: file } = await admin.products.export();      // JSON with the CSV text
await admin.categories.create({ name: "Bardak", parentId: null });
await admin.discounts.create({ name: "Yaz", code: "YAZ", kind: "percent", value: 10, scope: { type: "order" } });
await admin.customers.list({ q: "ayşe", sort: "-spent" });
await admin.orders.list({ view: "unfulfilled" });                   // default view: paid orders only
await admin.orders.fulfill("ord_…", { lines: [{ line: "…", quantity: 1 }], carrier: "…", trackingNumber: "…" });
await admin.orders.note("ord_…", "Called the customer");
await admin.orders.refund("ord_…", { amountMinor: 1500 }, { idempotencyKey: crypto.randomUUID() });
await admin.orders.cancel("ord_…", { reason: "…" }, { idempotencyKey: crypto.randomUUID() });
```

- `products.update` never writes stock: use `adjustStock` (`delta`, or `set` with an optional `expected`; `set: null`
  stops tracking). `variants`, when sent, is the whole list: a variant with an `id` is kept, one without is new, a
  missing one is removed. A simple product takes the variant's fields at the top level.
- One discount applies per order: the customer's code or an automatic discount, whichever saves more.
- Orders: `status` keeps its six values; `paymentStatus` (`pending`, `paid`, `partially_refunded`, `refunded`) and
  `fulfillmentStatus` (`unfulfilled`, `partial`, `fulfilled`) say more. `view` is `all` (paid), `unfulfilled`,
  `fulfilled`, `cancelled`, `pending` (waiting for payment) or `abandoned`. `orders.get` is the whole order (customer,
  addresses, fulfilments, refunds, timeline) and `taxCountry`, the country the tax was computed for (the shipping
  address's, or the store's for pickup and for carts that need no shipping; `null` on older orders).
- `refund` and the cancel of a **paid** order send an `Idempotency-Key` (8–128 characters; keep the same key when you
  retry). They are a person's job with the `refunds` permission: agent keys and assistant connections get 403. A refund
  stays `pending` until Efespay confirms it.
- `orders.export` carries customer details: it needs orders `read` and customers `read`, and the plan's data export.

Permissions (`grants.store`): `products` covers products, categories, tags, stock, import and export; `orders` read is
the list and detail, write is fulfil, note and cancelling an unpaid order; `customers` read is the list and detail,
write is edit; `discounts` read is the list, write is create, edit and delete; `settings` is the store settings and
setup; `refunds` is refunds and cancelling a paid order. `setup()` creates a `store-manager` role (products, orders and
discounts `write`, customers `read`). `canStore(grants, area, level)`, `canStoreSettings(grants)` and
`canRefund(grants)` mirror the server; it stays the judge.

### Extensions

First-party extensions the project can connect (backend `docs/API.md` §25). Reading needs any site session; connect,
disconnect, actions and deliveries need the `users` permission and the store permissions of the data the extension
sends out (§25.6), and, for a team member, a full sign-in. `manageable` says whether the caller may manage it: when
`false`, `settings` and `lastError` are `null` and `info` holds only the public addresses.

```ts
const all = await me.extensions.list();                          // name, tagline, description in { tr, en }; manageable; settingsSchema
const hooks = await me.extensions.connect("webhooks", { url: "https://shop.example/hook", events: ["…"] });
hooks.secret;                                                    // pfw_…: returned once, show it with a copy button
await me.extensions.action("webhooks", "test");                  // or "rotate-secret" (the new secret comes back once)
await me.extensions.deliveries("webhooks", { limit: 20 });
await me.extensions.disconnect("webhooks");
```

`settingsSchema` describes the settings form (`text`, `url`, `email`, `select`, `multiselect`, `checkbox`); `info` has
the read-only values of a connected extension (feed address, MCP address, last four of the secret).

### Site assistant

People can connect their own AI assistant to the site over MCP (backend `docs/API.md` §26). The assistant acts as the
site user who approved it, with that user's role, minus users and roles, refunds and paid cancels, store settings,
extensions, exports and deletes.

```ts
const { url, enabled, data } = await me.assistant.connections();   // the site's MCP address; one's own, or all with `users`
await me.assistant.revoke("sac_…");                               // its tokens stop working at once
```

### Store errors

Errors carry a stable `code` and extras (on `error.problem`):

| code | status | extras |
| --- | --- | --- |
| `store_not_set_up` | 409 | — (call `store.setup()`) |
| `store_importing` | 409 | — (an old store is being imported; retry in a few seconds) |
| `store_payments_not_configured` | 409 | — |
| `store_payment_unavailable` | 503 | — |
| `store_payment_key_invalid` | 422 | — |
| `store_payment_in_progress` | 409 | — (the customer is paying; retry later) |
| `store_cart_invalid` | 409 | `errors[]` |
| `store_out_of_stock` | 409 | `product`, `available`, `errors[]` |
| `store_product_unavailable` | 409 | `product`, `errors[]` |
| `store_discount_invalid` | 422 | `reason` |
| `store_min_subtotal` | 409 | `minSubtotalMinor` |
| `store_shipping_unavailable` | 409 | — |
| `store_price_changed` | 409 | `totalMinor` (the server's total) |
| `store_order_state` | 409 | `state` |
| `store_refund_exceeds` | 409 | `refundableMinor` |
| `store_refund_failed` | 422 | `reason` |
| `store_slug_taken` | 409 | `field` |
| `store_code_taken` | 409 | `field` |
| `store_stock_conflict` | 409 | `available` (current stock; `null`: not tracked), `variant` |
| `store_conflict` | 409 | — (changed at the same time; reload and retry) |
| `store_variant_in_use` | 409 | `variant` (its stock is held by an unpaid order) |
| `plan_limit_store_products` | 402 | `limit`, `used`, `upgradeTo` |
| `plan_feature_unavailable` | 402 | `feature` |
| `extension_not_connected` | 409 | — |
| `validation_error` | 400 | `field` (a path such as `variants[2].priceMinor`, `shippingAddress.city`) |

`store_out_of_stock` and `store_product_unavailable` are used when every problem in the cart is of that one kind; a
mixed cart answers `store_cart_invalid`. All three carry `errors` (`StoreLineProblem[]`: `index`, `product`,
`variant`, `code` of `unavailable`, `variant_required`, `out_of_stock` or `quantity_limit`). `store.quote` reports the
same problems without failing, so a cart page can show them before checkout.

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
  otherwise, so on a plan without change hooks keep a number; `0` disables caching). The store's catalogue reads are
  tagged `perafly` and `perafly:store` (`STORE_TAG`). No hook revalidates that tag yet: with `revalidate: false` the
  catalogue stays cached until you call `revalidateTag(STORE_TAG)` yourself.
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
contract is `perafly-backend/docs/API.md` §20 and §23–§26.
