import type { ReactNode } from "react";
import { Badge, type BadgeTone } from "./Badge";
import { cn } from "./cn";

const STATUS_TONES: Record<string, BadgeTone> = {
  PENDING: "warning",
  PAID: "info",
  FULFILLED: "success",
  CANCELLED: "neutral",
  REFUNDED: "danger",
  CAPTURED: "success",
  FAILED: "danger",
  CREATED: "neutral",
  DELIVERED: "success",
  SHIPPED: "info",
};

/** "OUT_FOR_DELIVERY" -> "Out for delivery". */
export function statusLabel(status: string): string {
  const s = status.replace(/_/g, " ").trim().toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Colored badge for order / payment / shipment status strings. */
export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge tone={STATUS_TONES[status.toUpperCase()] ?? "neutral"}>
      <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {statusLabel(status)}
    </Badge>
  );
}

/** Small label/value row for detail cards. */
export function KeyValue({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-4 py-2 text-sm", className)}>
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 text-right text-text">{children}</dd>
    </div>
  );
}
