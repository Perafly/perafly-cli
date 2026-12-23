---
name: perafly
description: Publish websites with Perafly and manage their versions, content, data, files, environment variables and Git builds. Use when the user wants to publish, deploy, preview, promote, roll back or check a site on Perafly (*.perafly.app), model or edit its content (collections, drafts, publishing, Perafly Studio), build or run its shop (products, stock, discounts, orders, extensions), store records or files for it, connect a folder or repository to a Perafly project, or publish from Git or CI.
---

# Perafly

Perafly turns a folder into a live address and keeps every version. Tools come from the Perafly MCP server (local:
`perafly mcp`, hosted: `https://mcp.perafly.com`). The same actions exist in the `perafly` CLI.

## Rules

1. **Read the schema first.** Read a tool's input schema before calling it. Don't guess parameter names.
2. **Verify writes.** After publishing or promoting, read the result back (`getProject`, `getProjectVersion`) and
   report the live URL only when the version is `ready` and `live` is true. A team's new project is private unless the
   team's default access is public, so say whether visitors can open that URL: read `access.mode` on the project (in
   the publish result, `getProject` or `getProjectAccess`). Opening it is the user's step: `perafly share public`.
3. **Approvals.** Publishing over the live version or promoting with an agent sign-in needs a teammate's approval.
   You get `approval_required` with an execution id (`exe_…`) and an `approvalUrl`. Tell the user the URL, then call
   `resume_execution`. If it is still pending, wait and call it again. **Never start a second publish or promote
   instead of the waiting one.**
4. **Previews first.** While iterating, publish with `target: "preview"`: the version URL (`name--vN.perafly.app`)
   shows it without changing the live site. Promote when the user is happy.
5. **Never confirm on the user's behalf.** Don't add `--yes` or `PERAFLY_YES`. Destructive actions (deleting
   projects, keys, billing, members) are not available to agents.
6. **Long work.** If a tool returns an operation (`opr_…`), call `operation_status` with `wait: true`. Report success
   only when its status is `succeeded`.

## Publishing

- MCP: `publish` with `path` (local server: a folder inside the workspace, e.g. `dist`) or inline `files` (hosted).
  Omit `project` to create a new project; pass `name` to choose its address.
- CLI: `perafly publish ./dist --json`. Exit codes: 0 ok, 2 validation or missing confirmation (`approval_required`
  too, with `--no-wait`), 10 auth, 20 not found, 30 conflict, 40 network or rate limit, 50 wait timeout.
- Perafly doesn't build locally: publish the build output (`dist`, `build`, `out`). Secrets (`.env*`, keys),
  `.git` and `node_modules` are never uploaded.

## After publishing

- When a live site misbehaves, read its logs before changing code: MCP `listProjectLogs` (`level: "error"`,
  `stream: "runtime"`) or `perafly logs runtime --level error --json`. Metrics: `getProjectMetrics` or
  `perafly metrics --json` (`runsCode: false` means a static site; `null` means not measured, not zero).

## Data, storage and environment

Team projects (not projects without an account) have a headless data layer, file storage, environment variables and
SFTP accounts.

- **Collections.** `listCollections`, `getCollection`, `createCollection` (`name`, `fields`, `rules`, `hook`),
  `updateCollection` (`fields` is the full list; a field's type can't change). Only indexed fields (at most 5) can be
  filtered or sorted. CLI: `perafly data collections create posts --schema posts.schema.json`, `perafly data
  collections show posts --json`.
