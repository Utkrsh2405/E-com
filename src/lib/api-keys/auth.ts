import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { hasScope, parseBearer, verifyKeyHash, type ApiScope } from "./tokens";

export type ApiAuth = { keyId: string; scopes: string[] };

/** JSON error body: { error: { code, message } }. No CORS headers are ever set (server-to-server API). */
export function apiError(status: number, code: string, message: string, headers?: Record<string, string>) {
  return NextResponse.json({ error: { code, message } }, { status, headers: { "cache-control": "no-store", ...headers } });
}

export function apiJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
}

/**
 * Bearer-key auth for /api/v1. Order: parse -> (IP-limited) lookup by prefix -> constant-time hash compare ->
 * revoked check -> scope check -> per-key rate limit (120/min). All credential failures return an identical 401.
 */
export async function authenticateApiKey(req: Request, required: ApiScope): Promise<{ ok: true; auth: ApiAuth } | { ok: false; response: NextResponse }> {
  const ip = clientIp(req.headers);
  const unauthorized = async () => {
    // Throttle credential guessing per client IP.
    if (!(await limitBy("api-v1-fail", ip, 30, 60))) return { ok: false as const, response: apiError(429, "rate_limited", "Too many failed attempts", { "retry-after": "60" }) };
    return { ok: false as const, response: apiError(401, "unauthorized", "Missing or invalid API key", { "www-authenticate": "Bearer" }) };
  };

  const parsed = parseBearer(req.headers.get("authorization"));
  if (!parsed) return unauthorized();

  const row = await db.apiKey.findUnique({ where: { prefix: parsed.prefix } });
  // Compare even when the row is missing so timing does not reveal prefix existence.
  const valid = verifyKeyHash(parsed.key, row?.keyHash ?? "0".repeat(64));
  if (!row || !valid || row.revokedAt) return unauthorized();

  if (!hasScope(row.scopes, required)) return { ok: false, response: apiError(403, "insufficient_scope", `This key lacks the ${required} scope`) };
  if (!(await limitBy("api-v1", row.id, 120, 60))) return { ok: false, response: apiError(429, "rate_limited", "Rate limit exceeded (120 requests/minute)", { "retry-after": "60" }) };

  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    void db.apiKey.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  }
  return { ok: true, auth: { keyId: row.id, scopes: row.scopes } };
}
