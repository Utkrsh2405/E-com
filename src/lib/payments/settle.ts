export type RestockItem = { variantId: string; quantity: number };

/** Pure: merge order items into one positive stock increment per variant (sorted by variantId). */
export function aggregateRestock(items: readonly RestockItem[]): RestockItem[] {
  const m = new Map<string, number>();
  for (const it of items) {
    if (!Number.isInteger(it.quantity) || it.quantity <= 0) continue;
    m.set(it.variantId, (m.get(it.variantId) ?? 0) + it.quantity);
  }
  // Sorted by variantId so every transaction locks stock rows in the same order (no deadlocks).
  return [...m]
    .map(([variantId, quantity]) => ({ variantId, quantity }))
    .sort((a, b) => (a.variantId < b.variantId ? -1 : a.variantId > b.variantId ? 1 : 0));
}