- **Records.** `listRecords` (`filter` is an object: `{ "status": "published", "views": { "gte": 100 } }`; operators
  `eq`, `ne`, `gt`, `gte`, `lt`, `lte`, `in`; `sort: "-createdAt"`), `getRecord`, `createRecord` and `updateRecord`
  (the record's fields go in `body`; `null` removes a field), `deleteRecord`. CLI: `perafly data ls posts --filter
  status=published --filter views:gte=100 --json`, `perafly data add posts --file record.json`. Read a record back
  after writing it.
- **Keys.** Connect the front end with the publishable key from `getDataKeys` (`pfp_…`, safe in the browser). A
  collection's `rules` decide what that key may do: you can make `create` public, but making `read`, `update` or
  `delete` public needs a person (`rule_requires_person`). Server code uses the `PERAFLY_SECRET_KEY` environment
  variable; never put it in the browser or in a file you publish.
- **Change hooks.** A collection's `hook` posts to a path on the live site; `listHookDeliveries` shows whether
  deliveries succeed. The site verifies them with `PERAFLY_WEBHOOK_SECRET`. Hooks depend on the plan: the free plan
  has none, and a `hook` is refused there with `plan_feature_unavailable` (402).
- **Storage.** `listStorage`, `getStorageFile`, `moveStorage`, `deleteStorage`. Paths start with `public/` (served at
  `https://<name>.perafly.app/_files/…`, even when the project is private) or `private/`. Upload with the CLI:
  `perafly storage put ./hero.jpg public/images/` or `perafly storage sync ./media public/media` (uploads missing or
  changed files, deletes nothing).
- **Environment variables.** `listEnvVars` (sensitive values never come back). Changes apply from the next version:
  publish again after the user sets one.
- **Only the user can** create or rotate keys, set or remove environment variables, open or revoke SFTP accounts,
  delete collections and export data. Ask them to run `perafly data keys --create-secret`, `perafly env set NAME`
  (the value comes from stdin or a hidden prompt, never an argument), `perafly sftp add <label> --key
  ~/.ssh/id_ed25519.pub` or `perafly data export <collection> --out file.csv`. Never ask for a secret in the chat
  and never pass one as a command argument.

## Content and Studio

A site's editable content lives in the same data layer: collections are the content types. People edit them in
**Perafly Studio** (the hosted editor) or in an admin panel the site ships itself; both use the open API, so anything
Studio does a site can do with `@perafly/site`.

- **Content schema.** Describe the collections in one file and apply it: `perafly data apply content.schema.json`
  (run it with `--dry-run` first). It creates and updates collections and deletes nothing. Change hooks depend on the
  plan (the free plan has none): a `hook` the plan refuses stops it with `plan_feature_unavailable`
  (`details.feature: "changeHooks"`, exit 30). Tell the user, then apply the rest with `--no-hooks`: a new collection
  gets no hook, an existing one keeps its hook, and `hooksSkipped` lists what was left out. Pages then show a change
  when the read cache runs out (60 seconds through `serverClient()`). After an upgrade, run it again without the flag
  to add the hooks. Start the file with
  `"$schema": "https://perafly.com/schemas/content.json"`. `kind: "single"` is a collection with exactly one record,
  addressed as `single` (the home page, site settings). `drafts: true` keeps a draft next to the published record.
  Field types: `text`, `number`, `boolean`, `date`, `select`, `json`, `file`, `relation`, `richtext`, `image`
  (`{ src, alt }`), `link` (`{ href, label }`), `object` (`fields`), `list` (`item`), `blocks` (`blocks`: typed page
  sections; every value carries its block name as `type`).
- **Drafts and publishing.** In a collection with drafts, `createRecord` and `updateRecord` write the draft
  (`publish: true` publishes in the same call) and `listRecords` and `getRecord` return what is published unless
  `draft: true`. `publishRecord`, `unpublishRecord`; `listRecordRevisions`, `getRecordRevision`,
  `restoreRecordRevision` (copies a revision into the draft; it doesn't publish). `_status` is `draft`, `published` or
  `changed` (published, with unpublished changes). CLI: `perafly data publish posts rec_…`, `perafly data ls posts
  --draft --json`, `perafly data revisions ls posts rec_…`. Report content as live only after you published it.
- **In the site's code** use `@perafly/site`: `serverClient()` from `@perafly/site/next` reads published content
  (and drafts while previewing), `editable(collection, record)` marks elements for visual editing, `<PeraflyBridge />`
  goes in the layout, `revalidateHandler()` is the collection's change hook and `previewHandler()` the draft preview
  route. Then point Studio at the preview route once: `updateContentSettings` with `previewPath:
  "/api/perafly/preview"` (CLI: `perafly studio --preview-path /api/perafly/preview`).
- **Studio.** `getContentSettings` returns `studioUrl`: give that address to the user. `perafly studio --local` opens
  visual editing against the site running on `http://localhost:3000`.
- **Site users and roles** are the people who edit content. They are not Perafly accounts and only reach this
  project's content, as far as their role allows. You can read them (`listSiteUsers`, `getSiteUser`,
  `listSiteRoles`). **Only the user can** invite, change or remove site users, create or change roles and send
  password links: `perafly users invite <email> --role editor`, `perafly roles create writer --content '*=read'
  --content posts=read,create,update --media write`. Never ask for a set-password link or a password in the chat.

## Start from a template

- `perafly templates` lists the site templates; `perafly init --template shop` (or `content`) copies one into the
  folder (`--cwd <dir>` for another one), writes `perafly.jsonc` and prints the next steps (`--json`:
  `{ data: { template, files, next: [{ command, description }] } }`). Run those steps in order: `npm install`, link a
  project, `perafly data apply content/schema.json`, `npm run seed`, and for the shop `perafly store setup`,
  `perafly store settings --data content/store-settings.json`, `perafly store products import content/products.csv`
  (first with `--dry-run`), then `npx @perafly/admin init --no-builder` and publish. On a plan without change hooks
  add `--no-hooks` to `data apply`.
- A team's new project is private unless the team's default access is public: visitors can't open the published site
  until it is opened. The steps after publishing are the user's: `perafly share public` (it asks to confirm), and for
  the shop `perafly store payments connect`, then `perafly users invite <email> --role admin` for the first person in
  `/admin`. The content template's `perafly studio --preview-path /api/perafly/preview` step is yours to run. Agents
  can't change access (`setProjectAccess` is not a tool and an agent key can't call it); read it with
  `getProjectAccess` or `perafly share`, or `data.project.access.mode` in `perafly publish --json`.
