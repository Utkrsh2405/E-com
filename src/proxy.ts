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
 * Skips /_next, /api, /admin (paths with extensions such as /old.html stay redirectable).
 */
import { NextResponse, type NextRequest } from "next/server";
import { REDIRECT_TOKEN_HEADER, redirectToken } from "@/lib/seo/token";

type RuleMap = Record<string, { to: string; code: number }>;

const TTL_MS = 30_000;
const FAIL_BACKOFF_MS = 10_000;
let cache: { at: number; map: RuleMap } | null = null;
let inflight: Promise<RuleMap | null> | null = null;
let lastFail = 0;

async function loadRules(): Promise<RuleMap | null> {
  const token = redirectToken();
  if (!token) return null;
  // Never derive the fetch origin from the request Host header (SSRF + token leak).
  const base = (process.env.INTERNAL_BASE_URL || `http://127.0.0.1:${process.env.PORT || 3000}`).replace(/\/+$/, "");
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

async function getRules(): Promise<RuleMap | null> {
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) return cache.map;
  if (now - lastFail < FAIL_BACKOFF_MS) return cache?.map ?? null; // serve stale during backoff
  inflight ??= loadRules().finally(() => {
    inflight = null;
  });
  const map = await inflight;
  if (map) {
    cache = { at: Date.now(), map };
    return map;
  }
  lastFail = Date.now();
  return cache?.map ?? null;
}

function skip(pathname: string): boolean {
  return (
    pathname.startsWith("/_next") ||
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/")
  );
}

export async function proxy(request: NextRequest) {
  try {
    if (request.method !== "GET" && request.method !== "HEAD") return NextResponse.next();
    const { pathname, search } = request.nextUrl;
    if (skip(pathname)) return NextResponse.next();

    const rules = await getRules();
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
  matcher: ["/((?!_next/|api/|admin/|favicon.ico|sitemap.xml|robots.txt).*)"],
};
