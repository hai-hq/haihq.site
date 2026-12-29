// Creates a SendByte draft campaign for one publication. It never sends.
//
//   pnpm campaign <slug>            create the draft
//   pnpm campaign <slug> --dry-run  print the draft and call nothing
//
// Reads .dev.vars or the environment:
//   NEWSLETTER_API_KEY     Required. A SendByte live key that can create campaigns.
//   NEWSLETTER_BRAND_ID    Required. The SendByte brand.
//   NEWSLETTER_FROM        Optional. Default: HAIHQ <news@haihq.org>
//   NEWSLETTER_REPLY_TO    Optional. Default: contact@haihq.org
//   PUBLIC_SITE_URL        Optional. Default: https://haihq.org

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

export const SENDBYTE_API_URL = "https://api.sendbyte.africa";
const PUBLICATIONS_DIR = new URL(
  "../src/content/publications/",
  import.meta.url,
);
const DEFAULT_FROM = "HAIHQ <news@haihq.org>";
const DEFAULT_REPLY_TO = "contact@haihq.org";
const DEFAULT_SITE_URL = "https://haihq.org";
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

const TYPES = {
  article: "Article",
  announcement: "Announcement",
  paper: "Paper",
};

const COLORS = {
  acid: "#b6ff00",
  charcoal: "#0b0b0b",
  graphite: "#686868",
  stone: "#d7d7d2",
  paper: "#faf8f3",
};

export function parsePublication(source, slug) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source);
  if (!match) throw new Error(`${slug}.md has no front matter.`);
  const data = parse(match[1]) ?? {};
  for (const field of ["title", "description", "date", "type"]) {
    if (!data[field]) throw new Error(`${slug}.md has no ${field}.`);
  }
  if (!TYPES[data.type]) throw new Error(`${slug}.md has an unknown type.`);
  for (const field of ["title", "description"]) {
    // SendByte reads {{ }} as a merge tag.
    if (String(data[field]).includes("{{")) {
      throw new Error(`The ${field} of ${slug}.md contains "{{".`);
    }
  }
  return {
    slug,
    title: String(data.title),
    description: String(data.description),
    date: new Date(data.date),
    type: data.type,
    pdf: data.pdf ? String(data.pdf) : undefined,
    draft: data.draft === true,
  };
}

export function buildCampaign(publication, env = {}) {
  const site = (env.PUBLIC_SITE_URL?.trim() || DEFAULT_SITE_URL).replace(
    /\/$/,
    "",
  );
  const link = `${site}/publications/${publication.slug}`;
  const pdf = publication.pdf ? new URL(publication.pdf, `${site}/`).href : "";
  const type = TYPES[publication.type];
  const date = publication.date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

  const mjml = `<mjml>
  <mj-head>
    <mj-title>${escapeHtml(publication.title)}</mj-title>
    <mj-preview>${escapeHtml(publication.description)}</mj-preview>
    <mj-attributes>
      <mj-all font-family="Inter, Arial, sans-serif" />
      <mj-text color="${COLORS.charcoal}" font-size="16px" line-height="1.5" padding="0 0 16px" />
    </mj-attributes>
  </mj-head>
  <mj-body background-color="${COLORS.paper}" width="600px">
    <mj-section padding="32px 24px 0">
      <mj-column>
        <mj-text font-family="'IBM Plex Mono', monospace" font-size="12px" letter-spacing="1px" color="${COLORS.graphite}">HAIHQ / ${type.toUpperCase()}</mj-text>
        <mj-text font-size="28px" font-weight="700" line-height="1.15">${escapeHtml(publication.title)}</mj-text>
        <mj-text font-size="14px" color="${COLORS.graphite}">${date}</mj-text>
        <mj-text>${escapeHtml(publication.description)}</mj-text>
        <mj-button href="${escapeHtml(link)}" background-color="${COLORS.acid}" color="${COLORS.charcoal}" font-weight="600" border-radius="0" align="left" padding="8px 0 24px">Read the ${type.toLowerCase()}</mj-button>${
          pdf
            ? `
        <mj-text font-size="14px"><a href="${escapeHtml(pdf)}" style="color:${COLORS.charcoal}">Download the PDF</a></mj-text>`
            : ""
        }
      </mj-column>
    </mj-section>
    <mj-section padding="0 24px 32px">
      <mj-column border-top="1px solid ${COLORS.stone}" padding-top="16px">
        <mj-text font-size="13px" color="${COLORS.graphite}">You get this email because you subscribed at ${escapeHtml(site.replace(/^https?:\/\//, ""))}. <a href="{{unsubscribe_url}}" style="color:${COLORS.graphite}">Unsubscribe</a></mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>`;

  const text = [
    `HAIHQ / ${type}`,
    "",
    publication.title,
    date,
    "",
    publication.description,
    "",
    `Read the ${type.toLowerCase()}: ${link}`,
    ...(pdf ? [`Download the PDF: ${pdf}`] : []),
    "",
    "Unsubscribe: {{unsubscribe_url}}",
  ].join("\n");

  return {
    name: `Publication: ${publication.slug}`,
    subject: publication.title,
    from: env.NEWSLETTER_FROM?.trim() || DEFAULT_FROM,
    reply_to: env.NEWSLETTER_REPLY_TO?.trim() || DEFAULT_REPLY_TO,
    mjml,
    text,
  };
}

export async function createDraft(campaign, env) {
  const apiKey = env.NEWSLETTER_API_KEY?.trim();
  const brandId = env.NEWSLETTER_BRAND_ID?.trim();
  if (!apiKey || !brandId) {
    throw new Error("Set NEWSLETTER_API_KEY and NEWSLETTER_BRAND_ID.");
  }
  const res = await fetch(
    `${SENDBYTE_API_URL}/v1/brands/${encodeURIComponent(brandId)}/campaigns`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(campaign),
    },
  );
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = body?.error?.code ?? res.status;
    const message = body?.error?.message ?? "";
    throw new Error(`SendByte refused the draft: ${code} ${message}`.trim());
  }
  return body;
}

export async function main(args, env = process.env) {
  const dryRun = args.includes("--dry-run");
  const slug = args.find((arg) => !arg.startsWith("--"))?.replace(/\.md$/, "");
  if (!slug || !SLUG_PATTERN.test(slug)) {
    throw new Error("Usage: pnpm campaign <slug> [--dry-run]");
  }

  const source = await readFile(
    new URL(`${slug}.md`, PUBLICATIONS_DIR),
    "utf8",
  ).catch(() => {
    throw new Error(`No publication at src/content/publications/${slug}.md.`);
  });
  const publication = parsePublication(source, slug);
  if (publication.draft) {
    throw new Error(`${slug}.md is a draft. Publish it first.`);
  }

  const campaign = buildCampaign(publication, env);
  if (dryRun) {
    console.log(JSON.stringify(campaign, null, 2));
    return;
  }

  const draft = await createDraft(campaign, env);
  console.log(`Draft campaign ${draft.id} created for "${publication.title}".`);
  console.log("Review it in SendByte, then send it to the publications list.");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
