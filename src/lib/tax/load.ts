import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings/store";
import type { TaxRuleRec } from "./engine";
import { getTaxContext, setTaxContext, type TaxContext } from "./state";

const TTL_MS = 30_000;
export const DEFAULT_ORIGIN_STATE = "Karnataka";

function parseOriginState(v: unknown): string {
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    const addr = o.address && typeof o.address === "object" ? (o.address as Record<string, unknown>) : {};
    for (const c of [o.state, o.originState, addr.state]) if (typeof c === "string" && c.trim()) return c.trim().slice(0, 80);
  }
  return DEFAULT_ORIGIN_STATE;
}

export const getOriginState = () => getSetting("store-profile", parseOriginState, DEFAULT_ORIGIN_STATE);

export async function loadTaxRules(): Promise<TaxRuleRec[]> {
  const rows = await db.taxRule.findMany({ orderBy: { position: "asc" } });
  return rows;
}

/** Refreshes the in-process snapshot (30s TTL) used by the synchronous calculateTax(). Await before calling it. */
export async function primeTaxContext(force = false): Promise<TaxContext> {
  const cur = getTaxContext();
  if (!force && cur && Date.now() - cur.loadedAt < TTL_MS) return cur;
  const [rules, originState] = await Promise.all([loadTaxRules(), getOriginState()]);
  const next = { rules, originState, loadedAt: Date.now() };
  setTaxContext(next);
  return next;
}

export function invalidateTaxContext() {
  setTaxContext(null);
}
