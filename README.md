# haihq.site

Static site for HAIHQ. Built with Astro and published as files in `dist/`. There is no server.

```sh
pnpm install
pnpm dev
pnpm build
pnpm preview
```

`pnpm preci` checks formatting, lint, types, and the production build.

Set `PUBLIC_SITE_URL` at build time to override the canonical origin. The default is `https://haihq.org`.

ReFHIR has its own site and docs at `https://refhir.haihq.org`. This site only links to it. `/refhir` and the older `/haifhir` and `/fhirstate` paths redirect there (see `redirects` in `astro.config.ts`). In a static build these are emitted as meta-refresh pages. Add a 301 rule at the host if search engines should treat the move as permanent.

## Publications

Publications are Markdown files in `src/content/publications/`. The site lists them at `/publications`, adds them to the sitemap, and publishes an RSS feed at `/publications/rss.xml`. The file name is the URL slug.

To add a publication, create a file with this front matter:

```yaml
---
title: Introducing ReFHIR
description: One sentence for the list, search results, and social cards.
date: 2026-12-19
type: article # article, announcement, or paper
project: refhir # haihq (default) or refhir
authors: ["HAIHQ"]
url: https://arxiv.org/abs/0000.00000 # optional: the full text on another site
pdf: /papers/example.pdf # optional: a PDF in public/papers/
draft: true # optional: shows in `pnpm dev` only
---
```

## Get Involved form

The form on `/get-involved#join` posts to `/api/join`. This is a Cloudflare Pages Function in [functions/api/join.ts](functions/api/join.ts). The function emails each submission to HAIHQ through Zoho CPaaS. The email has the sender as its reply-to address, so you can reply from your inbox.

To set up the form, add the `ZOHO_CPAAS_API_KEY` secret in Cloudflare Pages, in **Settings > Variables and secrets**. The other variables are optional:

| Name                 | Value                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------ |
| `ZOHO_CPAAS_API_KEY` | Required. The email API key of the Zoho CPaaS agent. Add it as a secret.                                     |
| `JOIN_EMAIL_TO`      | Optional. The inbox for submissions. The default is `contact@haihq.org`. Separate addresses with commas.     |
| `JOIN_EMAIL_FROM`    | Optional. The sender address. The default is `website@haihq.org`. Its domain must be verified in Zoho CPaaS. |
| `ZOHO_CPAAS_API_URL` | Optional. The default is `https://cpaas.zoho.com/v1.1/email`.                                                |

The function is not part of `pnpm dev`. To test it with real email, copy `.dev.vars.example` to `.dev.vars`, fill it in, run `pnpm build`, and then run `npx wrangler pages dev dist`.

`pnpm test` runs the function tests.
