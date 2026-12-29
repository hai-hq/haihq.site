import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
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

describe("email validation", () => {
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
});

describe("handler", () => {
  let calls;
  let result;

  beforeEach(() => {
    calls = [];
    result = true;
    adapters.fake = {
      requires: [],
      async subscribe(email, settings) {
        calls.push({ email, settings });
        if (result instanceof Error) throw result;
        return result;
      },
    };
  });

  afterEach(() => {
    delete adapters.fake;
  });

  test("is not configured without a known provider", async () => {
    for (const envOverride of [
      {},
      { NEWSLETTER_PROVIDER: "", NEWSLETTER_API_KEY: "key" },
      { NEWSLETTER_PROVIDER: "mailchimp", NEWSLETTER_API_KEY: "key" },
      { NEWSLETTER_PROVIDER: "toString", NEWSLETTER_API_KEY: "key" },
    ]) {
      const res = await post({ email: "ada@example.com" }, envOverride);
      assert.equal(res.status, 503);
      assert.deepEqual(await res.json(), {
        ok: false,
        error: "not_configured",
      });
    }
  });

  test("is not configured without an API key", async () => {
    for (const key of [undefined, "", "  "]) {
      const res = await post(
        { email: "ada@example.com" },
        { NEWSLETTER_PROVIDER: "fake", NEWSLETTER_API_KEY: key },
      );
      assert.equal(res.status, 503);
      assert.deepEqual(await res.json(), {
        ok: false,
        error: "not_configured",
      });
    }
    assert.equal(calls.length, 0);
  });

  test("is not configured without the settings the adapter requires", async () => {
    adapters.fake.requires = ["brandId", "listId"];
    const res = await post(
      { email: "ada@example.com" },
      { ...env, NEWSLETTER_BRAND_ID: " " },
    );
    assert.equal(res.status, 503);
    assert.equal(calls.length, 0);
  });

  test("forwards a valid email to the configured adapter", async () => {
    const res = await post({ email: " ada@example.com ", website: "" });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    assert.deepEqual(calls, [
      {
        email: "ada@example.com",
        settings: {
          apiKey: "test-key",
          brandId: undefined,
          listId: "publications",
        },
      },
    ]);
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
});

describe("SendByte adapter", () => {
  const sendbyteEnv = {
    NEWSLETTER_PROVIDER: "sendbyte",
    NEWSLETTER_API_KEY: "sk_live_test",
    NEWSLETTER_BRAND_ID: "brand_1",
    NEWSLETTER_LIST_ID: "list/2",
  };

  const realFetch = globalThis.fetch;
  let requests;
  let reply;

  beforeEach(() => {
    requests = [];
    reply = () =>
      Response.json(
        {
          status: "unconfirmed",
          skipped_reason: null,
          confirmation: { status: "sent", reason: null },
        },
        { status: 201 },
      );
    globalThis.fetch = async (url, init) => {
      requests.push({ url: String(url), init });
      return reply();
    };
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const confirmation =
    (status, reason, httpStatus = 201) =>
    () =>
      Response.json(
        { status: "unconfirmed", confirmation: { status, reason } },
        { status: httpStatus },
      );

  test("adds the subscriber to the list", async () => {
    const res = await post({ email: "ada@example.com" }, sendbyteEnv);
    assert.equal(res.status, 200);
    assert.equal(requests.length, 1);
    assert.equal(
      requests[0].url,
      "https://api.sendbyte.africa/v1/brands/brand_1/lists/list%2F2/subscribers",
    );
    assert.equal(requests[0].init.method, "POST");
    assert.equal(requests[0].init.headers.Authorization, "Bearer sk_live_test");
    assert.deepEqual(JSON.parse(requests[0].init.body), {
      email: "ada@example.com",
    });
  });

  test("needs the brand and list IDs", async () => {
    for (const missing of ["NEWSLETTER_BRAND_ID", "NEWSLETTER_LIST_ID"]) {
      const res = await post(
        { email: "ada@example.com" },
        { ...sendbyteEnv, [missing]: "" },
      );
      assert.equal(res.status, 503);
    }
    assert.equal(requests.length, 0);
  });

  test("does not reveal addresses that are already known", async () => {
    for (const next of [
      () =>
        Response.json({
          status: "unsubscribed",
          skipped_reason: "unsubscribed",
          confirmation: null,
        }),
      confirmation("skipped", "recently_sent", 200),
      confirmation("skipped", "suppressed", 200),
    ]) {
      reply = next;
      const res = await post({ email: "ada@example.com" }, sendbyteEnv);
      assert.equal(res.status, 200);
    }
  });

  test("fails when no confirmation email can go out", async () => {
    for (const next of [
      confirmation("failed", "delivery_error"),
      confirmation("skipped", "daily_limit"),
      confirmation("skipped", "no_verified_domain"),
      confirmation("skipped", "test_key"),
      () => Response.json({ error: { code: "unauthorized" } }, { status: 401 }),
    ]) {
      reply = next;
      const res = await post({ email: "ada@example.com" }, sendbyteEnv);
      assert.equal(res.status, 502);
    }
  });
});
