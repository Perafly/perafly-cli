# Shop site: a Perafly example

A ready-made online shop on Next.js, running on a Perafly project's store:

- a home page with featured products and categories,
- the catalogue with search, category filter, sort and pages,
- product pages with variants, stock and a gallery,
- the cart, with live prices, a discount code and shipping by country,
- checkout, which hands the buyer to the payment page,
- the thank-you page, which follows the order until it is paid,
- about, contact and policy pages.

The products, prices, stock and orders live in the store, managed with `perafly store …` and the admin panel. The
site's own words (settings, home page, pages) live in the project's collections. People edit them in the site's admin
panel at `/admin` (the `@perafly/admin` package) or in Perafly Studio.

The shop is a made-up homeware workshop, Nilva. The shop's own words are in Turkish, and English is one setting away
(`SITE_LOCALE=en`). The policy texts in `content/seed.json` are samples, not legal advice: replace them with your own
before you take real orders.

## Before you start

- Node.js 20.9 or newer.
- The Perafly CLI, 0.11.0 or newer (`npm install -g perafly`), signed in with `perafly login`.
- An Efespay account for payments, and its secret key. You need it only for the payment step: everything else works
  without it, and checkout says payments are not set up yet.
- This folder on its own. It needs nothing else from the repository it came in: copy it out and work there.

## Set it up

```bash
npm install                                             # Next.js, React and the two Perafly packages
perafly projects create --name my-shop --link           # an empty project, linked to this folder
                                                        # (or: perafly init --create)
perafly data apply content/schema.json                  # settings, home and info_pages, with their change hooks
                                                        # (on the free plan add --no-hooks)
npm run seed                                            # the sample settings, home page and pages
perafly store setup                                     # turns the store on, with default settings
perafly store settings --data content/store-settings.json
perafly store products import content/products.csv --dry-run
perafly store products import content/products.csv      # the 12 sample products and their categories
npx @perafly/admin init --no-builder                    # the admin panel's route files in app/admin
perafly publish                                         # Perafly installs, builds and runs the site
perafly share public                                    # a new project is private: this opens it to everyone
printf %s "$EFESPAY_KEY" | perafly store payments connect
perafly users invite you@example.com --role admin
```

What each step leaves behind:

1. `npm install` installs the dependencies and creates `package-lock.json`. Keep that file with the site, so the build
   on Perafly installs the same versions.
2. `projects create --link` creates the project and writes the link to `.perafly/project.json`. Commit that file;
   `.perafly/state.json` is local and ignored.
