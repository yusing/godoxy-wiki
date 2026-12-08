# GoDoxy Wiki

This is the wiki for the [GoDoxy](https://github.com/yusing/godoxy) project.

Run development server:

```bash
npm run dev
# or
pnpm dev
# or
yarn dev
```

Open <http://localhost:3000> with your browser to see the result.

## Versions

The site serves the docs for each GoDoxy release line (v0.34, v0.33, ...) at
the same URLs. Readers pick a version from the dropdown in the docs sidebar,
and the choice is kept in the `docs-version` cookie. The GoDoxy WebUI links to
`/?version=<running version>`, which selects the matching line and redirects
to the docs. Versions the site does not know, such as nightly builds, get the
latest docs.

`content/docs` holds the latest docs. Before `dev`, `build`, and
`types:check`, `scripts/sync-versions.mjs` reads which godoxy-wiki commit the
newest release of each line pins (the `wiki` submodule, or `webui` -> `wiki` in
older releases) and writes that content to `versions/`. Release lines without a
pin are skipped. The script needs network access to GitHub; set
`WIKI_VERSIONS=off` to skip it and serve only the latest docs.

Only the latest docs are prerendered. A page of a past version renders on its
first request and stays cached for the rest of the deployment, and each
version's search index is built on its first search.

## Explore

- `src/lib/source.ts`: one content source per version, built with
  [`loader()`](https://fumadocs.dev/docs/headless/source-api).
- `src/lib/versions/`: version list and how a GoDoxy version maps to a release line.
- `src/proxy.ts`: rewrites `/docs/...` to the selected version's routes.
- `src/lib/layout.shared.tsx`: shared layout options.

| Route                        | Description                                  |
| ---------------------------- | -------------------------------------------- |
| `app/(home)`                 | Landing page.                                |
| `app/v/[version]/docs`       | Docs layout and pages for each version.      |
| `app/v/[version]/api/search` | Search over the selected version.            |
| `app/v/[version]/llms.mdx`   | Page Markdown, served at `/docs/<page>.mdx`. |

### Fumadocs MDX

A `source.config.ts` config file has been included, you can customise different options like frontmatter schema.

Read the [Introduction](https://fumadocs.dev/docs/mdx) for further details.

## Learn More

To learn more about Next.js and Fumadocs, take a look at the following
resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js
  features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.
- [Fumadocs](https://fumadocs.dev) - learn about Fumadocs
