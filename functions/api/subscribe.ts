// Cloudflare Pages Function: POST /api/subscribe
// Adds an email address to the publications mailing list.
//
// Set in Cloudflare Pages → Settings → Variables and secrets:
//   NEWSLETTER_PROVIDER  Required. A key of `adapters` below.
//   NEWSLETTER_API_KEY   Required secret. The provider's API key.
//   NEWSLETTER_LIST_ID   Optional. The list, audience, or group, if the provider has one.
//
// Until a provider is set, the function answers 503 "not_configured".

export interface Env {
  NEWSLETTER_PROVIDER?: string;
  NEWSLETTER_API_KEY?: string;
  NEWSLETTER_LIST_ID?: string;
}

interface Context {
  request: Request;
  env: Env;
}

export interface ProviderSettings {
  apiKey: string;
  listId?: string;
}

// An adapter must:
// - use the provider's double opt-in, so the address gets a confirmation email;
// - resolve true for an address that is already on the list, so the form does not reveal who subscribed;
// - resolve false on any other provider error, and log the status only.
export type Adapter = (
  email: string,
  settings: ProviderSettings,
) => Promise<boolean>;

// The mailing-list provider is not chosen yet. Add its adapter here.
export const adapters: Record<string, Adapter> = {};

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
  const apiKey = env.NEWSLETTER_API_KEY?.trim();
  if (!adapter || !apiKey) {
    console.error(
      `subscribe: ${adapter ? "NEWSLETTER_API_KEY is missing" : `no adapter for NEWSLETTER_PROVIDER "${provider}"`}`,
    );
    return json({ ok: false, error: "not_configured" }, 503);
  }

  const added = await adapter(address, {
    apiKey,
    listId: env.NEWSLETTER_LIST_ID?.trim() || undefined,
  }).catch((error: unknown) => {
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
