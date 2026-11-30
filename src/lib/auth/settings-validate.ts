import { DEFAULT_AUTH_SETTINGS, type AuthMethodSettings } from "./settings-types";
// Pure, client-safe validators for sign-in / analytics settings. No node/db imports.

export const CLARITY_ID_RE = /^[a-z0-9]{6,20}$/;
export const GA4_ID_RE = /^G-[A-Z0-9]{6,12}$/;
export const META_PIXEL_RE = /^[0-9]{5,20}$/;
export const GOOGLE_CLIENT_ID_RE = /^[0-9]{6,}-[A-Za-z0-9_-]{6,}\.apps\.googleusercontent\.com$/;
export const META_APP_ID_RE = /^[0-9]{5,20}$/;

// Lowercase hostname-ish: labels of a-z0-9 and inner hyphens, at least one dot, 2+ letter TLD.
const DOMAIN_RE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function isValidDomain(d: string): boolean {
  return DOMAIN_RE.test(d);
}

/**
 * Parses a free-form list ("a.com, @b.com\nC.org") into unique lowercase domains.
 * Accepts commas, whitespace and semicolons as separators and strips a leading "@".
 * Entries that look like emails, URLs or are malformed go to `invalid`.
 */
export function parseDomainList(input: string, max = 50): { domains: string[]; invalid: string[] } {
  const domains: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const raw of input.split(/[\s,;]+/)) {
    const t = raw.trim().toLowerCase().replace(/^@/, "");
    if (!t) continue;
    if (!isValidDomain(t)) {
      invalid.push(raw.trim());
      continue;
    }
    if (seen.has(t)) continue;
    seen.add(t);
    domains.push(t);
  }
  if (domains.length > max) return { domains: domains.slice(0, max), invalid: [...invalid, `(more than ${max} domains)`] };
  return { domains, invalid };
}

export function normalizeSiteUrl(raw: string | undefined | null): string {
  const v = (raw ?? "").trim() || "http://localhost:3000";
  try {
    const u = new URL(v);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "http://localhost:3000";
    return u.origin;
  } catch {
    return "http://localhost:3000";
  }
}

export type OAuthRedirectProvider = "google" | "facebook";

/** Redirect URI registered with the provider (Auth.js callback). */
export function buildRedirectUri(siteUrl: string | undefined | null, provider: OAuthRedirectProvider): string {
  return `${normalizeSiteUrl(siteUrl)}/api/auth/callback/${provider}`;
}

export function ga4Link(id: string): string | null {
  return GA4_ID_RE.test(id) ? "https://analytics.google.com/analytics/web/" : null;
}
export function metaEventsLink(pixelId: string): string | null {
  return META_PIXEL_RE.test(pixelId) ? `https://business.facebook.com/events_manager2/list/pixel/${pixelId}` : null;
}
export function clarityLink(id: string): string | null {
  return CLARITY_ID_RE.test(id) ? `https://clarity.microsoft.com/projects/view/${id}` : null;
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const clampInt = (v: unknown, min: number, max: number, d: number) =>
  typeof v === "number" && Number.isInteger(v) ? Math.min(max, Math.max(min, v)) : d;

/** Merges stored JSON over the defaults, tolerating missing/garbled values. Pure. */
export function normalizeAuthSettings(raw: unknown): AuthMethodSettings {
  const r = obj(raw);
  const d = DEFAULT_AUTH_SETTINGS;
  const cm = obj(r.customerMethods);
  const sm = obj(r.staffMethods);
  const domains = Array.isArray(r.allowedStaffEmailDomains)
    ? r.allowedStaffEmailDomains.filter((x): x is string => typeof x === "string" && x.length <= 253).map((x) => x.toLowerCase())
    : d.allowedStaffEmailDomains;
  return {
    allowCustomerSignup: bool(r.allowCustomerSignup, d.allowCustomerSignup),
    customerMethods: {
      password: bool(cm.password, d.customerMethods.password),
      emailOtp: bool(cm.emailOtp, d.customerMethods.emailOtp),
      google: bool(cm.google, d.customerMethods.google),
      meta: bool(cm.meta, d.customerMethods.meta),
    },
    staffMethods: {
      password: true,
      emailOtp: bool(sm.emailOtp, d.staffMethods.emailOtp),
      google: bool(sm.google, d.staffMethods.google),
      meta: bool(sm.meta, d.staffMethods.meta),
    },
    allowedStaffEmailDomains: domains,
    requireEmailVerification: bool(r.requireEmailVerification, d.requireEmailVerification),
    otpTtlMinutes: clampInt(r.otpTtlMinutes, 5, 30, d.otpTtlMinutes),
    minPasswordLength: clampInt(r.minPasswordLength, 8, 64, d.minPasswordLength),
  };
}

