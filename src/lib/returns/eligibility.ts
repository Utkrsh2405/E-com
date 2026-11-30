import { parseTimeline } from "@/lib/orders/timeline-core";

// PURE return rules (no DB). Window length comes from StoreSetting 'checkout-config'.returnWindowDays (default 14).

export const DEFAULT_RETURN_WINDOW_DAYS = 14;
export const MAX_RETURN_WINDOW_DAYS = 365;
export const RETURN_REASONS = ["defective", "wrong_item", "not_as_described", "size_fit", "changed_mind", "other"] as const;
export type ReturnReason = (typeof RETURN_REASONS)[number];
export const REASON_LABELS: Record<ReturnReason, string> = {
  defective: "Damaged or defective",
  wrong_item: "Wrong item received",
  not_as_described: "Not as described",
  size_fit: "Size or fit issue",
  changed_mind: "Changed my mind",
  other: "Other",
};
export const RESOLUTIONS = ["refund", "exchange", "store_credit"] as const;
export const OPEN_STATUSES = ["REQUESTED", "APPROVED", "RECEIVED"] as const;

export function parseReturnWindowDays(v: unknown): number {
  if (v && typeof v === "object") {
    const n = (v as Record<string, unknown>).returnWindowDays;
    if (typeof n === "number" && Number.isFinite(n)) return Math.min(MAX_RETURN_WINDOW_DAYS, Math.max(0, Math.floor(n)));
  }
  return DEFAULT_RETURN_WINDOW_DAYS;
}

/** The clock starts when the order was fulfilled (last 'FULFILLED' status entry), else when it was placed. */
export function returnBaseDate(order: { status: string; createdAt: Date; updatedAt: Date; timeline: unknown }): Date {
  if (order.status === "FULFILLED") {
    const hit = parseTimeline(order.timeline).filter((e) => e.type === "status" && /FULFILLED/.test(e.text)).at(-1);
    if (hit) {
      const d = new Date(hit.at);
      if (!Number.isNaN(d.getTime())) return d;
    }
    return order.updatedAt;
  }
  return order.createdAt;
}

export function isWithinReturnWindow(base: Date, windowDays: number, now = new Date()): boolean {
  if (windowDays <= 0) return false;
  return now.getTime() <= base.getTime() + windowDays * 86_400_000;
}

export const RETURNABLE_STATUSES = ["PAID", "FULFILLED"] as const;

export type Eligibility = { ok: true; daysLeft: number } | { ok: false; reason: "status" | "window" | "nothing_left" };

export function checkEligibility(
  order: { status: string; createdAt: Date; updatedAt: Date; timeline: unknown },
  windowDays: number,
  remainingTotal: number,
  now = new Date(),
): Eligibility {
  if (!(RETURNABLE_STATUSES as readonly string[]).includes(order.status)) return { ok: false, reason: "status" };
  const base = returnBaseDate(order);
  if (!isWithinReturnWindow(base, windowDays, now)) return { ok: false, reason: "window" };
  if (remainingTotal <= 0) return { ok: false, reason: "nothing_left" };
  return { ok: true, daysLeft: Math.max(0, Math.ceil((base.getTime() + windowDays * 86_400_000 - now.getTime()) / 86_400_000)) };
}

export type ReturnItem = { orderItemId: string; quantity: number };

export function parseReturnItems(raw: unknown): ReturnItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is ReturnItem => !!x && typeof x.orderItemId === "string" && Number.isInteger(x.quantity) && x.quantity > 0)
    .map((x) => ({ orderItemId: x.orderItemId, quantity: x.quantity }));
}

/** Units of each order item still returnable: ordered minus units in any non-rejected return. */
export function remainingQuantities(
  orderItems: { id: string; quantity: number }[],
  returns: { status: string; items: unknown }[],
): Map<string, number> {
  const used = new Map<string, number>();
  for (const r of returns) {
    if (r.status === "REJECTED") continue;
    for (const it of parseReturnItems(r.items)) used.set(it.orderItemId, (used.get(it.orderItemId) ?? 0) + it.quantity);
  }
  return new Map(orderItems.map((i) => [i.id, Math.max(0, i.quantity - (used.get(i.id) ?? 0))]));
}

export function validateSelection(selection: ReturnItem[], remaining: Map<string, number>): { ok: true; items: ReturnItem[] } | { ok: false; error: string } {
  const merged = new Map<string, number>();
  for (const s of selection) {
    if (!Number.isInteger(s.quantity) || s.quantity <= 0) continue;
    merged.set(s.orderItemId, (merged.get(s.orderItemId) ?? 0) + s.quantity);
  }
  if (merged.size === 0) return { ok: false, error: "Select at least one item to return." };
  for (const [id, q] of merged) {
    const left = remaining.get(id);
    if (left === undefined) return { ok: false, error: "One of the selected items is not part of this order." };
    if (q > left) return { ok: false, error: "You selected more units than are eligible for return." };
  }
  return { ok: true, items: [...merged].map(([orderItemId, quantity]) => ({ orderItemId, quantity })) };
}

/** Value of returned units, reduced pro-rata by the order-level discount so refunds never exceed what was paid. */
export function suggestedRefund(
  items: ReturnItem[],
  orderItems: { id: string; pricePaise: number }[],
  order: { subtotalPaise: number; discountPaise: number },
): number {
  const price = new Map(orderItems.map((i) => [i.id, i.pricePaise]));
  const gross = items.reduce((s, i) => s + (price.get(i.orderItemId) ?? 0) * i.quantity, 0);
  if (order.discountPaise <= 0 || order.subtotalPaise <= 0) return gross;
  const net = Math.floor((gross * Math.max(0, order.subtotalPaise - order.discountPaise)) / order.subtotalPaise);
  return Math.max(0, Math.min(gross, net));
}

export type ReturnStatusName = "REQUESTED" | "APPROVED" | "REJECTED" | "RECEIVED" | "REFUNDED" | "CLOSED";
const NEXT: Record<ReturnStatusName, ReturnStatusName[]> = {
  REQUESTED: ["APPROVED", "REJECTED"],
  APPROVED: ["RECEIVED", "REFUNDED", "CLOSED"],
  RECEIVED: ["REFUNDED", "CLOSED"],
  REFUNDED: ["CLOSED"],
  REJECTED: [],
  CLOSED: [],
};
export const canMove = (from: string, to: ReturnStatusName) => (NEXT[from as ReturnStatusName] ?? []).includes(to);
