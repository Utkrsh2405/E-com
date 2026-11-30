/** Deterministic, non-reversible placeholder identity for a customer id (keeps the unique email constraint satisfied). */
export function anonymizedIdentity(customerId: string) {
  const short = customerId.replace(/[^a-z0-9]/gi, "").slice(-12).toLowerCase() || "unknown";
  return { email: `anonymized-${short}@anonymized.invalid`, name: "Anonymized customer" };
}

/** Order.shippingAddress with every personal field removed; only coarse geography survives for reporting/tax. */
export function scrubShippingAddress(addr: unknown): { name: string; country: string | null; state: string | null } | null {
  if (!addr || typeof addr !== "object") return null;
  const a = addr as Record<string, unknown>;
  return {
    name: "Anonymized",
    country: typeof a.country === "string" ? a.country.slice(0, 2).toUpperCase() : null,
    state: typeof a.state === "string" ? a.state.slice(0, 60) : null,
  };
}

export const ANONYMIZE_CONFIRM_WORD = "ANONYMIZE";
export const isAnonymizeConfirmed = (typed: unknown) => typeof typed === "string" && typed.trim() === ANONYMIZE_CONFIRM_WORD;

/** Drops customer/address/notes snapshots kept inside a draft order's utm.draft.input (PII), keeping line data. */
export function scrubDraftMeta(utm: unknown): Record<string, unknown> | null {
  if (!utm || typeof utm !== "object") return null;
  const u = { ...(utm as Record<string, unknown>) };
  const d = u.draft;
  if (d && typeof d === "object") {
    const draft = { ...(d as Record<string, unknown>) };
    const input = draft.input;
    if (input && typeof input === "object") {
      const rest = { ...(input as Record<string, unknown>) };
      for (const k of ["customer", "address", "notes"]) delete rest[k];
      draft.input = rest;
    }
    u.draft = draft;
  }
  return u;
}
