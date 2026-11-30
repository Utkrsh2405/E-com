import { createHash } from "node:crypto";

export function sha256Hex(v: string): string {
  return createHash("sha256").update(v).digest("hex");
}

/** sha256 of lowercase-trimmed value; undefined when empty. */
export function hashNormalized(v: string | null | undefined): string | undefined {
  const n = v?.trim().toLowerCase();
  return n ? sha256Hex(n) : undefined;
}

export const hashEmail = hashNormalized;

/** Digits only, with country code (10-digit Indian numbers get 91). */
export function hashPhone(v: string | null | undefined, defaultCountryCode = "91"): string | undefined {
  let d = (v ?? "").replace(/\D/g, "");
  if (!d) return undefined;
  // Trunk prefix: 0XXXXXXXXXX (11 digits) -> national number.
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) d = defaultCountryCode + d;
  return sha256Hex(d);
}