- The templates ship inside the CLI (the npm package and the single-file binary): nothing is downloaded or run. If
  files of the template already exist you get `template_files_exist` and nothing is written. Use an empty folder; pass
  `--force` only when the user agreed to overwrite their files.
- The copy has a `.env.example` with variable names only (`PERAFLY_PROJECT_ID=`, `PERAFLY_API_URL=`,
  `PERAFLY_PUBLISHABLE_KEY=`, optional ones commented). For local development the user runs `cp .env.example
  .env.local` and fills it in (`perafly env ls` shows the values). Never write keys into `.env.example`.

## Commerce

A team project can sell: products, stock, categories, discounts, customers and orders are store resources under
`/v1/projects/{project}/store/…` (not data collections). Payments go to the site owner's own Efespay account.

- **Money is an integer in minor units** (kuruş, cents): `priceMinor: 24900` is 249.00. Never send decimals and never
  compute money with floating point. Tax rates are basis points (`2000` = 20%); prices include tax by default.
- **Set up.** `setupStore` (safe to repeat; it creates the settings, a `store-manager` site role and the project's
  publishable data key the storefront reads with; `created` and `existing` list `settings`, `role:store-manager` and
  `key:publishable`; `perafly data keys` shows the key, which is not a secret), then
  `getStoreSummary` for what is left (`checklist`: product, payments, shipping, policies). Settings: `getStoreSettings`,
  `updateStoreSettings` (each group sent replaces that group: `shippingOptions`, `pickup`, `tax`, `checkout`, `cart`,
  `lowStock`, `paths` …). Set `paths.product` (e.g. `/urun/{slug}`) so products know their address. CLI: `perafly store
  setup`, `perafly store summary`, `perafly store settings --data settings.json`.
