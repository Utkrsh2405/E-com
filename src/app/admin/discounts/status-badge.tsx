import { Badge, type BadgeTone } from "@/components/ui";
import type { DiscountStatus } from "@/lib/discounts/schema";

const MAP: Record<DiscountStatus, { label: string; tone: BadgeTone }> = {
  active: { label: "Active", tone: "success" },
  scheduled: { label: "Scheduled", tone: "info" },
  expired: { label: "Expired", tone: "neutral" },
  used_up: { label: "Used up", tone: "warning" },
  inactive: { label: "Inactive", tone: "neutral" },
};

export const STATUS_LABELS = MAP;

export function StatusBadge({ status }: { status: DiscountStatus }) {
  const m = MAP[status];
  return <Badge tone={m.tone}>{m.label}</Badge>;
}

export const money = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function valueLabel(d: { type: string; valueBp: number; config?: unknown }) {
  const c = (d.config ?? {}) as { buyQty?: number; getQty?: number; tiers?: unknown[] };
  if (c.tiers?.length) return "Tiered";
  if (d.type === "PERCENTAGE") return `${d.valueBp / 100}% off`;
  if (d.type === "FIXED_AMOUNT") return `${money(d.valueBp)} off`;
  if (d.type === "FREE_SHIPPING") return "Free shipping";
  return `Buy ${c.buyQty ?? "?"} get ${c.getQty ?? "?"}`;
}
