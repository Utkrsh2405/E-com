import type { ValueFormat } from "./catalog";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const int = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export function formatValue(format: ValueFormat, v: string | number): string {
  if (typeof v === "string") return v;
  if (format === "money") return inr.format(v / 100);
  if (format === "int") return int.format(v);
  if (format === "percent") return `${v.toFixed(1)}%`;
  if (format === "decimal") return v.toFixed(2);
  return String(v);
}

/** CSV-injection neutralisation: cells starting with = + - @ TAB or CR are prefixed with a single quote. */
export function neutralizeCell(s: string): string {
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function csvCell(v: string | number): string {
  const s = typeof v === "number" ? String(Number.isFinite(v) ? v : 0) : neutralizeCell(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

/** Safe ASCII filename stem for Content-Disposition. */
export function safeFilename(stem: string): string {
  return stem.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 80) || "report";
}
