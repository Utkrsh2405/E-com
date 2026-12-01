import { MAX_QTY } from "./adjust";

export type StockCsvRow = { line: number; sku: string; qty: number };
export type StockCsvResult = { rows: StockCsvRow[]; errors: { line: number; message: string }[]; duplicates: string[] };

export const MAX_CSV_ROWS = 2000;

/** Parse pasted 'sku,qty' lines (comma, semicolon or tab separated; optional header). Last occurrence of a SKU wins. */
export function parseStockCsv(text: string): StockCsvResult {
  const rows = new Map<string, StockCsvRow>();
  const errors: StockCsvResult["errors"] = [];
  const duplicates: string[] = [];
  const lines = text.slice(0, 500_000).split(/\r?\n/);
  let n = 0;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw) continue;
    const parts = raw.split(/[,;\t]/).map((p) => p.trim().replace(/^"|"$/g, "").trim());
    if (i === 0 && /^sku$/i.test(parts[0] ?? "") ) continue; // header
    if (++n > MAX_CSV_ROWS) {
      errors.push({ line: i + 1, message: `Only the first ${MAX_CSV_ROWS} rows are processed` });
      break;
    }
    if (parts.length < 2 || !parts[0]) {
      errors.push({ line: i + 1, message: "Expected 'sku,qty'" });
      continue;
    }
    if (parts[0].length > 120) {
      errors.push({ line: i + 1, message: "SKU too long" });
      continue;
    }
    if (!/^-?\d+$/.test(parts[1])) {
      errors.push({ line: i + 1, message: `Quantity "${parts[1].slice(0, 20)}" is not a whole number` });
      continue;
    }
    const qty = Number(parts[1]);
    if (Math.abs(qty) > MAX_QTY) {
      errors.push({ line: i + 1, message: "Quantity is too large" });
      continue;
    }
    const key = parts[0].toLowerCase();
    if (rows.has(key)) duplicates.push(parts[0]);
    rows.set(key, { line: i + 1, sku: parts[0], qty });
  }
  return { rows: [...rows.values()], errors, duplicates };
}

/** Neutralise spreadsheet formula injection in exported cells. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
