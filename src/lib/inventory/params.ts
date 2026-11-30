import { z } from "zod";

export const PAGE_SIZES = [25, 50, 100] as const;
export const VIEWS = ["all", "low", "out", "tracked", "untracked", "backorder"] as const;
export type InventoryView = (typeof VIEWS)[number];

export type InventoryParams = { q: string; view: InventoryView; page: number; size: (typeof PAGE_SIZES)[number] };

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const qSchema = z.string().trim().max(100);

/** Never throws. */
export function parseInventoryParams(sp: Raw): InventoryParams {
  const q = qSchema.safeParse(one(sp.q));
  const viewRaw = one(sp.view);
  const sizeN = parseInt(one(sp.size), 10);
  return {
    q: q.success ? q.data : "",
    view: (VIEWS as readonly string[]).includes(viewRaw) ? (viewRaw as InventoryView) : "all",
    page: Math.min(Math.max(parseInt(one(sp.page), 10) || 1, 1), 10_000),
    size: (PAGE_SIZES as readonly number[]).includes(sizeN) ? (sizeN as InventoryParams["size"]) : 50,
  };
}

/** Parse a threshold stored in settings; falls back to 5. */
export function parseLowStock(v: unknown): number {
  const n = v && typeof v === "object" ? Number((v as Record<string, unknown>).lowStock) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= 100_000 ? n : 5;
}
