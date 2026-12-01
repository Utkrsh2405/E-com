import { headers } from "next/headers";
import { resolveSiteUrl } from "@/lib/site-url";

const HOST_RE = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{1,5})?$/i;

/** Pure: build an origin from forwarded/host headers. Returns null when the headers are missing or look unsafe. */
export function originFromHeaders(get: (name: string) => string | null | undefined): string | null {
  const rawHost = (get("x-forwarded-host") ?? get("host") ?? "").split(",")[0].trim().toLowerCase();
  if (!rawHost || !HOST_RE.test(rawHost)) return null;
  const isLocal = rawHost === "localhost" || rawHost.startsWith("localhost:") || rawHost.startsWith("127.0.0.1");
  const fwdProto = (get("x-forwarded-proto") ?? "").split(",")[0].trim().toLowerCase();
  const proto = fwdProto === "http" || fwdProto === "https" ? fwdProto : isLocal ? "http" : "https";
  return `${proto}://${rawHost}`;
}

/**
 * The address the CURRENT visitor is using (e.g. https://my-shop.vercel.app, or http://localhost:3000 while developing).
 * Use it for hints shown in the admin (OAuth redirect URIs) where the right answer is "the site I am on right now".
 * Needs a request context (call from a Server Component / Server Action / Route Handler). Falls back to the
 * configured site URL when there is no request.
 */
export async function getRequestOrigin(): Promise<string> {
  try {
    const h = await headers();
    const o = originFromHeaders((n) => h.get(n));
    if (o) return o;
  } catch {
    /* no request context (build time, scripts) */
  }
  return resolveSiteUrl();
}

/**
 * The public/canonical address for links sent to people (invites, emails): NEXT_PUBLIC_SITE_URL when set, otherwise the
 * address of the current request, otherwise the Vercel production/preview URL. Never silently localhost on a live site.
 */
export async function getPublicOrigin(): Promise<string> {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return resolveSiteUrl();
  return getRequestOrigin();
}
