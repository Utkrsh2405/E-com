// Pure value formatters. Chart props carry a ValueKind string (functions cannot cross the server/client boundary).
export type ValueKind = "inr" | "inrCompact" | "int" | "intCompact" | "pct" | "num";

const intFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const inrFmt = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inrFmt2 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

function trim(n: number, digits: number): string {
  return n.toFixed(digits).replace(/\.0+$/, "").replace(/(\.\d*[1-9])0+$/, "$1");
}

/** Indian-style compact number: 1.2K, 3.4L (lakh), 5.6Cr (crore). */
export function compactIndian(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (a >= 1e7) return `${sign}${trim(a / 1e7, a >= 1e8 ? 0 : 1)}Cr`;
  if (a >= 1e5) return `${sign}${trim(a / 1e5, a >= 1e6 ? 0 : 1)}L`;
  if (a >= 1e3) return `${sign}${trim(a / 1e3, a >= 1e4 ? 0 : 1)}K`;
  return `${sign}${trim(a, a < 10 && a % 1 !== 0 ? 1 : 0)}`;
}

/** Money is stored in paise. Full: "₹1,23,456". Compact: "₹1.2L". Amounts under ₹100 keep paise. */
export function formatInrPaise(paise: number, compact = false): string {
  if (!Number.isFinite(paise)) return "₹0";
  const rupees = paise / 100;
  if (compact) return `${rupees < 0 ? "-" : ""}₹${compactIndian(Math.abs(rupees))}`;
  return Math.abs(rupees) < 100 && rupees % 1 !== 0 ? inrFmt2.format(rupees) : inrFmt.format(rupees);
}

export function formatInt(n: number, compact = false): string {
  if (!Number.isFinite(n)) return "0";
  return compact ? compactIndian(n) : intFmt.format(n);
}

/** Ratio -> percent string (0.1234 -> "12.3%"). */
export function formatPercent(ratio: number, digits = 1): string {
  if (!Number.isFinite(ratio)) return "0%";
  return `${trim(ratio * 100, digits)}%`;
}

/** Signed delta (0.1 -> "+10%"). null -> "n/a". */
export function formatDelta(ratio: number | null, digits = 1): string {
  if (ratio === null || !Number.isFinite(ratio)) return "n/a";
  const s = trim(Math.abs(ratio) * 100, digits);
  return `${ratio > 0 ? "+" : ratio < 0 ? "-" : ""}${s}%`;
}

export function formatValue(kind: ValueKind, v: number): string {
  switch (kind) {
    case "inr":
      return formatInrPaise(v, false);
    case "inrCompact":
      return formatInrPaise(v, true);
    case "int":
      return formatInt(v, false);
    case "intCompact":
      return formatInt(v, true);
    case "pct":
      return formatPercent(v);
    default:
      return trim(v, 2);
  }
}

/** Axis-tick variant: always compact for money/ints so labels stay short. */
export function formatAxis(kind: ValueKind, v: number): string {
  if (kind === "inr" || kind === "inrCompact") return formatInrPaise(v, true);
  if (kind === "int" || kind === "intCompact") return formatInt(v, true);
  if (kind === "pct") return formatPercent(v, 0);
  return trim(v, 2);
}