- **Products.** `createStoreProduct`: a simple product takes `name`, `priceMinor`, `stock`, `sku` at the top level; a
  product with options sends `optionNames` (at most 3) and `variants` (1–100, each with `options`, `priceMinor`,
  `stock`). `updateStoreProduct` changes only what is sent and **never writes stock**: use `adjustStoreStock`
  (`{ variant?, delta }` or `{ variant?, set, expected? }`; `set: null` stops tracking). Categories:
  `createStoreCategory` (three levels at most), then `categoryIds` on the product. Many products: `importStoreProducts`
  with CSV (at most 1.5 MB and 2,000 rows; `dryRun: true` first; export the format with `exportStoreProducts`, which
  also filters by `onSale` and `featured`). An import answers `errors[]` per row: in a real run the other rows are
  written. The CLI then still prints the result but exits 2 with `import_rows_invalid`, with `--dry-run` too, so
  `perafly store products import products.csv --dry-run && perafly store products import products.csv` only writes a
  clean file. One change to up to 100 products: `bulkStoreProducts` (`action`: `delete`, `set_visibility`,
  `set_featured`, `add_tags`, `remove_tags`, `add_categories`, `remove_categories`; `ids`; and `visibility`,
  `featured`, `tags` or `categoryIds`); each product reports its own `ok` and `code`. Ask the user before a bulk
  delete. `visibility` is `public`, `hidden` or `scheduled` (with `publishAt`). Read the product back after writing
  it. CLI: `perafly store products create --name Mug --price 24900 --stock 10`, `perafly store products stock prd_…
  --delta 5`, `perafly store products import products.csv --dry-run`, `perafly store products bulk set-visibility
  prd_… prd_… --visibility hidden`, `perafly store products bulk delete prd_… --yes`.
- **Discounts.** `createStoreDiscount` with `kind` (`percent` 1–100, `amount` in minor units, `free_shipping`),
  `code` or `automatic: true`, optional `scope`, `minSubtotalMinor`, `usageLimit`, `startsAt`/`endsAt`. One discount
  applies per order: the one that saves most.
- **Orders.** `listStoreOrders` lists paid orders; unpaid ones are `view: "pending"`, abandoned ones `view:
  "abandoned"`. `getStoreOrderDetails` has lines, fulfilments, refunds and the timeline (`events[].type`: `created`,
  `paid`, `payment_failed`, `oversold`, `fulfilled`, `note`, `refund_requested`, `refunded`, `refund_failed`,
  `cancelled`, `expired`). Line ids are local to the order: `l1`, `l2`, … `fulfillStoreOrder` ships everything left,
  or `lines: [{ line: "l1", quantity }]`; `addStoreOrderNote` is internal;
  `cancelStoreOrder` cancels an unpaid order (stock comes back). Lists use `limit` + `offset` and return `{ data,
  total, limit, offset }`. CLI: `perafly store orders ls --view unfulfilled --json`, `perafly store orders fulfill
  ord_… --line l1=1 --carrier "Express Cargo" --tracking-number 123`.
- **In the site's code** use `@perafly/site` with the site's own keys: `client.store.storefront()`,
  `client.store.products.list()` / `.get(slugOrId)`, `client.store.categories()`, `client.store.quote({ lines,
  discountCode, country })` (prices a cart; nothing is reserved), `client.store.checkout(input)` (returns
  `paymentUrl`; send the customer there) and, on the thank-you page, `orderFromReturnUrl(url)` then
  `client.store.order(id, token)`. The cart: `createCart()` (lines `{ product, variant?, quantity }`). Catalogue
  reads are cached for 60 seconds through `serverClient()`; quote and checkout always read live data. Show
  `store_cart_invalid` line problems (`errors[]`) next to the lines; on `store_price_changed` show the new total and
  ask again. A signed-in site user's session (`pfu_`) is accepted on the storefront calls too and sees only what every
  visitor sees.
