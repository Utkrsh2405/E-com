import { auth } from "@/auth";
import { db } from "@/lib/db";

export type SessionCustomer = { customerId: string; userId: string; email: string; name: string | null };

/**
 * The signed-in shopper's Customer row (runtime data: call under Suspense / in an action).
 * Matched by userId, then by exact lower-cased email. A row is created on demand when `create` is set.
 * Never links an existing guest row to a user here; that stays the accounts workflow's job.
 */
export async function getSessionCustomer(create = false): Promise<SessionCustomer | null> {
  const session = await auth();
  const u = session?.user as { id?: string; email?: string | null; name?: string | null } | undefined;
  if (!u?.id) return null;
  const email = u.email?.trim().toLowerCase() ?? "";
  try {
    const found = await db.customer.findFirst({
      where: { OR: [{ userId: u.id }, ...(email ? [{ email }] : [])] },
      select: { id: true, email: true, name: true },
    });
    if (found) return { customerId: found.id, userId: u.id, email: found.email, name: found.name };
    if (!create || !email) return null;
    const made = await db.customer.create({ data: { userId: u.id, email, name: u.name ?? null }, select: { id: true } });
    return { customerId: made.id, userId: u.id, email, name: u.name ?? null };
  } catch {
    return null;
  }
}
