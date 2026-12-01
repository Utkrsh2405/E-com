/** CSV cell escaping with spreadsheet formula-injection protection. Pure. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const csvRow = (cells: unknown[]) => cells.map(csvCell).join(",");

export const PRODUCT_CSV_HEADER = [
  "Handle", "PID", "Title", "Status", "Vendor", "Type", "Tags", "Variant SKU", "Option1 Name", "Option1 Value",
  "Option2 Name", "Option2 Value", "Option3 Name", "Option3 Value", "Price", "Compare At Price", "Cost", "Stock", "Barcode", "Weight (g)",
];
