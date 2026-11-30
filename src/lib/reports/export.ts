import { buildChartSvg } from "./chart";
import { METRICS } from "./catalog";
import { csvCell, escapeHtml, formatValue } from "./format";
import type { ReportResult } from "./run";

/** CSV with a UTF-8 BOM (Excel). Money columns are exported in rupees (paise / 100) as plain numbers. */
export function toCsv(result: ReportResult): string {
  const header = result.columns.map((c) => csvCell(c.format === "money" ? `${c.label} (INR)` : c.label));
  const lines = [header.join(",")];
  for (const r of result.rows) {
    lines.push(
      result.columns
        .map((c) => {
          const v = r[c.key];
          return csvCell(c.format === "money" && typeof v === "number" ? (v / 100).toFixed(2) : v);
        })
        .join(","),
    );
  }
  return `﻿${lines.join("\r\n")}\r\n`;
}

/** Standalone, print-friendly HTML document (use the browser's Print > Save as PDF). No scripts needed. */
export function toPrintHtml(result: ReportResult, name: string): string {
  const d = result.definition;
  const chartMetric = d.metrics[0];
  const svg = buildChartSvg(result, chartMetric);
  const head = result.columns.map((c) => `<th class="${c.kind === "metric" ? "r" : ""}">${escapeHtml(c.label)}</th>`).join("");
  const body = result.rows
    .map(
      (r) =>
        `<tr>${result.columns
          .map((c) => `<td class="${c.kind === "metric" ? "r" : ""}">${escapeHtml(formatValue(c.format, r[c.key]))}</td>`)
          .join("")}</tr>`,
    )
    .join("");
  const f = d.filters;
  const filters = [
    f.excludeCancelled ? "excluding cancelled orders" : "including cancelled orders",
    f.paymentMethods.length ? `payment: ${f.paymentMethods.join(", ")}` : "",
    f.collectionSlugs.length ? `collections: ${f.collectionSlugs.join(", ")}` : "",
    f.utmSources.length ? `utm sources: ${f.utmSources.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("; ");
  const notes = d.metrics.map((m) => `${METRICS[m].label}: ${METRICS[m].description}`).join(" ");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escapeHtml(name)}</title>
<style>
body{font:13px/1.4 system-ui,sans-serif;color:#111;margin:24px auto;max-width:900px;padding:0 16px}
h1{font-size:20px;margin:0 0 4px}.m{color:#555;margin:0 0 12px}
table{border-collapse:collapse;width:100%;margin-top:12px}th,td{border-bottom:1px solid #ddd;padding:4px 6px;text-align:left}
th{border-bottom:2px solid #999}.r{text-align:right;font-variant-numeric:tabular-nums}
.note{color:#666;font-size:11px;margin-top:12px}button{margin-bottom:12px;padding:4px 12px}
@media print{button{display:none}body{margin:0}}
</style></head><body>
<button type="button" onclick="window.print()">Print / Save as PDF</button>
<h1>${escapeHtml(name)}</h1>
<p class="m">${escapeHtml(d.dateRange.from)} to ${escapeHtml(d.dateRange.to)} (UTC)${filters ? `; ${escapeHtml(filters)}` : ""}.
Generated ${escapeHtml(result.generatedAt.replace("T", " ").slice(0, 16))} UTC.</p>
${svg ?? ""}
<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
${result.truncated ? `<p class="note">Showing the first ${result.rows.length} rows; more rows matched.</p>` : ""}
<p class="note">${escapeHtml(notes)}</p>
</body></html>`;
}
