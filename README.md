# IADT Computing: Taster Session

A workshop site for building a meme creation app in the p5.js editor with HTML and a little JavaScript. The home page introduces the session; the guide walks through guided steps with a step sidebar and links to the finished example.

The finished Memeo example lives in [`public/example/`](public/example/) as plain HTML, CSS, and JavaScript so students can view the source.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Edit guide content

Use the local editor at [http://localhost:3000/edit](http://localhost:3000/edit) while `npm run dev` is running.

- Not linked from the public site nav. Open the URL directly.
- Omitted from production builds via `pageExtensions` (`*.dev.ts` / `*.dev.tsx` only in development), so `/edit` does not exist on Vercel.
- Saves write JSON under [`content/helpers-steps.json`](content/helpers-steps.json) and [`content/dom-steps.json`](content/dom-steps.json).
- Screenshots live under [`assets/guide-screenshots/{helpers|dom}/`](assets/guide-screenshots/) as `{stepId}--{instructionId}.{ext}`. Reordering steps or blocks does not rename image files.
- Image upload/remove applies immediately; click **Save** to persist text/structure.
- After editing, commit the JSON + image changes and push so Vercel redeploys.
- Pushes to `main` that change `content/` run a GitHub Action which prepends an entry to [`CHANGELOG.md`](CHANGELOG.md) and copies only the changed guide JSON into a dated folder under [`backups/`](backups/). UI-only pushes are skipped.

If a new screenshot does not show on the public guide after upload, restart `next dev` so Turbopack’s `import.meta.glob` picks up the new file.

Types and loaders stay in [`content/steps.ts`](content/steps.ts) and [`content/dom-steps.ts`](content/dom-steps.ts).

One-time migration from the old `{stepNumber}-{instructionNumber}` filenames (already applied on this branch) lives at [`scripts/migrate-guide-content.mts`](scripts/migrate-guide-content.mts).

## Content map

- **Helpers** guide: `/guide/helpers` and `/guide/helpers/[slug]`
- **The DOM** guide: `/guide/dom` and `/guide/dom/[slug]`. Starter files: [`public/example/dom-p5-files/`](public/example/dom-p5-files/)
- Students choose a version at `/guide`. Old `/guide/[slug]` links redirect to `/guide/helpers/[slug]`.
- Site look: [`app/globals.css`](app/globals.css) and fonts in [`app/layout.tsx`](app/layout.tsx).
- Example app: [`public/example/index.html`](public/example/index.html) and related files in that folder.

## Deploy on Vercel

Connect this Git repository in Vercel and leave the framework preset as Next.js. No `vercel.json` is required.

Guide pages are statically generated and the example is served from `public/`, which fits the free Hobby plan for a personal, non-commercial project.
