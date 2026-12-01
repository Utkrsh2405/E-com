import { db } from "@/lib/db";
import { ForbiddenError, audit, requirePermission } from "@/lib/guard";
import { toCsv, toPrintHtml } from "@/lib/reports/export";
import { safeFilename } from "@/lib/reports/format";
import { runReport } from "@/lib/reports/run";
import { definitionFromParams, parseDefinition, reportIdSchema, type ReportDefinition } from "@/lib/reports/schema";
import { lastDaysRange } from "@/lib/reports/catalog";
import { savedToDefinitionInput } from "@/lib/reports/saved";


const EXPORT_ROW_CAP = 1000;

// Per-user in-memory throttle (per server instance): exports run heavy aggregate queries.
const hits = new Map<string, number[]>();
function throttled(userId: string): boolean {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 10) {
    hits.set(userId, recent);
    return true;
  }
  recent.push(now);
  hits.set(userId, recent);
  if (hits.size > 1000) for (const [k, v] of hits) if (!v.some((t) => now - t < 60_000)) hits.delete(k);
  return false;
}

function text(status: number, msg: string) {
  return new Response(msg, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

/**
 * GET /api/admin/reports/export?format=csv|print&id=<savedReportId>
 * or with builder params: from,to,preset,metrics,dimensions,excludeCancelled,paymentMethods,collectionSlugs,utmSources,limit
 */
export async function GET(request: Request) {
  let user;
  try {
    user = await requirePermission("reports:export");
  } catch (e) {
    return text(e instanceof ForbiddenError && e.message !== "Not authenticated" ? 403 : 401, "Unauthorized");
  }

  if (throttled(user.id)) return text(429, "Too many exports; try again in a minute.");

  const sp = new URL(request.url).searchParams;
  const format = sp.get("format") === "print" ? "print" : "csv";

  let def: ReportDefinition;
  let name = "Custom report";
  const idParam = sp.get("id");
  if (idParam) {
    const id = reportIdSchema.safeParse(idParam);
    if (!id.success) return text(400, "Invalid report id");
    const row = await db.savedReport.findUnique({ where: { id: id.data } });
    if (!row) return text(404, "Report not found");
    const parsed = parseDefinition(savedToDefinitionInput(row, lastDaysRange));
    if (!parsed.ok) return text(422, `Saved report is invalid: ${parsed.error}`);
    def = parsed.value;
    name = row.name;
  } else {
    const parsed = definitionFromParams(sp);
    if (!parsed.ok) return text(400, parsed.error);
    def = parsed.value;
  }

  let result;
  try {
    result = await runReport(def, { maxRows: EXPORT_ROW_CAP });
  } catch {
    return text(500, "Report failed to run (it may have timed out). Narrow the date range or filters.");
  }

  await audit(user.id, "report.export", idParam ? { type: "SavedReport", id: idParam } : undefined, {
    format,
    metrics: def.metrics,
    dimensions: def.dimensions,
    from: def.dateRange.from,
    to: def.dateRange.to,
    rows: result.rows.length,
  });

  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (format === "print") {
    return new Response(toPrintHtml(result, name), {
      headers: { ...headers, "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:" },
    });
  }
  const file = `${safeFilename(name)}-${def.dateRange.from}_${def.dateRange.to}.csv`;
  return new Response(toCsv(result), {
    headers: {
      ...headers,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file}"`,
    },
  });
}
