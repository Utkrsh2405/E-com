import { Prisma } from "@/generated/prisma/client";
import { buildHeatmap, type HeatmapData, type HeatRow } from "./aggregate";
import type { ReportContext } from "./range";
import { LOCAL_TS, PAID, inRange, num, runSql } from "./sql";
import { WEEKDAYS } from "./time";
import type { TableData } from "./types";

/** "Total orders by time": paid orders by weekday x hour of day (IST) over the selected range. */
export async function loadHeatmap(ctx: ReportContext): Promise<HeatmapData> {
  const rows = await runSql<{ dow: unknown; hour: unknown; orders: unknown; revenue: unknown }>(Prisma.sql`
    SELECT EXTRACT(ISODOW FROM ${LOCAL_TS})::int AS dow, EXTRACT(HOUR FROM ${LOCAL_TS})::int AS hour,
           COUNT(*)::int AS orders, COALESCE(SUM(o."totalPaise"), 0)::float8 AS revenue
    FROM "Order" o
    WHERE ${PAID} AND ${inRange(ctx.current.start, ctx.current.end)}
    GROUP BY 1, 2 LIMIT 400`);
  // ISODOW: 1 = Monday .. 7 = Sunday -> 0..6
  const mapped: HeatRow[] = rows.map((r) => ({ dow: num(r.dow) - 1, hour: num(r.hour), orders: num(r.orders), revenue: num(r.revenue) }));
  return buildHeatmap(mapped);
}

export function heatmapTable(d: HeatmapData): TableData {
  const rows: TableData["rows"] = [];
  for (let day = 0; day < 7; day++) for (let h = 0; h < 24; h++) rows.push([WEEKDAYS[day], h, d.orders[day][h], d.revenue[day][h] / 100]);
  return { headers: ["Weekday", "Hour (IST)", "Orders", "Revenue (INR)"], rows };
}
