/** What a customer may do with their own order. Pure, shared by the page and the server action. */
export function canCustomerCancel(status: string, shipmentCount: number): boolean {
  // Paid orders need a refund, which only staff can issue; shipped orders go through returns.
  return status === "PENDING" && shipmentCount === 0;
}

export const ORDER_STEPS = ["Placed", "Confirmed", "Shipped", "Delivered"] as const;

/** Index of the last completed step, or -1 for a cancelled or refunded order (no progress bar). */
export function orderStep(status: string, shipmentStatuses: string[]): number {
  if (status === "CANCELLED" || status === "REFUNDED") return -1;
  if (shipmentStatuses.some((s) => s.toUpperCase() === "DELIVERED")) return 3;
  if (status === "FULFILLED" || shipmentStatuses.length > 0) return 2;
  return status === "PAID" ? 1 : 0;
}
