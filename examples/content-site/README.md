# Content site: a Perafly example

A Next.js site whose content lives in a Perafly project: a home page built from sections, a journal with posts and
authors, and site-wide settings. Editors change that content in three places. All three use the same API and the same
roles:

- **Perafly Studio**, the hosted editor. It has a form for every collection and visual editing: click a text or an
  image on the page and edit it there.
- **`/admin`**, a panel that is part of this site: sign-in, content, users and roles. It is the example of building
  your own admin on Perafly's content API.
- **The `perafly` command**, for scripts and coding agents.

The content is a made-up furniture workshop, Harbor & Pine. Replace it with yours.

## Before you start

- Node.js 20.9 or newer.
- The Perafly CLI, 0.10.0 or newer (`npm install -g perafly`), signed in with `perafly login`.
- This folder on its own. It needs nothing else from the repository it came in: copy it out and work there.

## Set it up

```bash
npm install
perafly projects create --name my-site --link     # an empty project, linked to this folder
perafly data apply content/schema.json            # the four collections, their rules and change hooks
npm run seed                                      # the example content (skip it to start empty)
perafly publish                                   # Perafly installs, builds and runs the site
perafly studio --preview-path /api/perafly/preview --set-password-path /admin/set-password
perafly users invite you@example.com --role admin
```

What each step leaves behind:

1. `projects create --link` creates the project and writes the link to `.perafly/project.json`. Commit that file;
   `.perafly/state.json` is local and ignored.
2. `data apply` creates `settings`, `home`, `authors` and `posts`. Each one has a change hook, so the project gets a
   hook secret. Apply the schema **before** you publish: a version receives `PERAFLY_WEBHOOK_SECRET` when it is
   published, and the hook is what puts a change on the site at once. Without it pages still refresh, after a minute.
3. `npm run seed` runs `perafly data add` and `perafly data update` for the records in `content/seed.json`. It only
   adds: if the project already has authors or posts it changes nothing.
4. `publish` uploads the source. `perafly.jsonc` says it is a Next.js app, so Perafly builds it. `.env*` files are
   never uploaded; the published site gets its `PERAFLY_*` variables from the project.
5. `studio --preview-path` tells the project where this site previews drafts. `--set-password-path` makes invitation
   and reset emails link to this site's own page instead of Studio's.
6. `users invite` emails a link. The person sets a password on `/admin/set-password` and is signed in.

Then open `/admin` on the site, or run `perafly studio` for Studio. The same email and password work in both.

## Work on it locally

```bash
cp .env.example .env.local      # then fill it in: `perafly env ls` shows the three values
npm run dev                     # http://localhost:3000
perafly studio --local          # visual editing against the site on this computer
```

| Variable | What it is |
| -------- | ---------- |
| `PERAFLY_PROJECT_ID` | The project. Without it the site still builds and says what is missing |
| `PERAFLY_API_URL` | The API's address; `https://api.perafly.com` |
| `PERAFLY_PUBLISHABLE_KEY` | Reads published content. It is not a secret |
| `LIVE_SITE_URL` (optional) | The published site's address. Media picked in Studio is stored as a path on the site (`/_files/…`); with this set, the development server loads those files from the published site |
| `STUDIO_ORIGIN` (optional) | Only for a Studio that does not run on `https://perafly.com` |

The site needs no secret key. Visitors read with the publishable key; the admin panel reads and writes with the
signed-in user's own session.

Two things differ from the published site. The change hook cannot reach your computer, so a change made elsewhere
shows up here after at most a minute. And Studio asks you to confirm before it shows an address on your computer in
its frame.

## Where things are

| Path | What it holds |
| ---- | ------------- |
| `content/schema.json` | The content model. `perafly data apply` makes the project match it |
| `content/seed.json`, `scripts/seed.mjs` | The example content and the script that adds it |
| `lib/content.ts` | The types of the content and every read the public pages make |
| `app/(site)` | The public pages: home, `/blog`, `/blog/[slug]` |
| `components/site` | Sections of the home page, post card, rich text, picture, link, preview bar |
| `app/api/perafly` | Three routes: `revalidate` (change hook), `preview` and `exit-preview` (draft preview) |
| `app/admin` | The admin panel's pages and `actions.ts`, its Server Actions |
| `lib/admin` | The panel's logic: session cookie, schema-driven form, grants, error messages |
| `components/admin` | The panel's form parts |
| `lib/studio.ts`, `next.config.ts` | Which origins may frame the site, and the headers that enforce it |
| `app/globals.css`, `app/site.css`, `app/admin/admin.css` | The look: shared variables, the public site, the panel |
| `vendor/perafly-site` | A built copy of `@perafly/site` (see below) |

## The content model

| Collection | Kind | Drafts | What it is |
| ---------- | ---- | ------ | ---------- |
| `settings` | single | no | Site name, tagline, navigation, footer note, social links. A save is live at once |
| `home` | single | yes | Eyebrow, title, lead, hero image, button and `sections` |
| `authors` | list | no | Name, role, photo, bio |
| `posts` | list | yes | Title, slug, excerpt, cover, body (rich text), author, date, tags |

`home.sections` is a `blocks` field with five block types: `feature`, `highlights`, `quote`, `latestPosts` and
`callout`. An editor adds, removes and reorders them; `components/site/Sections.tsx` renders each type.

Every collection is `read: public` and nothing else, so the publishable key reads published content and cannot
write. In a collection with drafts a write goes to the draft and visitors keep seeing the published record until
someone publishes.

