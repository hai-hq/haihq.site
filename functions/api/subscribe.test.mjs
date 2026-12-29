import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { adapters, normalizeEmail, onRequestPost } from "./subscribe.ts";

const env = {
  NEWSLETTER_PROVIDER: "Fake ",
  NEWSLETTER_API_KEY: " test-key ",
  NEWSLETTER_LIST_ID: "publications",
};

const post = (body, envOverride = env) =>
  onRequestPost({
    request: new Request("https://haihq.test/api/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    env: envOverride,
  });

let calls;
let result;

beforeEach(() => {
  calls = [];
  result = true;
  adapters.fake = async (email, settings) => {
    calls.push({ email, settings });
    if (result instanceof Error) throw result;
    return result;
  };
});

afterEach(() => {
  delete adapters.fake;
});

test("accepts valid email addresses", () => {
  assert.equal(normalizeEmail(" ada@example.com "), "ada@example.com");
  assert.equal(
    normalizeEmail("a.b+news@sub.example.org"),
    "a.b+news@sub.example.org",
  );
});

test("rejects invalid email addresses", () => {
  for (const value of [
    undefined,
    null,
    42,
    ["ada@example.com"],
    "",
    "   ",
    "ada",
    "ada@",
    "@example.com",
    "ada@example",
    "ada @example.com",
    "ada@exa mple.com",
    `${"a".repeat(250)}@example.com`,
  ]) {
    assert.equal(
      normalizeEmail(value),
      null,
      `expected ${JSON.stringify(value)} to fail`,
    );
  }
});

test("is not configured until a provider adapter exists", async () => {
  delete adapters.fake;
  assert.deepEqual(Object.keys(adapters), []);

  for (const envOverride of [
    {},
    { NEWSLETTER_PROVIDER: "", NEWSLETTER_API_KEY: "key" },
    { NEWSLETTER_PROVIDER: "fake", NEWSLETTER_API_KEY: "key" },
    { NEWSLETTER_PROVIDER: "toString", NEWSLETTER_API_KEY: "key" },
  ]) {
    const res = await post({ email: "ada@example.com" }, envOverride);
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { ok: false, error: "not_configured" });
  }
});

test("is not configured without an API key", async () => {
  for (const key of [undefined, "", "  "]) {
    const res = await post(
      { email: "ada@example.com" },
      { NEWSLETTER_PROVIDER: "fake", NEWSLETTER_API_KEY: key },
    );
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { ok: false, error: "not_configured" });
  }
  assert.equal(calls.length, 0);
});

test("forwards a valid email to the configured adapter", async () => {
  const res = await post({ email: " ada@example.com ", website: "" });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.deepEqual(calls, [
    {
      email: "ada@example.com",
      settings: { apiKey: "test-key", listId: "publications" },
    },
  ]);
});

test("leaves the list ID out when it is not set", async () => {
  await post(
    { email: "ada@example.com" },
    {
      NEWSLETTER_PROVIDER: "fake",
      NEWSLETTER_API_KEY: "k",
      NEWSLETTER_LIST_ID: " ",
    },
  );
  assert.deepEqual(calls[0].settings, { apiKey: "k", listId: undefined });
});

test("rejects bad requests and invalid emails before the adapter", async () => {
  for (const body of [
    "not json",
    [1, 2],
    null,
    { email: "not-an-email" },
    {},
  ]) {
    const res = await post(body);
    assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(body)}`);
  }
  const res = await post({ email: "nope" }, {});
  assert.deepEqual(await res.json(), { ok: false, error: "email" });
  assert.equal(calls.length, 0);
});

test("drops bot submissions that fill the honeypot", async () => {
  const res = await post({
    email: "bot@example.com",
    website: "https://spam.example",
  });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 0);
});

test("reports an adapter failure", async () => {
  for (const outcome of [false, new Error("network")]) {
    result = outcome;
    const res = await post({ email: "ada@example.com" });
    assert.equal(res.status, 502);
    assert.deepEqual(await res.json(), {
      ok: false,
      error: "subscribe_failed",
    });
  }
});
