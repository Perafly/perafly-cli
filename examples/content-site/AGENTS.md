# Notes for coding agents

This folder is a Next.js site published with Perafly: its content lives in the project's collections, people edit it
in Perafly Studio or in the site's admin panel at `/admin` (the `@perafly/admin` package). `README.md` explains how
the pieces fit; these are the rules to keep while changing it.

## Content

- The content model is `content/schema.json`. After changing it, apply it (`perafly data apply content/schema.json`,
  with `--no-hooks` on a plan without change hooks) and keep these in step: the shapes in `lib/content.ts`, the block
  renderer `components/site/Sections.tsx`, `content/seed.json`, and the field names in `site/config.ts` (`VIEWS`). A
  field's type cannot change once it is applied; add a new field instead.
- Pages read content only through `lib/content.ts` (`serverClient()`): visitors get published content from the cache,
  a draft preview gets drafts, and no page has to know which. Do not call the API with `fetch` from a page.
- Every element that renders a field carries `{...edit("field")}` from `editable(...)`. That is what lets Studio edit
  the page by clicking on it; a field without the marker can only be edited in a form.
- Rich text arrives as HTML the API has already cleaned. Render it as it is (`components/site/RichText.tsx`); do not
  run it through another sanitizer or build HTML from other fields.

## The admin panel (`app/admin`, `site/`)

- `/admin` is the `@perafly/admin` package. Each file in `app/admin` is the one-line re-export that
  `npx @perafly/admin init` wrote; do not edit them or put code there. After upgrading the package, run
  `npx @perafly/admin routes --prune`, then `npx @perafly/admin doctor`.
- What the panel knows about this site is in `site/` (the `@site/*` modules). Change `site/config.ts` for the panel's
  name, language (`ADMIN.lang`), sidebar (`NAV`), lists and forms (`VIEWS`) and record pages (`publicPath`); write its
  labels in the panel's language. `site/contract.ts` checks the modules against the package when the site compiles.
- Keep `BUILDER = false`. This site has no page editor: its sections are components, not editor blocks. Do not add
  the editor's routes (`routes --builder`) unless the site gets blocks first.
- The panel signs people in as site users and calls the API with their session. Never give it, or anything in
  `site/`, a project key.
- Keep `withPeraflyAdmin` around the config in `next.config.ts`: it compiles the package and sets the headers that
  keep `/admin` out of frames and search engines. Public pages link to `/admin` with a plain `<a>`
  (`components/site/SmartLink.tsx`), not `<Link>`.

## Working here

- `npm run dev`, `npm run typecheck`, `npm run build`, `npx @perafly/admin doctor`. Without `PERAFLY_PROJECT_ID` the
  site builds and shows a setup notice; that state must keep working, because the first publish builds before any
  content exists.
- `@perafly/site` and `@perafly/admin` come from npm. Do not copy their code into the site.
- `.env*` files hold local settings and are never committed or published. The site needs no secret key.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
