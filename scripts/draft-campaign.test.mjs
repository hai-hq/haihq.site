import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import {
  buildCampaign,
  createDraft,
  main,
  parsePublication,
} from "./draft-campaign.mjs";

const source = `---
title: "ReFHIR <0.2>: queries & more"
description: A short description.
date: 2026-12-19T10:00:00Z
type: paper
project: refhir
authors: ["HAIHQ"]
pdf: /papers/refhir.pdf
---

Body text.
`;

describe("parsePublication", () => {
  test("reads the front matter", () => {
    const publication = parsePublication(source, "refhir-paper");
    assert.equal(publication.title, "ReFHIR <0.2>: queries & more");
    assert.equal(publication.type, "paper");
    assert.equal(publication.date.toISOString(), "2026-12-19T10:00:00.000Z");
    assert.equal(publication.pdf, "/papers/refhir.pdf");
    assert.equal(publication.draft, false);
  });

  test("rejects incomplete front matter and merge tags", () => {
    assert.throws(() => parsePublication("No front matter", "x"));
    assert.throws(() =>
      parsePublication(source.replace(/^type: .*$/m, ""), "x"),
    );
    assert.throws(() =>
      parsePublication(source.replace("type: paper", "type: memo"), "x"),
    );
    assert.throws(
      () => parsePublication(source.replace("A short", "{{name}}"), "x"),
      /\{\{/,
    );
  });
});

describe("buildCampaign", () => {
  const publication = parsePublication(source, "refhir-paper");

  test("links to the publication and escapes HTML", () => {
    const campaign = buildCampaign(publication);
    assert.equal(campaign.name, "Publication: refhir-paper");
    assert.equal(campaign.subject, "ReFHIR <0.2>: queries & more");
    assert.equal(campaign.from, "HAIHQ <news@haihq.org>");
    assert.equal(campaign.reply_to, "contact@haihq.org");
    assert.match(
      campaign.mjml,
      /href="https:\/\/haihq\.org\/publications\/refhir-paper"/,
    );
    assert.match(campaign.mjml, /ReFHIR &lt;0\.2&gt;: queries &amp; more/);
    assert.doesNotMatch(campaign.mjml, /<0\.2>/);
    assert.match(campaign.mjml, /Read the paper/);
    assert.match(campaign.mjml, /December 19, 2026/);
    assert.match(campaign.mjml, /https:\/\/haihq\.org\/papers\/refhir\.pdf/);
    assert.match(campaign.mjml, /\{\{unsubscribe_url\}\}/);
    assert.match(
      campaign.text,
      /Read the paper: https:\/\/haihq\.org\/publications\/refhir-paper/,
    );
  });

  test("uses the settings from the environment", () => {
    const campaign = buildCampaign(
      { ...publication, pdf: undefined },
      {
        PUBLIC_SITE_URL: "https://preview.haihq.test/",
        NEWSLETTER_FROM: "HAIHQ <updates@haihq.org>",
        NEWSLETTER_REPLY_TO: "team@haihq.org",
      },
    );
    assert.equal(campaign.from, "HAIHQ <updates@haihq.org>");
    assert.equal(campaign.reply_to, "team@haihq.org");
    assert.match(
      campaign.mjml,
      /https:\/\/preview\.haihq\.test\/publications\/refhir-paper/,
    );
    assert.doesNotMatch(campaign.mjml, /PDF/);
  });
});

describe("createDraft", () => {
  const env = { NEWSLETTER_API_KEY: "sk_live_x", NEWSLETTER_BRAND_ID: "b/1" };
  const realFetch = globalThis.fetch;
  let requests;
  let reply;

  beforeEach(() => {
    requests = [];
    reply = () =>
      Response.json({ id: "cmp_1", status: "draft" }, { status: 201 });
    globalThis.fetch = async (url, init) => {
      requests.push({ url: String(url), init });
      return reply();
    };
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  test("creates a draft and never calls send", async () => {
    const draft = await createDraft({ name: "n" }, env);
    assert.equal(draft.id, "cmp_1");
    assert.equal(requests.length, 1);
    assert.equal(
      requests[0].url,
      "https://api.sendbyte.africa/v1/brands/b%2F1/campaigns",
    );
    assert.equal(requests[0].init.headers.Authorization, "Bearer sk_live_x");
    assert.doesNotMatch(requests[0].url, /\/send$/);
  });

  test("needs the API key and brand ID", async () => {
    await assert.rejects(createDraft({}, { NEWSLETTER_API_KEY: "k" }));
    await assert.rejects(createDraft({}, { NEWSLETTER_BRAND_ID: "b" }));
    assert.equal(requests.length, 0);
  });

  test("reports the SendByte error code", async () => {
    reply = () =>
      Response.json(
        { error: { code: "domain_not_verified", message: "Verify it." } },
        { status: 422 },
      );
    await assert.rejects(
      createDraft({}, env),
      /domain_not_verified Verify it\./,
    );
  });
});

describe("main", () => {
  test("refuses a bad slug", async () => {
    for (const args of [[], ["../secrets"], ["Bad Slug"]]) {
      await assert.rejects(main(args, {}), /Usage/);
    }
  });

  test("prints a dry run for a real publication without calling SendByte", async () => {
    const realLog = console.log;
    const realFetch = globalThis.fetch;
    const lines = [];
    console.log = (line) => lines.push(line);
    globalThis.fetch = () => assert.fail("fetch called");
    try {
      await main(["introducing-haihq.md", "--dry-run"], {});
    } finally {
      console.log = realLog;
      globalThis.fetch = realFetch;
    }
    const campaign = JSON.parse(lines.join("\n"));
    assert.match(campaign.subject, /^Introducing HAIHQ/);
  });
});
