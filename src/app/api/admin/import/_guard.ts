import { NextResponse } from "next/server";
import { ForbiddenError, requirePermission } from "@/lib/guard";
import type { PermissionKey } from "@/lib/rbac";

/** Shared by the import/export route handlers: returns the user or a ready 401/403 response. */
export async function guard(...perms: PermissionKey[]) {
  let lastErr: unknown;
  for (const p of perms) {
    try {
      return { user: await requirePermission(p) } as const;
    } catch (e) {
      lastErr = e;
      if (!(e instanceof ForbiddenError)) throw e;
    }
  }
  const msg = lastErr instanceof ForbiddenError ? lastErr.message : "Forbidden";
  return { res: NextResponse.json({ error: msg }, { status: msg === "Not authenticated" ? 401 : 403 }) } as const;
}
