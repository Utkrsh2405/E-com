import { ForbiddenError, requirePermission } from "@/lib/guard";
import type { PermissionKey } from "@/lib/rbac";

/** Passes when the session has ANY of the permissions (first match wins); rethrows the last ForbiddenError otherwise. */
export async function requireAny(...perms: PermissionKey[]) {
  let last: unknown = new ForbiddenError();
  for (const p of perms) {
    try {
      return await requirePermission(p);
    } catch (e) {
      if (!(e instanceof ForbiddenError)) throw e;
      last = e;
    }
  }
  throw last;
}
