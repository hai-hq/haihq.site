// Cloudflare Pages Function: POST /api/subscribe
// Adds an email address to the publications mailing list.
//
// Set in Cloudflare Pages → Settings → Variables and secrets:
//   NEWSLETTER_PROVIDER  Required. A key of `adapters` below, for example "sendbyte".
//   NEWSLETTER_API_KEY   Required secret. The provider's API key.
//   NEWSLETTER_BRAND_ID  Required by SendByte. The brand that owns the list.
//   NEWSLETTER_LIST_ID   Required by SendByte. The list to add people to.
//
// Until these are set, the function answers 503 "not_configured".

export interface Env {
  NEWSLETTER_PROVIDER?: string;
  NEWSLETTER_API_KEY?: string;
  NEWSLETTER_BRAND_ID?: string;
  NEWSLETTER_LIST_ID?: string;
}

interface Context {
  request: Request;
  env: Env;
}

export interface ProviderSettings {
  apiKey: string;
  brandId?: string;
  listId?: string;
}

// An adapter must:
// - use the provider's double opt-in, so the address gets a confirmation email;
// - resolve true for an address that is already known, so the form does not reveal who subscribed;
// - resolve false on any other provider error, and log the status only.
export interface Adapter {
  requires: ("brandId" | "listId")[];
  subscribe: (email: string, settings: ProviderSettings) => Promise<boolean>;
}

export const SENDBYTE_API_URL = "https://api.sendbyte.africa";

// These skip the confirmation email for a reason the visitor cannot fix by waiting 15 minutes.
const SENDBYTE_BLOCKING_SKIPS = new Set([
  "daily_limit",
  "no_verified_domain",
  "test_key",
  "not_allowed",
]);

// https://docs.sendbyte.africa/guides/marketing
export const sendbyte: Adapter = {
  requires: ["brandId", "listId"],
  async subscribe(email, { apiKey, brandId = "", listId = "" }) {
    const url = `${SENDBYTE_API_URL}/v1/brands/${encodeURIComponent(brandId)}/lists/${encodeURIComponent(listId)}/subscribers`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      console.error(`subscribe: SendByte returned ${res.status}`);
      return false;
    }

    const result = (await res.json().catch(() => ({}))) as {
      confirmation?: { status?: string; reason?: string | null } | null;
    };
    const { status, reason } = result.confirmation ?? {};
    if (
      status === "failed" ||
      (status === "skipped" && SENDBYTE_BLOCKING_SKIPS.has(reason ?? ""))
    ) {
      console.error(
        `subscribe: SendByte confirmation email ${status}: ${reason}`,
      );
      return false;
    }
    return true;
  },
};

export const adapters: Record<string, Adapter> = { sendbyte };

const MAX_EMAIL_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function onRequestPost({
  request,
  env,
}: Context): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "bad_request" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ ok: false, error: "bad_request" }, 400);
  }

  const { email, website } = body as Record<string, unknown>;

  // Honeypot: hidden from people, so only bots fill it in.
  if (typeof website === "string" && website.trim()) return json({ ok: true });

  const address = normalizeEmail(email);
  if (!address) return json({ ok: false, error: "email" }, 400);

  const provider = env.NEWSLETTER_PROVIDER?.trim().toLowerCase() ?? "";
  const adapter = Object.hasOwn(adapters, provider) ? adapters[provider] : null;
  const settings: ProviderSettings = {
    apiKey: env.NEWSLETTER_API_KEY?.trim() ?? "",
    brandId: env.NEWSLETTER_BRAND_ID?.trim() || undefined,
    listId: env.NEWSLETTER_LIST_ID?.trim() || undefined,
  };
  const missing = adapter
    ? [
        !settings.apiKey && "NEWSLETTER_API_KEY",
        ...adapter.requires
          .filter((key) => !settings[key])
          .map((key) =>
            key === "brandId" ? "NEWSLETTER_BRAND_ID" : "NEWSLETTER_LIST_ID",
          ),
      ].filter(Boolean)
    : [`an adapter for NEWSLETTER_PROVIDER "${provider}"`];
  if (!adapter || missing.length) {
    console.error(`subscribe: missing ${missing.join(", ")}`);
    return json({ ok: false, error: "not_configured" }, 503);
  }

  const added = await adapter
    .subscribe(address, settings)
    .catch((error: unknown) => {
      console.error(`subscribe: ${provider} adapter failed`, error);
      return false;
    });
  if (!added) return json({ ok: false, error: "subscribe_failed" }, 502);

  return json({ ok: true });
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim();
  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    return null;
  }
  return email;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
