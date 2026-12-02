import type { BlogStatusValue } from "./schema";

/** Prisma `where` fragment for posts visible to the public at `now`. No cron: SCHEDULED posts appear once their time passes. */
export function publicWhere(now: Date = new Date()) {
  return { status: { in: ["PUBLISHED", "SCHEDULED"] as ("PUBLISHED" | "SCHEDULED")[] }, publishedAt: { not: null, lte: now } };
}

export function isPubliclyVisible(p: { status: BlogStatusValue; publishedAt: Date | null }, now: Date = new Date()): boolean {
  return (p.status === "PUBLISHED" || p.status === "SCHEDULED") && p.publishedAt !== null && p.publishedAt.getTime() <= now.getTime();
}

/** What the admin should show: a SCHEDULED post whose time has passed is effectively live. */
export function effectiveStatus(p: { status: BlogStatusValue; publishedAt: Date | null }, now: Date = new Date()): "DRAFT" | "SCHEDULED" | "PUBLISHED" {
  if (p.status === "DRAFT") return "DRAFT";
  if (p.publishedAt && p.publishedAt.getTime() <= now.getTime()) return "PUBLISHED";
  return "SCHEDULED";
}

/** publishedAt to store for a requested status. */
export function resolvePublishedAt(
  status: BlogStatusValue,
  requested: Date | undefined,
  existing: Date | null,
  now: Date = new Date(),
): Date | null {
  if (status === "DRAFT") return requested ?? existing ?? null;
  if (status === "SCHEDULED") return requested ?? null;
  // PUBLISHED: keep original date when already set; allow a past/now override
  if (requested && requested.getTime() <= now.getTime()) return requested;
  return existing && existing.getTime() <= now.getTime() ? existing : now;
}
