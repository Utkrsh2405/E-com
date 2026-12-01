import type { Prisma } from "@/generated/prisma/client";

const SECRET_KEY = /secret|token|password|code/i;

/** Deep-redacts values whose KEY matches secret|token|password|code. Never mutates; bounded depth. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[truncated]";
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => redact(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 100)) {
      out[k] = SECRET_KEY.test(k) ? "[redacted]" : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

/** Neutralises spreadsheet formula injection and quoting for a CSV cell. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : typeof v === "string" ? v : JSON.stringify(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export type ActivityFilters = { q: string; user: string; action: string; entity: string; ip: string; from: Date | null; to: Date | null };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim().slice(0, 120) ?? "";
const day = (s: string, endOfDay: boolean): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};

export function parseFilters(sp: Record<string, string | string[] | undefined>): ActivityFilters {
  return {
    q: one(sp.q),
    user: one(sp.user),
    action: one(sp.action),
    entity: one(sp.entity),
    ip: one(sp.ip),
    from: day(one(sp.from), false),
    to: day(one(sp.to), true),
  };
}

export function buildWhere(f: ActivityFilters): Prisma.AuditLogWhereInput {
  const and: Prisma.AuditLogWhereInput[] = [];
  if (f.q) and.push({ OR: [{ action: { contains: f.q, mode: "insensitive" } }, { entityId: { contains: f.q, mode: "insensitive" } }, { entityType: { contains: f.q, mode: "insensitive" } }] });
  if (f.user) and.push({ user: { email: { contains: f.user, mode: "insensitive" } } });
  if (f.action) and.push({ action: { startsWith: f.action, mode: "insensitive" } });
  if (f.entity) and.push({ entityType: { equals: f.entity, mode: "insensitive" } });
  if (f.ip) and.push({ ip: { startsWith: f.ip } });
  if (f.from || f.to) and.push({ createdAt: { ...(f.from ? { gte: f.from } : {}), ...(f.to ? { lte: f.to } : {}) } });
  return and.length ? { AND: and } : {};
}

/** Query string for the active filters (+ optional page), omitting blanks. */
export function filterQuery(sp: Record<string, string | string[] | undefined>, extra: Record<string, string> = {}): string {
  const u = new URLSearchParams();
  for (const k of ["q", "user", "action", "entity", "ip", "from", "to"]) {
    const v = one(sp[k]);
    if (v) u.set(k, v);
  }
  for (const [k, v] of Object.entries(extra)) u.set(k, v);
  return u.toString();
}
