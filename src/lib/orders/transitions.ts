export const ORDER_STATUSES = ["PENDING", "PAID", "FULFILLED", "CANCELLED", "REFUNDED"] as const;
export type OrderStatusValue = (typeof ORDER_STATUSES)[number];

/**
 * Manual status changes only. CANCELLED goes through cancel+restock, REFUNDED through the refund action
 * (they have side effects), so neither is a manual target.
 */
export function allowedManualTransitions(
  status: string,
  paymentMethod: string | null,
  hasCapturedPayment = false,
): OrderStatusValue[] {
  switch (status) {
    case "PENDING":
      // Online-payment orders may only be marked PAID when a captured payment exists (never on trust).
      if (paymentMethod === "cod") return ["PAID", "FULFILLED"];
      return hasCapturedPayment ? ["PAID"] : [];
    case "PAID":
      return ["FULFILLED"];
    default:
      return [];
  }
}

export const canCancel = (status: string) => status === "PENDING" || status === "PAID";
export const canRefund = (status: string) => status === "PAID" || status === "FULFILLED";
export const canShip = (status: string, paymentMethod: string | null) =>
  status === "PAID" || (status === "PENDING" && paymentMethod === "cod");
