"use server";

import { db } from "@/lib/db";
import { decryptJson } from "@/lib/crypto";
import { audit, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { providerReason } from "@/lib/payments/util";

// "Test my keys" for payment gateways. Fixed provider hosts only, 8 s timeout, read-only requests, and the result never
// contains a key, secret or token (only a plain-English verdict).

export type PaymentTestResult = { ok: boolean; message: string };

const TIMEOUT_MS = 8000;

async function load(provider: string) {
  const row = await db.integrationConfig.findUnique({ where: { provider_category: { provider, category: "PAYMENT" } } });
  if (!row?.encryptedCredentials) return null;
  try {
    return {
      credentials: decryptJson<Record<string, string>>(row.encryptedCredentials),
      settings: (row.settingsJson as Record<string, unknown> | null) ?? {},
    };
  } catch {
    return null;
  }
}

export async function testPaymentConnection(provider: string): Promise<PaymentTestResult> {
  const user = await requirePermission("integrations:manage");
  if (!(await limitBy("pay-test", user.id, 10, 60))) return { ok: false, message: "Too many tests. Wait a minute and try again." };
  if (provider !== "razorpay" && provider !== "stripe") {
    return { ok: false, message: "A connection test is not available for this gateway yet." };
  }
  const cfg = await load(provider);
  if (!cfg) return { ok: false, message: "No keys are saved for this gateway yet. Fill in the fields above and press Save first." };

  let result: PaymentTestResult;
  try {
    result = provider === "razorpay" ? await testRazorpay(cfg) : await testStripe(cfg);
  } catch (e) {
    const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    result = { ok: false, message: timeout ? "The gateway did not answer in time. Try again in a minute." : "Could not reach the gateway from the server." };
  }
  await audit(user.id, "integration.test", undefined, { kind: `payment:${provider}`, ok: result.ok });
  return result;
}

async function testRazorpay(cfg: { credentials: Record<string, string>; settings: Record<string, unknown> }): Promise<PaymentTestResult> {
  const id = cfg.credentials.key_id ?? "";
  const secret = cfg.credentials.key_secret ?? "";
  if (!id || !secret) return { ok: false, message: "Key ID or Key secret is missing." };
  const keyMode = id.startsWith("rzp_live_") ? "live" : id.startsWith("rzp_test_") ? "test" : null;
  if (!keyMode) return { ok: false, message: "The Key ID should start with rzp_test_ or rzp_live_. Copy it again from Razorpay (Settings > API Keys)." };
  const chosen = String(cfg.settings.mode ?? "");
  if (chosen && chosen !== keyMode) {
    return { ok: false, message: `Mode is set to "${chosen}" but this is a ${keyMode} key. Change Mode to "${keyMode}" (or use a ${chosen} key) and save.` };
  }
  const res = await fetch("https://api.razorpay.com/v1/orders?count=1", {
    headers: { Authorization: "Basic " + Buffer.from(`${id}:${secret}`).toString("base64") },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (res.ok) {
    const warn = !cfg.credentials.webhook_secret ? " Add a Webhook secret too, or paid orders will not be marked as paid automatically." : "";
    return { ok: true, message: `Razorpay accepted your ${keyMode} keys.${warn}` };
  }
  let why = "";
  try {
    why = providerReason(await res.json());
  } catch {}
  if (res.status === 401) {
    return { ok: false, message: "Razorpay rejected these keys (401). The Key ID and Key secret must be a matching pair from the same mode (test or live), with no spaces." };
  }
  return { ok: false, message: `Razorpay answered HTTP ${res.status}${why ? `: ${why}` : ""}. If your account is not activated for live payments, use test keys until it is.` };
}

async function testStripe(cfg: { credentials: Record<string, string>; settings: Record<string, unknown> }): Promise<PaymentTestResult> {
  const key = cfg.credentials.secret_key ?? "";
  if (!key) return { ok: false, message: "The Secret key is missing." };
  if (!/^(sk|rk)_(live|test)_/.test(key)) return { ok: false, message: "The Secret key should start with sk_test_ or sk_live_." };
  const res = await fetch("https://api.stripe.com/v1/balance", {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (res.ok) {
    const warn = !cfg.credentials.webhook_secret ? " Add a Webhook secret too, or paid orders will not be marked as paid automatically." : "";
    return { ok: true, message: `Stripe accepted your ${key.includes("_live_") ? "live" : "test"} key.${warn}` };
  }
  if (res.status === 401) return { ok: false, message: "Stripe rejected this secret key (401). Copy it again from the Stripe dashboard (Developers > API keys)." };
  let why = "";
  try {
    why = providerReason(await res.json());
  } catch {}
  return { ok: false, message: `Stripe answered HTTP ${res.status}${why ? `: ${why}` : ""}.` };
}
