// Minimal RFC 4180 CSV parser/serializer for price lists. Pure; bounded; spreadsheet-formula safe on output.

export const CSV_MAX_BYTES = 2_000_000;
export const CSV_MAX_ROWS = 20_000;

export class CsvError extends Error {}

export function parseCsv(input: string): string[][] {
  if (input.length > CSV_MAX_BYTES) throw new CsvError("CSV is too large (max 2 MB)");
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  let i = 0;
  const endCell = () => {
    row.push(cell);
    cell = "";
  };
  const endRow = () => {
    endCell();
    if (!(row.length === 1 && row[0] === "")) rows.push(row); // skip blank lines
    row = [];
    if (rows.length > CSV_MAX_ROWS + 1) throw new CsvError(`Too many rows (max ${CSV_MAX_ROWS})`);
  };
  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") inQuotes = true;
    else if (ch === ",") endCell();
    else if (ch === "\n") endRow();
    else if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      endRow();
    } else cell += ch;
    i++;
  }
  if (inQuotes) throw new CsvError("Unterminated quoted field");
  if (cell !== "" || row.length) endRow();
  return rows;
}

/** Neutralise spreadsheet formula injection (=, +, -, @, tab, CR at the start of a text cell). */
export function safeCell(v: string): string {
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}
/** Reverse of safeCell for SKUs coming back in via import. */
export function unsafeCell(v: string): string {
  return /^'[=+\-@\t\r]/.test(v) ? v.slice(1) : v;
}

export function toCsv(rows: (string | number | null | undefined)[][], textColumns: number[] = []): string {
  return (
    rows
      .map((r) =>
        r
          .map((v, ci) => {
            let s = v === null || v === undefined ? "" : String(v);
            if (textColumns.includes(ci)) s = safeCell(s);
            return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(","),
      )
      .join("\r\n") + "\r\n"
  );
}
