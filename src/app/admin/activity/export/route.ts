import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { audit, ForbiddenError, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { buildWhere, csvCell, parseFilters, redact } from "../lib";

const MAX_ROWS = 10_000;

export async function GET(req: Request) {
  let user;
  try {
    user = await requirePermission("audit:read");
  } catch (e) {
    if (e instanceof ForbiddenError) return NextResponse.json({ error: e.message }, { status: 403 });
    throw e;
  }
  if (!(await limitBy("audit-export", user.id, 10, 600))) return NextResponse.json({ error: "Too many exports" }, { status: 429 });

  const sp: Record<string, string> = Object.fromEntries(new URL(req.url).searchParams);
  const rows = await db.auditLog.findMany({
    where: buildWhere(parseFilters(sp)),
    orderBy: { createdAt: "desc" },
    take: MAX_ROWS,
    include: { user: { select: { email: true } } },
  });
  const lines = [["time_utc", "user", "action", "entity_type", "entity_id", "ip", "metadata"].join(",")];
  for (const r of rows) {
    lines.push([r.createdAt.toISOString(), r.user?.email, r.action, r.entityType, r.entityId, r.ip, r.metadata ? JSON.stringify(redact(r.metadata)) : ""].map(csvCell).join(","));
  }
  await audit(user.id, "audit.export", { type: "AuditLog", id: "export" }, { rows: rows.length }).catch(() => {});
  return new NextResponse("﻿" + lines.join("\r\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="activity-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
