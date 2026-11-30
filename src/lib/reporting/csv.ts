// CSV with formula-injection neutralisation (cells starting with = + - @ TAB CR get a leading quote).
export function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  const raw = typeof v === "number" ? String(Number.isFinite(v) ? v : 0) : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw;
}

export function toCsv(headers: readonly string[], rows: readonly (readonly (string | number | null)[])[]): string {
  return [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\r\n") + "\r\n";
}
