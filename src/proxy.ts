/**
 * Redirect enforcement (Next 16 "proxy", the renamed middleware).
 *
 * Approach: the proxy never touches Postgres/Prisma. Admin-managed RedirectRule rows are served by an
 * internal route handler (/api/internal/redirect-lookup) that returns the whole rule map from a
 * "use cache" read tagged "redirects" (revalidated by the admin actions, so edits go live without a
 * rebuild). The proxy fetches that map with a shared HMAC header derived from AUTH_SECRET and keeps it
 * in a short-lived in-memory cache (TTL 30s; best effort per instance, nothing relies on it).
 *
 * Fails OPEN: any error/timeout/missing secret/bad response means the request passes through untouched.
 * Skips /_next, /api (incl. /api/health), /setup, /admin (paths with extensions such as /old.html stay redirectable).
 */
import { NextResponse, type NextRequest } from "next/server";
import { REDIRECT_TOKEN_HEADER, redirectToken } from "@/lib/seo/token";

type RuleMap = Record<string, { to: string; code: number }>;

const TTL_MS = 60_000;
const FAIL_BACKOFF_MS = 10_000;
let cache: { at: number; map: RuleMap } | null = null;
let inflight: Promise<RuleMap | null> | null = null;
let lastFail = 0;

async function loadRules(origin: string): Promise<RuleMap | null> {
  const token = redirectToken();
  if (!token) return null;
  // Never derive the fetch origin from the request Host header (SSRF + token leak).
  // On Vercel the platform edge only routes verified hosts to this deployment, so the request origin is safe to reuse
  // (there is no localhost server to call there). Elsewhere: INTERNAL_BASE_URL or the local port.
  const base = (process.env.INTERNAL_BASE_URL || (process.env.VERCEL ? origin : `http://127.0.0.1:${process.env.PORT || 3000}`)).replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/api/internal/redirect-lookup`, {
      headers: { [REDIRECT_TOKEN_HEADER]: token },
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return null;
    const json: unknown = await res.json();
    if (!json || typeof json !== "object" || Array.isArray(json)) return null;
    return json as RuleMap;
  } catch {
    return null;
  }
}

function refresh(origin: string): Promise<RuleMap | null> {
  inflight ??= loadRules(origin)
    .then((map) => {
      if (map) cache = { at: Date.now(), map };
      else lastFail = Date.now();
      return map;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

// Stale-while-revalidate: only the very first request (no map yet) waits; afterwards the cached map is served
// immediately and refreshed in the background.
async function getRules(origin: string): Promise<RuleMap | null> {
  const now = Date.now();
  if (cache) {
    if (now - cache.at >= TTL_MS && now - lastFail >= FAIL_BACKOFF_MS) void refresh(origin);
    return cache.map;
  }
  if (now - lastFail < FAIL_BACKOFF_MS) return null;
  return refresh(origin);
}

function skip(pathname: string): boolean {
  return (
    pathname.startsWith("/_next") ||
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/setup" ||
    pathname.startsWith("/setup/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/")
  );
}

export async function proxy(request: NextRequest) {
  try {
    if (request.method !== "GET" && request.method !== "HEAD") return NextResponse.next();
    const { pathname, search } = request.nextUrl;
    if (skip(pathname)) return NextResponse.next();

    const rules = await getRules(request.nextUrl.origin);
    if (!rules) return NextResponse.next();

    const key = pathname.length > 1 ? pathname.replace(/\/+$/, "") || "/" : pathname;
    const rule = Object.hasOwn(rules, key) ? rules[key] : undefined;
    if (!rule || typeof rule.to !== "string") return NextResponse.next();
    if (rule.to.startsWith("//") || rule.to.includes("\\")) return NextResponse.next();

    let target: URL;
    if (rule.to.startsWith("/")) {
      target = new URL(rule.to, request.nextUrl.origin);
      if (target.pathname === pathname) return NextResponse.next(); // self-loop guard
      if (!target.search) target.search = search; // keep query string for relative targets
    } else if (rule.to.startsWith("https://")) {
      target = new URL(rule.to);
    } else {
      return NextResponse.next();
    }
    return NextResponse.redirect(target, rule.code === 302 ? 302 : 301);
  } catch {
    return NextResponse.next();
  }
}

export const config = {
  matcher: ["/((?!_next/|api/|admin/|setup|favicon.ico|sitemap.xml|robots.txt).*)"],
};
