"use server";

import { db } from "@/lib/db";
import { decryptJson } from "@/lib/crypto";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { sendMail } from "@/lib/mail";
import { CLARITY_ID_RE, GA4_ID_RE, META_PIXEL_RE } from "@/lib/auth/settings-validate";

// Connection tests. Every target host is a fixed constant (no user-supplied URLs), every call has an 8s timeout,
// and results never contain secrets (only counts / validation messages / generic errors).

export type TestResult = { ok: boolean; message: string; details?: string[] };

const TIMEOUT_MS = 8000;

type Gate = { user: Awaited<ReturnType<typeof requirePermission>>; res: null } | { user: null; res: TestResult };

async function gate(action: string): Promise<Gate> {
  const user = await requirePermission("integrations:manage");
  const allowed = await limitBy(`int-test:${action}`, user.id, 10, 60);
  if (!allowed) return { user: null, res: { ok: false, message: "Too many tests. Wait a minute and try again." } };
  return { user, res: null };
}

async function load(category: "ADS" | "ANALYTICS", provider: string) {
  const row = await db.integrationConfig.findUnique({ where: { provider_category: { provider, category } } });
  let credentials: Record<string, string> = {};
  if (row?.encryptedCredentials) {
    try {
      credentials = decryptJson<Record<string, string>>(row.encryptedCredentials);
    } catch {
      credentials = {};
    }
  }
  return { settings: (row?.settingsJson as Record<string, unknown> | null) ?? {}, credentials };
}

async function timedFetch(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
}

export async function sendTestEmail(): Promise<TestResult> {
  const g = await gate("email");
  if (!g.user) return g.res;
  const user = g.user;
  if (!user.email) return { ok: false, message: "Your account has no email address." };
  let result: { ok: boolean; error?: string };
  try {
    result = await sendMail({
      to: user.email,
      subject: "Test email from your store",
      text: "This is a test email. If you can read this, your email provider is configured correctly.",
      html: "<p>This is a test email.</p><p>If you can read this, your email provider is configured correctly.</p>",
    });
  } catch {
    result = { ok: false, error: "Mail driver threw an error." };
  }
  await audit(user.id, "integration.test", undefined, { kind: "email", ok: result.ok });
  if (!result.ok && result.error) {
    // Keep connection/host detail in server logs only; the UI gets a generic message.
    console.error(`[integration.test email] ${result.error}`);
  }
  return result.ok
    ? { ok: true, message: "Test email sent to your own address. Check your inbox (and spam)." }
    : { ok: false, message: "Could not send the test email. Check your SMTP settings and try again." };
}

export async function testGa4Connection(): Promise<TestResult> {
  const g = await gate("ga4");
  if (!g.user) return g.res;
  const { settings, credentials } = await load("ADS", "ga4");
  const id = String(settings.measurement_id ?? "");
  const secret = credentials.api_secret;
  if (!GA4_ID_RE.test(id)) return { ok: false, message: "Save a valid Measurement ID first (G-XXXXXXXXXX)." };
  if (!secret) return { ok: false, message: "Save a Measurement Protocol API secret first." };
  try {
    const url = `https://www.google-analytics.com/debug/mp/collect?measurement_id=${encodeURIComponent(id)}&api_secret=${encodeURIComponent(secret)}`;
    const r = await timedFetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client_id: "admin-test.1", events: [{ name: "admin_connection_test", params: {} }] }),
    });
    if (!r.ok) return { ok: false, message: `Google responded with HTTP ${r.status}.` };
    const j = (await r.json().catch(() => null)) as { validationMessages?: { description?: string; fieldPath?: string }[] } | null;
    const msgs = (j?.validationMessages ?? []).slice(0, 5).map((m) => String(m.description ?? m.fieldPath ?? "Validation issue").slice(0, 200));
    await audit(g.user.id, "integration.test", undefined, { kind: "ga4", ok: msgs.length === 0 });
    return msgs.length === 0
      ? { ok: true, message: "Google accepted the test event with no validation messages." }
      : { ok: false, message: "Google reported validation messages.", details: msgs };
  } catch {
    return { ok: false, message: "Could not reach Google Analytics (timeout or network error)." };
  }
}

export async function testMetaConnection(): Promise<TestResult> {
  const g = await gate("meta");
  if (!g.user) return g.res;
  const { settings, credentials } = await load("ADS", "meta");
  const pixel = String(settings.pixel_id ?? "");
  const code = String(settings.test_event_code ?? "");
  const token = credentials.capi_access_token;
  if (!META_PIXEL_RE.test(pixel)) return { ok: false, message: "Save a valid Pixel ID first." };
  if (!token) return { ok: false, message: "Save a Conversions API access token first." };
  if (!code) {
    return { ok: false, message: "Set a Test event code (Events Manager > Test events) first so this check does not pollute real data." };
  }
  try {
    const r = await timedFetch(`https://graph.facebook.com/v21.0/${pixel}/events`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        data: [
          {
            event_name: "PageView",
            event_time: Math.floor(Date.now() / 1000),
            event_id: `admin_test_${Date.now()}`,
            action_source: "website",
            user_data: { client_user_agent: "admin-connection-test" },
          },
        ],
        test_event_code: code,
        access_token: token,
      }),
    });
    const j = (await r.json().catch(() => null)) as { events_received?: number; error?: { message?: string } } | null;
    await audit(g.user.id, "integration.test", undefined, { kind: "meta", ok: r.ok });
    if (!r.ok) {
      const m = String(j?.error?.message ?? `HTTP ${r.status}`).replace(/[A-Za-z0-9_-]{40,}/g, "[redacted]").slice(0, 200);
      return { ok: false, message: `Meta rejected the event: ${m}` };
    }
    const n = j?.events_received ?? 0;
    return n > 0
      ? { ok: true, message: `Meta received ${n} test event. Check Events Manager > Test events.` }
      : { ok: false, message: "Meta accepted the request but reported 0 events received." };
  } catch {
    return { ok: false, message: "Could not reach Meta (timeout or network error)." };
  }
}

export async function testClarityConnection(): Promise<TestResult> {
  const g = await gate("clarity");
  if (!g.user) return g.res;
  const { settings } = await load("ANALYTICS", "clarity");
  const id = String(settings.project_id ?? "");
  if (!CLARITY_ID_RE.test(id)) return { ok: false, message: "Save a valid Clarity project ID first (6-20 lowercase letters or digits)." };
  try {
    const r = await timedFetch(`https://www.clarity.ms/tag/${id}`, { method: "GET", redirect: "manual" });
    void r.body?.cancel();
    await audit(g.user.id, "integration.test", undefined, { kind: "clarity", ok: r.ok });
    return r.ok
      ? { ok: true, message: "The Clarity tag for this project ID is reachable." }
      : { ok: false, message: `Clarity returned HTTP ${r.status}. Check the project ID.` };
  } catch {
    return { ok: false, message: "Could not reach Clarity (timeout or network error)." };
  }
}