- **Extensions.** `listExtensions`, `getExtension`, `listExtensionDeliveries` (change hooks, product feed, order
  report, site assistant). Read them to tell the user what is connected and what failed. `hasSecret` says connecting
  returns a signing secret once; `hasDeliveries` says it sends events, which `listExtensionDeliveries` pages with
  `limit` and `offset` (`{ data, total, limit, offset }`, kept for 30 days). An unknown extension or action answers 404
  `not_found`; an action on an extension that is not connected answers 409 `extension_not_connected`. `manageable:
  false` means this sign-in can only read it (settings and errors are hidden; managing it is the user's job). CLI: `perafly
  extensions deliveries webhooks --limit 20 --offset 20 --json`.
- **Only the user can** connect or disconnect payments (`perafly store payments connect` with their own team sign-in;
  the key comes from stdin or a hidden prompt, never from arguments),
  refund an order or cancel a paid one (`perafly store orders refund ord_… --yes`, `perafly store orders cancel ord_…
  --yes`; agent keys get 403 and the refund stays pending until Efespay confirms it), export orders (they carry
  customer details: `perafly store orders export --out orders.csv`), and connect, disconnect or run an extension
  (`perafly extensions connect webhooks --set url=https://…`; its signing secret is shown to them once). Never ask for
  a payment key or a signing secret in the chat.

### Recipe: build a shop site

1. `perafly init --template shop --cwd my-shop` (add `--create` to create and link the project), then `npm install`
   and the data steps it prints (`perafly data apply content/schema.json`, with `--no-hooks` on a plan without change
   hooks; `npm run seed`).
2. `perafly store setup`: settings, the `store-manager` role and the publishable key. Then `perafly store settings
   --data content/store-settings.json`.
3. Products: `perafly store products import content/products.csv --dry-run`, then without `--dry-run` (exit 2 means
   rows to fix), or `perafly store products create …`, or the site's `/admin` after `npx @perafly/admin init
   --no-builder`.
4. `perafly publish`, then `perafly store summary` for what is still to do.
5. The user opens the shop and connects payments themselves: `perafly share public` (a private shop can't be opened
   by buyers, and the page they return to after paying is on the same site), `printf %s "$EFESPAY_KEY" | perafly
   store payments connect`, then `perafly users invite <email> --role admin` for the first person in `/admin`.

### Recipe: connect your own assistant to the site

1. The user connects the assistant extension: `perafly extensions connect assistant` (a person's job). The site's MCP
   address is in its `info.mcpUrl` (`perafly extensions get assistant`); in production
   `https://mcp.perafly.com/sites/<project>` (locally `<api>/mcp/sites/<project>`). Always use `info.mcpUrl`.
2. They paste that address into their assistant's connector settings and sign in with a site account (not a Perafly
   account). The assistant works with that person's site role; refunds, users and settings stay closed to it.
3. Connections are listed and cut in the site's `/admin` (or `perafly api GET
   /v1/projects/<project>/assistant/connections`).

## Git and CI

Team projects build from Git: a push to the production branch publishes to live, other branches become branch
previews at `https://<name>--br-<branch>.perafly.app`.

- **Read.** `getProjectGit` (GitHub repository or `null`, production branch, automatic deploys, `push.url`),
  `listGitBuilds` (`status`: `queued`, `running`, `succeeded`, `failed`, `superseded`, `awaiting_approval`,
  `canceled`; each build has `commit`, `version` and `branchUrl`), `listProjectBranches` (branch preview addresses and
  the version each serves). CLI: `perafly git --json`, `perafly git builds --json`, `perafly branches --json`. When a
  build fails, read its version's build log (`getBuildLog`) before changing code.
- **Direct push** (no GitHub): the user runs `perafly git remote` once in the repository, then `git push perafly
  HEAD:main`. The key is never put in the remote URL or Git's config; don't add it there.
