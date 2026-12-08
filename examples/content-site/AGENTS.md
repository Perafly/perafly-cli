# Notes for coding agents

This folder is a Next.js site published with Perafly: its content lives in the project's collections, people edit it
in Perafly Studio or in the site's own panel at `/admin`. `README.md` explains how the pieces fit; these are the rules
to keep while changing it.

## Content

- The content model is `content/schema.json`. After changing it, apply it (`perafly data apply content/schema.json`)
  and keep three places in step: the shapes in `lib/content.ts`, the block renderer `components/site/Sections.tsx`,
  and `content/seed.json`. A field's type cannot change once it is applied; add a new field instead.
- Pages read content only through `lib/content.ts` (`serverClient()`): visitors get published content from the cache,
  a draft preview gets drafts, and no page has to know which. Do not call the API with `fetch` from a page.
- Every element that renders a field carries `{...edit("field")}` from `editable(...)`. That is what lets Studio edit
  the page by clicking on it; a field without the marker can only be edited in a form.
- Rich text arrives as HTML the API has already cleaned. Render it as it is (`components/site/RichText.tsx`); do not
  run it through another sanitizer or build HTML from other fields.

## The admin panel (`app/admin`, `lib/admin`, `components/admin`)

- The session token stays on the server, in the `HttpOnly` cookie that `lib/admin/session.ts` sets. Never pass it to
  a client component, put it in an address, or log it.
- The panel never uses the project's keys. Every call goes out as the signed-in user (`requireSession()`), so the API
  refuses what the role does not grant. `can(...)` and `covers(...)` only decide what to show.
- Each page and each Server Action starts with `requireSession()`. A new action that skips it is a hole.
- A form has one action; its buttons say what to do with `name="intent"`. The first submit button in the DOM is the
  one the Enter key presses, so keep the harmless one first ("Save draft", not "Publish" or "Delete").
- Selects in these forms are uncontrolled with a `key` (React resets a form after its action); keep `key` before any
  `{...spread}`.

## Working here

- `npm run dev`, `npm run typecheck`, `npm run build`. Without `PERAFLY_PROJECT_ID` the site builds and shows a setup
  notice; that state must keep working, because the first publish builds before any content exists.
- `vendor/perafly-site/` is a built copy of `@perafly/site`. Do not edit it.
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