To change the model, edit `content/schema.json`, run `perafly data apply content/schema.json --dry-run` to see what
would change, then run it without `--dry-run`. Keep three files in step with it: the types in `lib/content.ts`, the
renderer in `components/site/Sections.tsx` if you touched a block, and `content/seed.json`. The admin panel and
Studio need nothing: they build their forms from the schema.

## How a change reaches the site

Pages are static. `lib/content.ts` reads through `serverClient()` from `@perafly/site/next`, which tags every read
with its collection. When a record is published, unpublished or deleted (or saved, in a collection without drafts),
Perafly calls `/api/perafly/revalidate` with a signed request and the pages that read that collection are rebuilt
on the next visit. If the hook does not arrive, the cache expires after 60 seconds.

## Preview and visual editing

Studio opens `/api/perafly/preview?token=…&to=/some/page`. The route checks the token with the API, accepts only a
read-only preview session, turns on Next.js Draft Mode and keeps the token in an `HttpOnly` cookie. From then on the
same reads in `lib/content.ts` return drafts and cache nothing. The pages do not know the difference. The bar at the
top says it is a preview; "Exit preview" ends the session and clears the cookies.

For visual editing, a page says which field each element shows:

```tsx
const edit = editable("home", SINGLE);
<h1 {...edit("title")}>{home.title}</h1>
```

`edit(...)` adds one inert attribute. `<PeraflyBridge>` in `app/(site)/layout.tsx` wakes up only inside Studio's
frame and only for the origins in `lib/studio.ts`; the same list is the `frame-ancestors` header in
`next.config.ts`. Mark an element when the page shows the field as it is stored. Text that is cut, joined or
reformatted would look wrong while it is being edited.

Rich text arrives as HTML that the API cleaned when it was written. `components/site/RichText.tsx` renders it as it
is; do not run it through another transformation that could put markup back in.

## The admin panel

`/admin` is for the project's **site users**. They are not Perafly accounts: they exist only in this project, and a
role decides what each of them may do, per collection (read, create, update, delete, publish), for media, and for
managing other users. The built-in `admin` role has everything. Make more with `perafly roles create`, in Studio, or
on `/admin/roles`.

| Page | What it does |
| ---- | ------------ |
| `/admin/login`, `/admin/forgot-password`, `/admin/set-password` | Sign-in and the two password links |
| `/admin` | The collections this user may read |
| `/admin/content/<collection>` | Records, with their status in a collection with drafts |
| `/admin/content/<collection>/<record>` | The form: save, publish, unpublish, delete. `new` adds a record |
| `/admin/users`, `/admin/roles` | Invite people, change their role, stop their sign-in; edit what a role grants |
| `/admin/account` | The user's own name and password |

The form is drawn from the collection's fields, so a field you add to the schema appears without a code change. The
panel edits `text`, `richtext`, `number`, `boolean`, `date`, `select`, `relation`, `image` and `link`. It shows
nested fields (`object`, `list`, `blocks`), `json` and `file`, leaves their values untouched, and links to the same
record in Studio for them.

The rules the panel keeps, and that a panel of your own should keep:

- **The session token stays on the server.** Signing in returns a `pfu_…` token; `lib/admin/session.ts` puts it in an
  `HttpOnly`, `SameSite=Lax` cookie scoped to `/admin`. No client component reads it and no page prints it.
- **No project key in the panel.** Every call carries the signed-in user's token, so the API refuses what the role
  does not grant. The checks in the pages only decide what to show. A secret key here would skip the roles.
- **Every page and every action starts with `requireSession()`.** A Server Action is a public endpoint: hiding a
  button protects nothing.
- **`/admin` cannot be framed**, sends no referrer (the set-password address carries a one-time token) and is kept out
  of search engines. `next.config.ts` sets the headers. A browser applies them to a page it loads as a new document,
  so the public pages link to the panel with a plain `<a>`, not `<Link>` (`components/site/SmartLink.tsx`).

One thing to know before you rely on it under load: the panel signs people in from the site's server, so Perafly's
per-address sign-in limit counts all of the panel's visitors as one address. The per-email limit still applies to
each person.

## Changing the look

The variables at the top of `app/globals.css` are the theme: colours, the three type families, margins and spacing.
Change those first. `app/site.css` styles the public pages and `app/admin/admin.css` the panel; each file's selectors
start from its own classes, so neither reaches the other.

The two typefaces are set in `app/layout.tsx` with `next/font`. They are downloaded when the site is built and served
from the site itself; visitors' browsers ask no other server for them. `subsets` there is what every page loads ahead
of time: add `latin-ext` if your content is in a language that needs it, such as Turkish or Polish.

The pictures in `public/images` are the example's own drawings. `content/seed.json` refers to them by path.

## The `@perafly/site` copy in `vendor/`

`@perafly/site` is the package that reads content, signs site users in and connects a page to Studio. It is not on
npm yet, so this example carries a built copy in `vendor/perafly-site`, and `tsconfig.json` points the three import
names (`@perafly/site`, `@perafly/site/next`, `@perafly/site/react`) at it. Do not edit the copy: `SOURCE.json` records
which source it was built from, and a test in the CLI repository fails when the two differ.

Once the package is published, install it, delete `vendor/perafly-site` and remove those three `paths` entries.
Nothing else changes.

## Checks

```bash
npm run typecheck
npm run build
```

Both work without `.env.local`: the unconfigured site builds and its pages say what to set. The build downloads the
two typefaces, so it needs a network connection.
