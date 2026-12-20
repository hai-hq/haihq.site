import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { onRequestPost } from "./join.ts";

const env = {
  ZOHO_CPAAS_API_KEY: "test-token",
  TURNSTILE_SECRET_KEY: "turnstile-secret",
  JOIN_EMAIL_TO: "contact@example.org, team@example.org",
  JOIN_EMAIL_FROM: "website@example.org",
};

const contributor = {
  intent: "contribute",
  name: "Ada <b>Test</b>",
  email: "ada@example.com",
  role: "Engineer",
  areas: ["FHIR and interoperability", "Testing"],
  time: "2–5 hours a week",
  links: "https://github.com/ada",
  message: "I want to help with ReFHIR.\nI know Rust.",
  consent: "yes",
  website: "",
  "cf-turnstile-response": "turnstile-token",
};

const post = (body, envOverride = env) =>
  onRequestPost({
    request: new Request("https://haihq.test/api/join", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "CF-Connecting-IP": "203.0.113.7",
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    env: envOverride,
  });

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

let calls;
let checks;
let sendStatus;
let human;
const realFetch = globalThis.fetch;

beforeEach(() => {
  calls = [];
  checks = [];
  sendStatus = 201;
  human = true;
  globalThis.fetch = async (url, init) => {
    if (String(url) === VERIFY_URL) {
      checks.push(init.body);
      return Response.json({ success: human });
    }
    calls.push({ url: String(url), init });
    return new Response("{}", { status: sendStatus });
  };
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("emails a contributor through Zoho CPaaS", async () => {
  const res = await post(contributor);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://cpaas.zoho.com/v1.1/email");
  assert.equal(
    calls[0].init.headers.Authorization,
    "Zoho-enczapikey test-token",
  );

  const email = JSON.parse(calls[0].init.body);
  assert.deepEqual(email.from, {
    address: "website@example.org",
    name: "HAIHQ website",
  });
  assert.deepEqual(
    email.to.map((t) => t.email_address.address),
    ["contact@example.org", "team@example.org"],
  );
  assert.deepEqual(email.reply_to, [
    { address: "ada@example.com", name: "Ada <b>Test</b>" },
  ]);
  assert.equal(email.subject, "Get involved: Contribute, Ada <b>Test</b>");
  assert.match(email.textbody, /Areas: FHIR and interoperability, Testing/);
  assert.match(email.htmlbody, /Ada &lt;b&gt;Test&lt;\/b&gt;/);
  assert.doesNotMatch(email.htmlbody, /<b>Test<\/b>/);
  assert.match(email.htmlbody, /ReFHIR\.<br>I know Rust\./);
  assert.doesNotMatch(email.textbody, /turnstile-token/);
});

test("verifies the Turnstile token with the secret and visitor IP", async () => {
  const token = "t".repeat(2048);
  await post({ ...contributor, "cf-turnstile-response": token });
  assert.equal(checks.length, 1);
  assert.equal(checks[0].get("secret"), "turnstile-secret");
  assert.equal(checks[0].get("response"), token);
  assert.equal(checks[0].get("remoteip"), "203.0.113.7");
});

test("rejects a missing or failed Turnstile check without sending", async () => {
  const res = await post({ ...contributor, "cf-turnstile-response": "" });
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { ok: false, error: "turnstile" });
  assert.equal(checks.length, 0);

  human = false;
  assert.equal((await post(contributor)).status, 403);
  assert.equal(checks.length, 1);
  assert.equal(calls.length, 0);
});

test("emails a sponsor with organization details", async () => {
  const res = await post({
    intent: "sponsor",
    name: "Bisi",
    email: "bisi@example.com",
    org: "Example Cloud",
    support: ["Cloud credits", "GPU compute"],
    message: "We can offer credits.",
    consent: "yes",
    "cf-turnstile-response": "turnstile-token",
  });
  assert.equal(res.status, 200);
  const email = JSON.parse(calls[0].init.body);
  assert.equal(email.subject, "Get involved: Sponsor, Bisi (Example Cloud)");
  assert.match(email.textbody, /Support: Cloud credits, GPU compute/);
});

test("rejects incomplete submissions without sending", async () => {
  for (const [field, value] of [
    ["intent", "nothing"],
    ["name", ""],
    ["email", "not-an-email"],
    ["message", ""],
    ["consent", ""],
  ]) {
    const res = await post({ ...contributor, [field]: value });
    assert.equal(res.status, 400, `expected 400 when ${field} is "${value}"`);
  }
  const collaborator = { ...contributor, intent: "collaborate" };
  assert.equal((await post(collaborator)).status, 400);
  assert.equal((await post("not json")).status, 400);
  assert.equal((await post([1, 2])).status, 400);
  assert.equal(calls.length, 0);
});

test("drops bot submissions that fill the honeypot", async () => {
  const res = await post({ ...contributor, website: "https://spam.example" });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 0);
});

test("reports a Zoho CPaaS failure", async () => {
  sendStatus = 401;
  const res = await post(contributor);
  assert.equal(res.status, 502);
  assert.deepEqual(await res.json(), { ok: false, error: "send_failed" });
});

test("uses the default addresses and API URL", async () => {
  const res = await post(contributor, {
    ZOHO_CPAAS_API_KEY: "Zoho-enczapikey test-token",
    TURNSTILE_SECRET_KEY: "turnstile-secret",
    JOIN_EMAIL_TO: " ",
  });
  assert.equal(res.status, 200);
  assert.equal(calls[0].url, "https://cpaas.zoho.com/v1.1/email");
  assert.equal(
    calls[0].init.headers.Authorization,
    "Zoho-enczapikey test-token",
  );
  const email = JSON.parse(calls[0].init.body);
  assert.equal(email.from.address, "website@haihq.org");
  assert.deepEqual(
    email.to.map((t) => t.email_address.address),
    ["contact@haihq.org"],
  );
});

test("refuses to run without the API key or Turnstile secret", async () => {
  for (const envOverride of [
    {},
    { ...env, ZOHO_CPAAS_API_KEY: " " },
    { ...env, TURNSTILE_SECRET_KEY: "" },
  ]) {
    const res = await post(contributor, envOverride);
    assert.equal(res.status, 503);
  }
  assert.equal(calls.length, 0);
  assert.equal(checks.length, 0);
});
