# Content site: a Perafly example

A Next.js site whose content lives in a Perafly project: a home page built from sections, a journal with posts and
authors, and site-wide settings. Editors change that content in three places. All three use the same API and the same
roles:

- **Perafly Studio**, the hosted editor. It has a form for every collection and visual editing: click a text or an
  image on the page and edit it there.
- **`/admin`**, the site's own admin panel: Perafly's `@perafly/admin` package, installed in this site, in English.
  Sign-in, content, files, users and roles.
- **The `perafly` command**, for scripts and coding agents.

The content is a made-up furniture workshop, Harbor & Pine. Replace it with yours.

## Before you start

- Node.js 20.9 or newer.
- The Perafly CLI, 0.11.0 or newer (`npm install -g perafly`), signed in with `perafly login`.
- This folder on its own. It needs nothing else from the repository it came in: copy it out and work there.

## Set it up

```bash
npm install                                       # Next.js, React and the two Perafly packages
perafly projects create --name my-site --link     # an empty project, linked to this folder
perafly data apply content/schema.json            # the four collections, their rules and change hooks
                                                  # (on the free plan add --no-hooks)
npm run seed                                      # the example content (skip it to start empty)
perafly publish                                   # Perafly installs, builds and runs the site
perafly share public                              # a new project is private: this opens it to everyone
perafly studio --preview-path /api/perafly/preview
perafly users invite you@example.com --role admin
```

What each step leaves behind:

1. `npm install` installs the dependencies and creates `package-lock.json`. Keep that file with the site, so the build
   on Perafly installs the same versions. The two Perafly packages are `@perafly/site`, which reads content, signs site
   users in and connects the pages to Studio, and `@perafly/admin`, the panel at `/admin`.
2. `projects create --link` creates the project and writes the link to `.perafly/project.json`. Commit that file;
   `.perafly/state.json` is local and ignored.
3. `data apply` creates `settings`, `home`, `authors` and `posts`. Each one has a change hook, so the project gets a
   hook secret. Apply the schema **before** you publish: a version receives `PERAFLY_WEBHOOK_SECRET` when it is
   published, and the hook is what puts a change on the site at once. Without it pages still refresh, after a minute.

   Change hooks are part of the paid plans. On the free plan the command stops and says so; run
   `perafly data apply content/schema.json --no-hooks` instead. The collections are created without hooks, and pages
   refresh after a minute. After you move to a paid plan, run the command again without `--no-hooks` to add the hooks.
4. `npm run seed` runs `perafly data add` and `perafly data update` for the records in `content/seed.json`. It only
   adds: if the project already has authors or posts it changes nothing.
5. `publish` uploads the source. `perafly.jsonc` says it is a Next.js app, so Perafly builds it. `.env*` files are
   never uploaded; the published site gets its `PERAFLY_*` variables from the project.
6. `share public` opens the site to everyone. A new project is private at first: only your team, people you share
   it with, or someone with the share link or password can open it. Run it when the site is ready for visitors. The
   command asks to confirm (`--yes`); `perafly share` shows who can open the project now.
7. `studio --preview-path` tells the project where this site previews drafts, so Studio's preview opens them here.
8. `users invite` emails a link to `/admin/set-password`, the panel's page for it. The person sets a password there
   and is signed in. (`perafly studio --set-password-path` sends these links to another page.)

Then open `/admin` on the site, or run `perafly studio` for Studio. The same email and password work in both.

## Work on it locally

```bash
cp .env.example .env.local      # then fill it in: `perafly env ls` shows the three values
npm run dev                     # http://localhost:3000, the panel at /admin
perafly studio --local          # visual editing against the site on this computer
```

| Variable | What it is |
| -------- | ---------- |
| `PERAFLY_PROJECT_ID` | The project. Without it the site still builds and says what is missing |
| `PERAFLY_API_URL` | The API's address; `https://api.perafly.com` |
| `PERAFLY_PUBLISHABLE_KEY` | Reads published content. It is not a secret |
| `LIVE_SITE_URL` (optional) | The published site's address. Media picked in Studio or uploaded in the panel is stored as a path on the site (`/_files/…`); with this set, the development server loads those files from the published site |
| `STUDIO_ORIGIN` (optional) | Only for a Studio that does not run on `https://perafly.com` |

