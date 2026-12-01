import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { audit, ForbiddenError, requirePermission } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { csvRow } from "@/lib/products/csv";
import { buildWhere, filtersSchema } from "@/lib/abandoned/queries";

// CSV export of abandoned checkouts (same filters as the list). Capped at 10,000 rows. Cells are formula-injection safe.
export async function GET(req: Request) {
  let user;
  try {
    user = await requirePermission("abandoned:manage");
  } catch (e) {
    if (e instanceof ForbiddenError) return NextResponse.json({ error: e.message }, { status: 403 });
    throw e;
  }
  if (!(await limitBy("abandoned-export", user.id, 10, 60))) return NextResponse.json({ error: "Too many exports" }, { status: 429 });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const f = filtersSchema.parse(sp);
  const rows = await db.abandonedCheckout.findMany({ where: buildWhere(f), orderBy: { lastActivityAt: "desc" }, take: 10_000 });
  const lines = [csvRow(["Email", "Status", "Total", "Currency", "Items", "Emails sent", "Last email", "Last activity", "Created", "Recovered order"])];
  for (const r of rows) {
    const n = Array.isArray(r.items) ? (r.items as { quantity?: number }[]).reduce((s, i) => s + (Number(i.quantity) || 0), 0) : 0;
    lines.push(csvRow([r.email, r.status, (r.totalPaise / 100).toFixed(2), r.currency, n, r.emailsSent, r.lastEmailAt?.toISOString() ?? "", r.lastActivityAt.toISOString(), r.createdAt.toISOString(), r.recoveredOrderId ?? ""]));
  }
  await audit(user.id, "abandoned.export", undefined, { rows: rows.length });
  return new NextResponse(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="abandoned-checkouts-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