- **CI.** `npx perafly publish ./dist` with the `PERAFLY_TOKEN` secret detects the branch and commit in GitHub Actions,
  GitLab CI, Bitbucket and CircleCI (or pass `--branch` and `--commit`). Without `--target`, the project's branch rule
  decides live or preview.
- **Write back to GitHub.** When it is on (`getProjectGit` → `sync.enabled`), every ready version that did not come
  from Git is committed to the connected repository: live → production branch, other versions → `sync.previewBranch`
  (if `sync.previews`), promote/rollback → a `Make vN live` commit. Publishing never waits for it. Read the result in
  the version's `sync` (`status`: `queued`, `running`, `succeeded`, `skipped`, `failed`; `commit.url`) or in
  `sync.last`. When `diverged` is set the commit went to a `perafly/vN` side branch (someone pushed, the branch is
  protected, or it holds source): tell the user and give them `compareUrl`; merging is theirs. `sync.available: false`
  means the user must approve the Perafly GitHub App's updated permissions on GitHub. CLI: `perafly git --json`,
  `perafly versions get vN --json`.
- **Only the user can** connect or disconnect a GitHub repository, create one (`perafly git create`, `perafly projects
  create --github`), change the production branch, automatic deploys or writing to GitHub (`perafly git set …`,
  `--sync on|off`), write the live version now (`perafly git sync`), `perafly git disconnect`, and approve a pull
  request build from a fork (`perafly git approve gbd_…`): a fork's code runs with the project's environment
  variables, so the user reads the pull request first. Never approve on their behalf.

## Without an account

Publishing without a sign-in creates a project that stays live for 24 hours after each publish. Its key is stored in
`.perafly/state.json` (never commit it). Tell the user they can keep it with `perafly projects claim`.

## Errors

Errors carry a stable `code` (RFC 9457). Common ones: `path_blocked` (a file isn't allowed), `noop_publish` / `noop`
(nothing changed), `approval_required`, `approval_declined`, `version_not_ready`, `rate_limited` (wait for
`Retry-After`). Data and storage: `field_not_indexed` (mark the field `indexed` to filter or sort by it),
`rule_requires_person`, `record_too_large` (64 KB), `storage_path_invalid` (paths start with `public/` or
`private/`), `storage_exists` (pass `overwrite`). Content: `drafts_disabled` (the collection has no drafts: writes are live at
once), `collection_is_single` (address the record as `single`), `collection_kind_change` and `field_type_change` (a
collection's kind and a field's type can't change; add a new field or collection instead), `relation_not_found` (the
linked record doesn't exist), `drafts_pending` (publish or delete the drafts before turning drafts off),
`grant_exceeds_own` and `cannot_change_self` (site users and roles). `plan_limit_*` and `plan_feature_unavailable`
(HTTP 402, CLI exit 30) mean the plan doesn't allow it: tell the user; don't work around it. The one exception is
`perafly data apply` refused for `details.feature: "changeHooks"`: after telling the user, run its `recovery`
(the same command with `--no-hooks`), which applies the rest of the file. Git: `git_build_not_awaiting` (the build is
not waiting for approval), `git_repository_not_found` (the repository isn't in the team's GitHub installations),
`github_not_configured` (GitHub isn't available; direct push still works). Store: `store_not_set_up` (call
`setupStore`), `store_importing` (an old store is being imported; retry in a few seconds),
`store_payments_not_configured` (the user connects payments), `store_payment_in_progress` (a customer is paying right
now; nothing changed, retry shortly), `store_payment_unavailable` (Efespay could not be reached; nothing
changed, retry), `store_stock_conflict` (stock changed; `available` is the
current value), `store_conflict` (edited at the same time; read again and retry), `store_slug_taken` and
`store_code_taken` (`field`), `store_variant_in_use`, `store_order_state` (`state`), `store_refund_exceeds`
(`refundableMinor`), `plan_limit_store_products` (the plan's product limit) and `extension_not_connected` (connect it
first). The CLI's `import_rows_invalid` (exit 2) means the import found row errors: fix the rows in `errors[]`.
