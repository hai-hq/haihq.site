// Cloudflare Pages Function: POST /api/join
// Emails each Get Involved form submission to HAIHQ through Zoho CPaaS.
//
// Set in Cloudflare Pages → Settings → Variables and secrets:
//   ZOHO_CPAAS_API_KEY  Required secret. Email API key of the Zoho CPaaS agent.
//   TURNSTILE_SECRET_KEY Required secret. Secret key of the Turnstile widget.
//   JOIN_EMAIL_TO       Optional. Inboxes, comma-separated. Default: contact@haihq.org
//   JOIN_EMAIL_FROM     Optional. Sender on a verified domain. Default: website@haihq.org
//   ZOHO_CPAAS_API_URL  Optional. Default: https://cpaas.zoho.com/v1.1/email

interface Env {
  ZOHO_CPAAS_API_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  JOIN_EMAIL_TO?: string;
  JOIN_EMAIL_FROM?: string;
  ZOHO_CPAAS_API_URL?: string;
}

interface Context {
  request: Request;
  env: Env;
}

type Submission = Record<string, string>;

export const INTENTS: Record<string, string> = {
  contribute: "Contribute",
  collaborate: "Collaborate",
  sponsor: "Sponsor",
};

const LABELS: [string, string][] = [
  ["name", "Name"],
  ["email", "Email"],
  ["role", "Role"],
  ["areas", "Areas"],
  ["time", "Time"],
  ["links", "Links"],
  ["org", "Organization"],
  ["orgType", "Organization type"],
  ["support", "Support"],
  ["message", "Message"],
];

const MAX_FIELD_LENGTH = 2000;
const TURNSTILE_VERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TURNSTILE_FIELD = "cf-turnstile-response";
const DEFAULT_API_URL = "https://cpaas.zoho.com/v1.1/email";
const DEFAULT_EMAIL_TO = "contact@haihq.org";
const DEFAULT_EMAIL_FROM = "website@haihq.org";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function onRequestPost({
  request,
  env,
}: Context): Promise<Response> {
  const apiKey = env.ZOHO_CPAAS_API_KEY?.trim();
  const turnstileSecret = env.TURNSTILE_SECRET_KEY?.trim();
  if (!apiKey || !turnstileSecret) {
    console.error(
      `join: ${apiKey ? "TURNSTILE_SECRET_KEY" : "ZOHO_CPAAS_API_KEY"} is missing`,
    );
    return json({ ok: false, error: "not_configured" }, 503);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "bad_request" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ ok: false, error: "bad_request" }, 400);
  }

  // Read the token before the length limit: Turnstile tokens can be 2048 characters.
  const { [TURNSTILE_FIELD]: token, ...fields } = body as Record<
    string,
    unknown
  >;

  const submission: Submission = {};
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value === "string") {
      submission[key] = value.trim().slice(0, MAX_FIELD_LENGTH);
    } else if (Array.isArray(value)) {
      submission[key] = value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
        .join(", ")
        .slice(0, MAX_FIELD_LENGTH);
    }
  }

  // Honeypot: hidden from people, so only bots fill it in.
  if (submission.website) return json({ ok: true });

  const problem = validate(submission);
  if (problem) return json({ ok: false, error: problem }, 400);

  const human = await verifyTurnstile(
    typeof token === "string" ? token : "",
    turnstileSecret,
    request.headers.get("CF-Connecting-IP"),
  );
  if (!human) return json({ ok: false, error: "turnstile" }, 403);

  const res = await fetch(env.ZOHO_CPAAS_API_URL?.trim() || DEFAULT_API_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: authHeader(apiKey),
    },
    body: JSON.stringify(buildEmail(submission, env)),
  });

  if (!res.ok) {
    // Log the status only: the body can echo personal details.
    console.error(`join: Zoho CPaaS returned ${res.status}`);
    return json({ ok: false, error: "send_failed" }, 502);
  }

  return json({ ok: true });
}

export function validate(submission: Submission): string | null {
  if (!INTENTS[submission.intent]) return "intent";
  if (!submission.name) return "name";
  if (!EMAIL_PATTERN.test(submission.email ?? "")) return "email";
  if (submission.intent !== "contribute" && !submission.org) return "org";
  if (!submission.message) return "message";
  if (submission.consent !== "yes") return "consent";
  return null;
}

export function buildEmail(submission: Submission, env: Env) {
  const intent = INTENTS[submission.intent];
  const who = submission.org
    ? `${submission.name} (${submission.org})`
    : submission.name;
  const subject = `Get involved: ${intent}, ${who}`.replace(/\s+/g, " ");

  const rows = LABELS.filter(([key]) => submission[key]).map(
    ([key, label]) => [label, submission[key]] as const,
  );

  const textbody = [
    `${intent} request from haihq.org`,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    "Reply to this email to answer them.",
  ].join("\n");

  const htmlRows = rows
    .map(
      ([label, value]) =>
        `<tr><th align="left" valign="top" style="padding:6px 16px 6px 0;color:#686868;font-weight:500">${label}</th><td style="padding:6px 0">${escapeHtml(value).replace(/\n/g, "<br>")}</td></tr>`,
    )
    .join("");

  const htmlbody = `<div style="font-family:Inter,Arial,sans-serif;font-size:15px;line-height:1.5;color:#0b0b0b">
<p style="margin:0 0 16px"><strong>${intent}</strong> request from haihq.org</p>
<table cellpadding="0" cellspacing="0" style="border-collapse:collapse">${htmlRows}</table>
<p style="margin:16px 0 0;color:#686868">Reply to this email to answer them.</p>
</div>`;

  return {
    from: {
      address: env.JOIN_EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM,
      name: "HAIHQ website",
    },
    to: (env.JOIN_EMAIL_TO?.trim() || DEFAULT_EMAIL_TO)
      .split(",")
      .map((address) => address.trim())
      .filter(Boolean)
      .map((address) => ({ email_address: { address } })),
    reply_to: [{ address: submission.email, name: submission.name }],
    subject,
    htmlbody,
    textbody,
  };
}

export async function verifyTurnstile(
  token: string,
  secret: string,
  ip: string | null,
): Promise<boolean> {
  if (!token) return false;
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  if (ip) form.append("remoteip", ip);
  try {
    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      body: form,
    });
    if (!res.ok) {
      console.error(`join: Turnstile returned ${res.status}`);
      return false;
    }
    const outcome = (await res.json()) as {
      success?: boolean;
      "error-codes"?: string[];
    };
    if (!outcome.success) {
      console.warn(
        `join: Turnstile rejected the token: ${outcome["error-codes"]?.join(", ") ?? "unknown"}`,
      );
    }
    return outcome.success === true;
  } catch (error) {
    console.error("join: Turnstile check failed", error);
    return false;
  }
}

// Zoho shows the key with its "Zoho-enczapikey" prefix. Accept it with or without.
function authHeader(token: string) {
  const trimmed = token.trim();
  return trimmed.startsWith("Zoho-enczapikey")
    ? trimmed
    : `Zoho-enczapikey ${trimmed}`;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
