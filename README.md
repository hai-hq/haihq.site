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

The form uses Cloudflare Turnstile to block bots. The function checks the Turnstile token before it sends an email.

To set up the form:

1. In the Cloudflare dashboard, open **Turnstile** and add a widget for `haihq.org`.
2. In Cloudflare Pages, open **Settings > Variables and secrets**.
3. Add the `PUBLIC_TURNSTILE_SITE_KEY` variable with the site key of the widget.
4. Add the `TURNSTILE_SECRET_KEY` secret with the secret key of the widget.
5. Add the `ZOHO_CPAAS_API_KEY` secret.
6. Deploy the site again, so that the build uses the site key.

| Name                        | Value                                                                                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `PUBLIC_TURNSTILE_SITE_KEY` | Required at build time. The Turnstile site key. The default is a Cloudflare test key that passes all checks. |
| `TURNSTILE_SECRET_KEY`      | Required. The Turnstile secret key. Add it as a secret.                                                      |
| `ZOHO_CPAAS_API_KEY`        | Required. The email API key of the Zoho CPaaS agent. Add it as a secret.                                     |
| `JOIN_EMAIL_TO`             | Optional. The inbox for submissions. The default is `contact@haihq.org`. Separate addresses with commas.     |
| `JOIN_EMAIL_FROM`           | Optional. The sender address. The default is `website@haihq.org`. Its domain must be verified in Zoho CPaaS. |
| `ZOHO_CPAAS_API_URL`        | Optional. The default is `https://cpaas.zoho.com/v1.1/email`.                                                |

The function is not part of `pnpm dev`. To test it with real email, copy `.dev.vars.example` to `.dev.vars`, fill it in, run `pnpm build`, and then run `npx wrangler pages dev dist`.

`pnpm test` runs the function tests.

## Newsletter form

The sign-up form is in [src/components/SubscribeForm.astro](src/components/SubscribeForm.astro). It is on the home page, `/publications`, and `/get-involved`. It posts to `/api/subscribe`, a Pages Function in [functions/api/subscribe.ts](functions/api/subscribe.ts).

The function checks the email address and adds it to a list in [SendByte](https://docs.sendbyte.africa/guides/marketing). SendByte sends a confirmation email, and the person gets campaigns only after they confirm. Until the settings are in place, the function answers `503 not_configured`. The form then tells the visitor to use the RSS feed.

To set up the form:

1. In SendByte, verify the `haihq.org` sending domain.
2. Create a brand and a list. Keep double opt-in on for the list.
3. Create a live API key (`sk_live_`).
4. In Cloudflare Pages, open **Settings > Variables and secrets**.
5. Add the variables in the table below.
6. Deploy the site again.

| Name                  | Value                                                    |
| --------------------- | -------------------------------------------------------- |
| `NEWSLETTER_PROVIDER` | Required. `sendbyte`.                                    |
| `NEWSLETTER_API_KEY`  | Required. The SendByte live API key. Add it as a secret. |
| `NEWSLETTER_BRAND_ID` | Required. The ID of the SendByte brand.                  |
| `NEWSLETTER_LIST_ID`  | Required. The ID of the SendByte list.                   |

On the Free plan, SendByte sends at most 100 confirmation emails a day. When it reaches the limit, the form asks the visitor to try again later.

### Send a publication to subscribers

SendByte does not send the RSS feed by email. Send each publication as a campaign. The `campaign` script creates the draft from the front matter of the publication. It never sends the campaign.

To send a publication:

1. Publish the publication on the site, so that its link works.
2. Make sure that `.dev.vars` has `NEWSLETTER_API_KEY` and `NEWSLETTER_BRAND_ID`.
3. Run `pnpm campaign <slug> --dry-run`, and read the email that it prints.
4. Run `pnpm campaign <slug>` to create the draft in SendByte.
5. In SendByte, open the draft and send a test email to yourself.
6. Send the campaign to the publications list.

The slug is the file name of the publication, without `.md`. The email has the title, the date, the description, a link to the publication, and a link to the PDF if there is one.

| Name                  | Value                                                               |
| --------------------- | ------------------------------------------------------------------- |
| `NEWSLETTER_FROM`     | Optional. The sender. The default is `HAIHQ <news@haihq.org>`.      |
| `NEWSLETTER_REPLY_TO` | Optional. The reply-to address. The default is `contact@haihq.org`. |

Turn off open and click tracking in the SendByte project. The privacy note says that the emails do not track opens or clicks.

To change the provider, add an adapter to `adapters` in `functions/api/subscribe.ts`, with a test in `functions/api/subscribe.test.mjs`. The adapter must use the provider's double opt-in.
