// Pure helpers that scope storefront data to the signed-in user (IDOR protection).

/**
 * Which Customer row belongs to this user? Always by userId; by email only when the user's email is verified
 * (otherwise anyone could register someone else's address and read their guest orders).
 */
export function customerLookupWhere(u: { id: string; email: string | null | undefined; emailVerified: boolean }) {
  if (!u.id) throw new Error("userId required");
  const or: Array<{ userId: string } | { email: string }> = [{ userId: u.id }];
  if (u.emailVerified && u.email) or.push({ email: u.email.toLowerCase() });
  return { OR: or };
}

/** Order filter that can never match another customer's order, even when an id is guessed. */
export function ownedOrderWhere(customerId: string | null | undefined, orderId?: string) {
  if (!customerId) throw new Error("customerId required");
  return orderId ? { id: orderId, customerId } : { customerId };
}
