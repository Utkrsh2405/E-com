import { ForbiddenError, audit, requirePermission } from "@/lib/guard";
import { clientIp, limitBy } from "@/lib/rate-limit";
import { getWidget, isWidgetId, widgetTable } from "@/lib/reporting";
import { buildContext, paramsFromSearch } from "@/lib/reporting/range";
import { toCsv } from "@/lib/reporting/csv";
import { WIDGETS } from "@/lib/reporting";

export async function GET(request: Request) {
  let user: Awaited<ReturnType<typeof requirePermission>>;
  try {
    user = await requirePermission("reports:export");
  } catch (e) {
    const forbidden = e instanceof ForbiddenError && e.message !== "Not authenticated";
    return new Response(forbidden ? "Forbidden" : "Unauthorized", { status: forbidden ? 403 : 401 });
  }
  if (!(await limitBy("rpt-export", `${user.id}:${clientIp(request.headers)}`, 30, 60))) {
    return new Response("Too many exports", { status: 429, headers: { "Retry-After": "30" } });
  }

  const url = new URL(request.url);
  const widget = url.searchParams.get("widget") ?? "";
  if (!isWidgetId(widget) || !WIDGETS[widget].table) return new Response("Unknown widget", { status: 400 });

  const sp: Record<string, string> = {};
  for (const k of ["range", "from", "to", "compare", "granularity"]) {
    const v = url.searchParams.get(k);
    if (v) sp[k] = v;
  }
  const ctx = buildContext(paramsFromSearch(sp));

  try {
    const data = await getWidget(widget, ctx);
    const table = widgetTable(widget, data);
    if (!table) return new Response("Not exportable", { status: 400 });
    await audit(user.id, "report.export", { type: "dashboard_widget", id: widget }, { from: ctx.current.from, to: ctx.current.to });
    const name = `${WIDGETS[widget].file}_${ctx.current.from}_${ctx.current.to}.csv`;
    return new Response("﻿" + toCsv(table.headers, table.rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    console.error("[reporting] export failed", e instanceof Error ? e.message : e);
    return new Response("Export failed", { status: 500 });
  }
}
