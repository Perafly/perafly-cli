# Notes for coding agents

This folder is an online shop on Next.js, published with Perafly. The products, prices, stock and orders live in the
project's store. The shop's own words live in the project's collections. `README.md` explains how the pieces fit;
these are the rules to keep while changing it.

## Money and the store

- Money is a whole number of minor units (kuruş, cents) everywhere: in the API, in the cart, in the code. Never
  divide, multiply by a fraction or round a price with floating point. Format with `money()` in `lib/money.ts`
  (`formatMoney`). `decimal()` builds a decimal string from the integer for structured data.
- Prices shown in the cart and at checkout come from `store.quote(...)`, never from the catalogue or from the cart in
  `localStorage`. Checkout sends the last quote's total as `expectedTotalMinor`; keep it, it is what stops a buyer
  paying a price they did not see.
- Every error code checkout can return has a sentence in `lib/i18n.ts` (`errors`) and a case in `lib/errors.ts`. When
  the API gains a code, add both. Do not show the API's raw message to buyers.
- Server reads of the store go through `lib/catalog.ts` (`serverClient()`, tagged `perafly:store`); the browser uses
  the client from `components/store/StoreProvider.tsx`. Do not call the API with `fetch`.
- The browser gets only the publishable key (`pfp_…`). `lib/perafly.ts` passes no other key on, and no file under
  `components/` or anything marked `"use client"` may read `process.env`. Never add the Efespay key, a secret key
  (`pfk_…`) or anything like them to this site: payments are connected with `perafly store payments connect`, on
  Perafly's side.
- The cart line is a product and, for a product with options, a variant (`{ product, variant }`). Keep the cart
  helpers from `@perafly/site` (`createCart`, `useCart`, `variantFor`); do not keep a second cart.
- `/sepet`, `/odeme` and `/siparis` send `noindex`, `frame-ancestors 'none'` and a short referrer
  (`next.config.ts`). The thank-you address carries an order view token: do not log it, link out from that page with
  it, or put it in analytics.

## Content

- The content model is `content/schema.json`. After changing it, apply it (`perafly data apply content/schema.json`,
  with `--no-hooks` on a plan without change hooks) and keep these in step: the shapes in `lib/content.ts`,
  `content/seed.json`, and the field names in `site/config.ts` (`VIEWS`). A field's type cannot change once it is
  applied; add a new field instead.
- The pages collection is `info_pages`, not `pages`: the admin panel keeps `pages` for its page editor.
- Pages read content only through `lib/content.ts`. Rich text arrives as HTML the API has already cleaned; render it
  with `components/site/RichText.tsx`.
- An element that shows a field as it is stored carries `{...edit("field")}`, so Studio can edit it in place.

## Words

- Every word the shop shows is in `lib/i18n.ts`, in Turkish (`tr`) and English (`en`). Add both when you add one;
  `en` is typed from `tr`, so a missing key does not compile. Do not write user-visible text in a component.
- The sample brand and products are made up. Keep it that way: no real brand names or logos.

## The admin panel (`app/admin`, `site/`)

- The route files in `app/admin` are written by `npx @perafly/admin init --no-builder` and belong to the package. Do
  not edit them or add them to this example. After upgrading the package, run `npx @perafly/admin routes --prune`,
  then `npx @perafly/admin doctor`.
- What the panel knows about this site is in `site/` (`@site/*`). Change `site/config.ts` for its name, language,
  sidebar, forms and record pages. When the shop gains an address of its own, add its first part to
  `PATH_RULES.reserved`.
- Keep `BUILDER = false`, and keep `withPeraflyAdmin` around the config in `next.config.ts`.
- The shop's header, footer and cart are in the `app/(site)` route group, so the panel gets only the root layout. Do
  not move shop chrome into `app/layout.tsx`.

## Working here

- `npm run dev`, `npm run typecheck`, `npm run build`, `npx @perafly/admin doctor`. Without `PERAFLY_PROJECT_ID` the
  site builds and shows a setup notice; that state must keep working, because the first publish builds before any
  content exists. A store that is not set up, or is importing, shows a notice too.
- `@perafly/site` and `@perafly/admin` come from npm. Do not copy their code into the site.
- `.env*` files hold local settings and are never committed or published.
- Keep it accessible: every control has a label, focus stays visible (`:focus-visible` in `app/globals.css`), and
  messages that change on their own are announced (`aria-live`, `role="alert"`).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