3. `data apply` creates three collections: `settings` (the shop's name, menu, contact details), `home` (the home page)
   and `info_pages` (about, contact, the policies). Each one has a change hook, so the project gets a hook secret.
   Apply the schema **before** you publish: a version gets `PERAFLY_WEBHOOK_SECRET` when it is published.

   Change hooks are part of the paid plans. On the free plan the command stops and says so; run
   `perafly data apply content/schema.json --no-hooks` instead. The collections are created without hooks and the
   shop works the same, except that a change to the site's own content shows within a minute (the cache time)
   instead of at once. After you move to a paid plan, run the command again without `--no-hooks` to add the hooks.
4. `npm run seed` adds the records in `content/seed.json`. It only adds: if `info_pages` already has records it
   changes nothing.
5. `store setup` turns the store on. You can run it again safely.
6. `store settings --data` sends `content/store-settings.json`. It sets:
   - lira (`TRY`) prices with tax included at 20%;
   - two shipping options for Turkey, standard (free above 1.500 ₺) and next-day;
   - pickup from the workshop;
   - the three policy pages that checkout links to, and a gift-note field;
   - the newsletter box;
   - a small panel after "Add to cart", and stock held for 30 minutes at checkout;
   - the low-stock threshold (3);
   - the addresses of the product and category pages, and the pages buyers return to after paying (`/siparis`) or
     cancelling (`/sepet`).

   Each group you send replaces that group. Change the file and run it again.
7. `store products import` reads `content/products.csv`, one row per variant. Run it with `--dry-run` first to see
   what it would do. The import creates the categories named in the file (Mutfak, Tekstil, Dekorasyon, Atölye) when
   the store does not have them yet. To choose their addresses yourself, create them first, for example
   `perafly store categories create --name Mutfak --slug mutfak`. Running the import again updates products with the
   same `slug` and never changes their stock.
8. `npx @perafly/admin init --no-builder` checks the panel's route files in `app/admin` and writes any that are
   missing. The template comes with them; they belong to the package, so do not edit them. `site/`, `tsconfig.json`
   and `next.config.ts` are already set up, and `init` leaves files that exist alone. `npx @perafly/admin doctor`
   says if anything is missing.
9. `publish` uploads the source and Perafly builds it. `.env*` files are never uploaded; the published site gets its
   `PERAFLY_*` variables from the project.
10. `share public` opens the site to everyone. A new project is private at first: only your team, people you share
    it with, or someone with the share link or password can open it. That goes for the page buyers return to after
    paying too, so open the shop before you take orders. The command asks to confirm (`--yes`); `perafly share`
    shows who can open the project now.
11. `store payments connect` reads the Efespay secret key from standard input (never from an argument). Perafly tries
    the key, sets up its webhook and the site's return addresses at Efespay, and keeps the key encrypted. The key
    never reaches this site.
12. `users invite` emails a link to `/admin/set-password`. The person sets a password there and is signed in.

Then open the shop, add a product to the cart and go through checkout. `perafly store summary` shows the new order.

## Work on it locally

```bash
cp .env.example .env.local      # then fill it in: `perafly env ls` shows the values
npm run dev                     # http://localhost:3000, the panel at /admin
```

| Variable | What it is |
| -------- | ---------- |
| `PERAFLY_PROJECT_ID` | The project. Without it the site still builds and says what to set |
| `PERAFLY_API_URL` | The API's address; `https://api.perafly.com` |
| `PERAFLY_PUBLISHABLE_KEY` | `pfp_…`. Reads the catalogue and places orders from the browser. It is not a secret |
| `SITE_LOCALE` (optional) | `tr` (default) or `en`: the language of the shop's own words. Product names come from the store |
| `SITE_URL` (optional) | The shop's public address, for absolute addresses in `/sitemap.xml` |
| `LIVE_SITE_URL` (optional) | The published site's address. Images uploaded in the panel are stored as a path on the site (`/_files/…`); with this set, the development server loads them from the published site |
| `STUDIO_ORIGIN` (optional) | Only for a Studio that does not run on `https://perafly.com` |

The site needs no secret key. The server reads with `serverClient()`. It uses a secret key if the environment
happens to have one, and otherwise the publishable key. The browser gets only the publishable key:
`lib/perafly.ts` passes it on only when it starts with `pfp_`, so even a misconfigured secret key never reaches a page.

## Where things are

| Path | What it holds |
| ---- | ------------- |
| `app/(site)` | The shop: `/`, `/urunler`, `/kategori/[slug]`, `/urun/[slug]`, `/sepet`, `/odeme`, `/siparis` and `/[slug]` for the pages |
| `components/store` | What runs in the browser: the cart and the store client (`StoreProvider`), product buying, the cart page, checkout, the thank-you page |
| `components/site` | What renders on the server: product card and grid, catalogue controls, picture, rich text, notices |
| `lib/catalog.ts` | Every store read the server makes: storefront, products, categories, related products |
| `lib/content.ts` | The site's own content: settings, home page, pages |
| `lib/i18n.ts` | Every word the shop shows, in Turkish and English, including a sentence for each checkout error |
| `lib/errors.ts` | Turns a checkout error into what the buyer reads and what to do next |
| `lib/money.ts`, `lib/countries.ts`, `lib/paths.ts` | Money formatting (whole minor units), country names, the shop's addresses |
| `content/schema.json`, `content/seed.json`, `scripts/seed.mjs` | The content model, the sample content and the script that adds it |
| `content/products.csv`, `content/store-settings.json` | The sample products and the store settings |
| `app/api/perafly` | `revalidate` (change hook), `preview` and `exit-preview` (draft preview) |
| `site` | What the admin panel knows about this site (`@site/*`). `site/config.ts` is the one to change |
| `app/globals.css`, `app/shop.css` | The look: theme variables, then the shop's pages |
| `public/images` | The sample drawings: hero, banner and one or more per product |

## How the shop works

### Reading the catalogue

Server components read the store through `lib/catalog.ts`. It calls `serverClient()` from `@perafly/site/next`:

- `store.storefront()` gives the settings a page needs: currency, tax, shipping countries, checkout fields and whether
  payments are ready.
- `store.products.list(...)` is the catalogue. The query comes from the address: `?q=`, `?sort=` and `?page=`.
- `store.products.get(slug)` gives one product. An old address with a product id redirects to its slug.
- `store.categories()` gives the categories.

These reads are tagged `perafly:store` and cached for at most 60 seconds. The store has no change hook yet, so a new
price or stock shows on the next read after that minute. The cart and checkout always ask the API directly, so a
buyer never pays a stale price.

Until the store is set up, the shop says so instead of failing. While an import runs, it says the same. Without
`PERAFLY_PROJECT_ID` every page shows how to connect the project.

### The cart

The cart lives in the browser (`localStorage`, `perafly:cart:v2`), through `createCart` and `useCart` from
`@perafly/site`. A line is a product and, for a product with options, a variant, with a quantity. Prices are never
stored in the cart. The cart page asks `store.quote(...)` on every change, 300 ms after the last one. The answer gives:

- each line's price,
- a problem per line when there is one: sold out, fewer left, no longer sold, or over the limit per order. The page
  offers the fix ("set to 2");
- the discount, shipping per option for the chosen country, tax, and the total.

The discount code, country and shipping choice stay for the visit (`sessionStorage`).

### Checkout

`/odeme` asks for:

- contact details;
- delivery, to an address or pickup;
- a billing address, when it is not the delivery address;
- the extra fields and newsletter box from the store settings;
- acceptance of the policies the settings link to.

It sends `store.checkout(...)` with the quote's total as `expectedTotalMinor`. If the price changed in the meantime,
the API refuses, the page shows the new total and asks again. When it succeeds the browser goes to `paymentUrl`. Every
error the API can return has its own sentence in `lib/i18n.ts` (`errors`); the form moves focus to the message or to
the field it is about.

### After paying

Efespay sends the buyer back to `/siparis`. `orderFromReturnUrl` reads the order id and its view token from the
address, and `store.order(...)` shows the order. While the payment is still being confirmed the page asks again every
few seconds. When the order is paid the cart is emptied, once per order. Opening the same link later does not empty
a new cart.

`/sepet`, `/odeme` and `/siparis` are kept out of search engines and out of frames, and send only the site's origin as
the referrer (the thank-you address carries the order's view token). `next.config.ts` sets the headers.

### Money

Every amount is a whole number of minor units (kuruş, cents) and stays one. `lib/money.ts` formats it with
`formatMoney`. The decimal in the product page's structured data is built from the integer, never by dividing.

## The content model

| Collection | Kind | Drafts | What it is |
| ---------- | ---- | ------ | ---------- |
| `settings` | single | no | Shop name, tagline, announcement bar, menu, contact details, social links, footer |
| `home` | single | yes | The hero, the promises row, the featured products and categories headings, a banner |
| `info_pages` | list | yes | About, contact and the policies: title, slug, summary, body, kind (`Sayfa` or `Politika`), order, contact card |

The pages collection is called `info_pages` because the admin panel keeps the name `pages` for its page editor.

The footer lists pages of kind `Sayfa` under help and those of kind `Politika` under policies. Checkout links to the
policy paths in the store settings (`checkout.policies`), so keep those in step with the pages' slugs.

To change the model, edit `content/schema.json` and run `perafly data apply content/schema.json --dry-run`, then
without `--dry-run`. Keep the types in `lib/content.ts`, `content/seed.json` and the field names in `site/config.ts`
(`VIEWS`) in step with it.

## The admin panel

`/admin` is Perafly's admin panel, the `@perafly/admin` package: the site's own content, files, users and roles,
and the store: products and variants, stock, categories, orders, customers, discounts, the store settings and
extensions (`node_modules/@perafly/admin/docs/store.md`). The `perafly store …` commands do the same work from a
terminal. This site tells the panel a few things about itself in `site/config.ts`:

- `ADMIN`: the name (Nilva), the panel's language (`lang: "tr"`) and time zone.
- `BUILDER = false`: no page editor. This site's pages are components, not editor blocks.
- `NAV`: "Ana sayfa" opens the home page record; "Sayfalar" holds the pages.
- `VIEWS`: the forms and lists, with Turkish labels.
- `publicPath`: the page that shows a record, for "View live" and "Preview draft".
- `PATH_RULES.reserved`: the addresses the shop's code owns (`urunler`, `urun`, `kategori`, `sepet`, `odeme`,
  `siparis`…), so a page cannot take one of them.

The other modules in `site/` keep the package's starting code. `site/contract.ts` checks all of them against the
package when the site compiles. The route files in `app/admin` are written by `npx @perafly/admin init --no-builder`.
Do not edit them; after upgrading the package run `npx @perafly/admin routes --prune`.

The admin panel is the only part of the site that `app/(site)/layout.tsx` does not wrap: the shop's header, footer
and cart sit in the `(site)` route group, so `/admin` gets only the root layout.

## Changing the look

The variables at the top of `app/globals.css` are the theme: colours, the two typefaces, margins, spacing and corner
radius. Change those first. `app/shop.css` styles the shop's pages from mobile up; its selectors start from the
shop's own classes, so they do not reach the admin panel.

The typefaces (Instrument Sans and Instrument Serif) are set in `app/layout.tsx` with `next/font`, with `latin-ext` for
Turkish letters. They are downloaded when the site is built and served from the site itself.

The pictures in `public/images` are the example's own drawings. The CSV and `content/seed.json` refer to them by path.
Replace them with photos of your products: upload them in the panel, or put them in `public/` and change the paths.

## Checks

```bash
npm run typecheck
npm run build
npx @perafly/admin doctor
```

All three work without `.env.local`: the unconfigured site builds and says what to set. The build downloads the
typefaces, so it needs a network connection.
