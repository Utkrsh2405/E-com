import { auth } from "@/auth";
import { db } from "@/lib/db";
import type { PermissionKey } from "@/lib/rbac";

export class ForbiddenError extends Error {
  constructor(msg = "Forbidden") {
    super(msg);
  }
}

/** Call at the top of every admin Server Action / Route Handler. Returns the session user. */
export async function requirePermission(permission: PermissionKey) {
  const session = await auth();
  if (!session?.user) throw new ForbiddenError("Not authenticated");
  if (!session.user.permissions.includes(permission)) throw new ForbiddenError(`Missing ${permission}`);
  return session.user;
}

export async function audit(
  userId: string | null,
  action: string,
  entity?: { type: string; id: string },
  metadata?: Record<string, unknown>,
) {
  // Never put secrets in metadata (log which key changed, not its value).
  await db.auditLog.create({
    data: {
      userId,
      action,
      entityType: entity?.type,
      entityId: entity?.id,
      metadata: metadata as object | undefined,
    },
  });
}