The site needs no secret key. Visitors read with the publishable key; the admin panel reads and writes with the
signed-in user's own session.

Two things differ from the published site. The change hook cannot reach your computer, so a change made elsewhere
shows up here after at most a minute (a change made in this site's own `/admin` shows at once). And Studio asks you to
confirm before it shows an address on your computer in its frame.

## Where things are

| Path | What it holds |
| ---- | ------------- |
| `content/schema.json` | The content model. `perafly data apply` makes the project match it |
| `content/seed.json`, `scripts/seed.mjs` | The example content and the script that adds it |
| `lib/content.ts` | The types of the content and every read the public pages make |
| `app/(site)` | The public pages: home, `/blog`, `/blog/[slug]` |
| `components/site` | Sections of the home page, post card, rich text, picture, link, preview bar |
| `app/api/perafly` | Three routes: `revalidate` (change hook), `preview` and `exit-preview` (draft preview) |
| `app/admin` | The admin panel's routes: one-line files that re-export the pages of `@perafly/admin` |
| `site` | What the panel knows about this site, the `@site/*` modules. `site/config.ts` is the one to change |
| `lib/studio.ts`, `next.config.ts` | Which origins may frame the site, and the headers that enforce it; `withPeraflyAdmin` adds the panel's |
| `app/globals.css`, `app/site.css` | The look: shared variables, the public site |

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
Studio build their forms from the schema, so a new field shows up in both without a code change. `site/config.ts`
only arranges the panel's lists and forms by field name (`VIEWS`): when you rename a field, rename it there too. A
field it does not name goes to a card called "Other".

## How a change reaches the site

Pages are static. `lib/content.ts` reads through `serverClient()` from `@perafly/site/next`, which tags every read
with its collection. When a record is published, unpublished or deleted (or saved, in a collection without drafts),
Perafly calls `/api/perafly/revalidate` with a signed request and the pages that read that collection are rebuilt
on the next visit. If the hook does not arrive, the cache expires after 60 seconds. The panel runs inside this site,
so a change made in `/admin` also expires that collection's cache directly.

## Preview and visual editing

Studio opens `/api/perafly/preview?token=…&to=/some/page`. The route checks the token with the API, accepts only a
read-only preview session, turns on Next.js Draft Mode and keeps the token in an `HttpOnly` cookie. From then on the
same reads in `lib/content.ts` return drafts and cache nothing. The pages do not know the difference. The bar at the
top says it is a preview; "Exit preview" ends the session and clears the cookies.

The panel's "Preview draft" uses the same route. `/admin/preview` asks the API for a read-only preview token for the
signed-in user and opens `/api/perafly/preview` with it, at the record's page (`publicPath` in `site/config.ts`).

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

`/admin` is Perafly's admin panel for Next.js sites, the `@perafly/admin` package. Every site that installs it gets
the same panel; the site only tells it a few things about itself. This site installed it the way any site does:

```bash
npm install @perafly/admin @perafly/site
npx @perafly/admin init --no-builder     # route files in app/admin, adapters in site/, "@site/*" in tsconfig.json
npx @perafly/admin doctor                # lists what is missing
```

and wrapped its Next.js config with `withPeraflyAdmin` (`next.config.ts`). The wrapper compiles the package with the
site (it ships as TypeScript source), adds the panel's headers and raises the upload size limit. `--no-builder` leaves
out the package's page editor: this site's home page sections are its own components, not editor blocks.

The panel is for the project's **site users**. They are not Perafly accounts: they exist only in this project, and a
role decides what each of them may do, per collection (read, create, update, delete, publish), for media, and for
managing other users. The built-in `admin` role has everything. Make more with `perafly roles create`, in Studio, or
in the panel's settings.

| Address | What is there |
| ------- | ------------- |
| `/admin/login`, `/admin/forgot-password`, `/admin/set-password` | Sign-in and the two password links. Invitation and reset emails open `/admin/set-password` |
| `/admin` | Home: the next steps for this site, and shortcuts |
| `/admin/content/home/single` | The home page ("Home page" in the sidebar) |
| `/admin/sections/journal` | Posts and authors ("Journal" in the sidebar) |
| `/admin/content/<collection>/<record>` | A record's form: save, publish, unpublish, delete, preview the draft. `new` adds a record |
| `/admin/files` | Images and documents uploaded to the project |
| `/admin/settings` | Site settings, users and roles, and the signed-in user's own account |

Every form is built from the collection's fields, and the panel edits every field type the schema has, including the
home page's `blocks`, lists and nested objects. A field you add to the schema appears without a code change.

### `site/`: what this site tells the panel

The package knows the site only through eight modules in `site/`, imported as `@site/*` (the path is in
`tsconfig.json`). `init` wrote them, and this site changed one, `site/config.ts`:

- `ADMIN`: the name the panel shows, its language (`lang: "en"`; `"tr"` gives a Turkish panel) and the time zone of
  its dates. A logo and a square mark can go here too.
- `BUILDER = false`: no page editor.
- `NAV`: the sidebar. "Home page" opens the `home` record and "Journal" holds posts and authors. Site settings, a
  single collection in no section, are under Settings.
- `VIEWS`: for each collection, the list's columns, the cards of the form, and the words on its button and empty list.
- `publicPath`: the page that shows a record, for "View live" and "Preview draft": `/blog/<slug>` for a post, `/` for
  the home page and the site settings. Authors have no page of their own.
- `PATH_RULES`: the first parts of the addresses the site's code owns, for the page editor.

The other seven serve the page editor and keep the package's starting code. `site/contract.ts` checks at compile time
that all eight fit the package (`npm run typecheck`).

The files in `app/admin` are one line each and belong to the package:

```ts
// app/admin/(panel)/page.tsx
export { default, metadata } from "@perafly/admin/next/panel/home";
```

Do not edit them. After upgrading the package, `npx @perafly/admin routes --prune` adds the routes it gained and
removes the ones it dropped; `npx @perafly/admin doctor` checks the result.

The rules the panel keeps:

- **The session token stays on the server.** Signing in returns a `pfu_…` token, which the panel keeps in an
  `HttpOnly`, `SameSite=Lax` cookie scoped to `/admin`. No script in the browser can read it.
- **No project key in the panel.** Every call carries the signed-in user's session, so the API refuses what the role
  does not grant. The panel's own checks only decide what to show.
- **`/admin` cannot be framed**, sends only the site's origin as the referrer (the set-password address carries a
  one-time token) and is kept out of search engines. `withPeraflyAdmin` sets the headers. A browser applies them to a
  page it loads as a new document, so the public pages link to the panel with a plain `<a>`, not `<Link>`
  (`components/site/SmartLink.tsx`).

One thing to know before you rely on it under load: the panel signs people in from the site's server, so Perafly's
per-address sign-in limit counts all of the panel's visitors as one address. The per-email limit still applies to
each person.

## Changing the look

The variables at the top of `app/globals.css` are the theme: colours, the two type families, margins and spacing.
Change those first. `app/site.css` styles the public pages; its selectors start from the site's own classes, so they
do not reach the admin panel. The panel has a fixed design, the same on every Perafly site. What this site sets for it
is in `site/config.ts`: the name, a logo and a mark, the language.

The two typefaces are set in `app/layout.tsx` with `next/font`. They are downloaded when the site is built and served
from the site itself; visitors' browsers ask no other server for them. `subsets` there is what every page loads ahead
of time: add `latin-ext` if your content is in a language that needs it, such as Turkish or Polish.

The pictures in `public/images` are the example's own drawings. `content/seed.json` refers to them by path.

## Checks

```bash
npm run typecheck
npm run build
npx @perafly/admin doctor     # the panel's routes, adapters, tsconfig path and next.config.ts wrapper
```

All three work without `.env.local`: the unconfigured site builds, its pages say what to set, and so does the panel's
sign-in page. The build downloads the typefaces, so it needs a network connection.
