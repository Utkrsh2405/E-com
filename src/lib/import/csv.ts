// Hand-written RFC 4180 CSV parser/serializer (no dependency). Pure.

export const MAX_ROWS = 20_000;

export type ParsedCsv = { rows: string[][]; delimiter: string; truncated: boolean };

/** Picks ',' ';' or TAB by counting unquoted occurrences in the first line. */
export function detectDelimiter(text: string): string {
  let inQ = false;
  const counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0 };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') inQ = !inQ;
    else if (!inQ) {
      if (c === "\n" || c === "\r") break;
      if (c in counts) counts[c]++;
    }
  }
  let best = ",";
  for (const d of [";", "\t"]) if (counts[d] > counts[best]) best = d;
  return best;
}

/**
 * Parses CSV: quoted fields, embedded delimiters/newlines, "" escapes, CRLF/LF/CR, UTF-8 BOM.
 * Fully blank lines are skipped. Stops after `maxRows` rows (truncated=true). An unterminated quote
 * consumes the rest of the input as a single field (reported via `unterminatedQuote`).
 */
export function parseCsv(input: string, opts: { delimiter?: string; maxRows?: number } = {}): ParsedCsv & { unterminatedQuote: boolean } {
  let text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const delimiter = opts.delimiter ?? detectDelimiter(text);
  const maxRows = opts.maxRows ?? MAX_ROWS + 1; // +1 for header
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQ = false;
  let quoted = false;
  let truncated = false;
  let i = 0;
  const n = text.length;
  const endField = () => {
    row.push(field);
    field = "";
    quoted = false;
  };
  const endRow = () => {
    endField();
    if (!(row.length === 1 && row[0] === "" )) rows.push(row);
    row = [];
  };
  while (i < n) {
    if (rows.length >= maxRows) {
      truncated = true;
      break;
    }
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQ = false;
        i++;
        continue;
      }
      field += c;
      i++;
      continue;
    }
    if (c === '"' && field === "" && !quoted) {
      inQ = true;
      quoted = true;
      i++;
    } else if (c === delimiter) {
      endField();
      i++;
    } else if (c === "\r") {
      endRow();
      i += text[i + 1] === "\n" ? 2 : 1;
    } else if (c === "\n") {
      endRow();
      i++;
    } else {
      field += c;
      i++;
    }
  }
  const unterminatedQuote = inQ;
  if (!truncated && (field !== "" || row.length > 0 || quoted)) endRow();
  text = "";
  return { rows, delimiter, truncated, unterminatedQuote };
}

/** Neutralizes spreadsheet formula injection: cells that start with = + - @ TAB CR get a leading apostrophe. */
export function neutralizeFormula(s: string): string {
  if (!s) return s;
  if (/^[=+\-@\t\r]/.test(s)) {
    // Plain numbers like -5 or +91.5 are harmless and common in data; keep them numeric.
    if (/^[-+]?\d+(\.\d+)?$/.test(s)) return s;
    return "'" + s;
  }
  return s;
}

export type CsvValue = string | number | boolean | Date | null | undefined;

export function csvCell(v: CsvValue): string {
  let s: string;
  if (v == null) s = "";
  else if (v instanceof Date) s = v.toISOString();
  else if (typeof v === "number" || typeof v === "boolean") s = String(v);
  else s = neutralizeFormula(v);
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function csvLine(values: CsvValue[]): string {
  return values.map(csvCell).join(",") + "\r\n";
}

/** Whole-file serializer (BOM so Excel detects UTF-8). */
export function stringifyCsv(rows: CsvValue[][], opts: { bom?: boolean } = {}): string {
  return (opts.bom === false ? "" : "﻿") + rows.map(csvLine).join("");
}

/** Safe Content-Disposition filename (ASCII, no path chars). */
export function safeFilename(name: string): string {
  return name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+/, "").slice(0, 80) || "export.csv";
}
