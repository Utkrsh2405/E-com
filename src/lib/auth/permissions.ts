import { db } from "@/lib/db";
import { mergeRolePermissions, type RoleInput } from "./permissions-core";

const roleSel = { name: true, permissions: { select: { permission: { select: { key: true } } } } } as const;
type RoleRow = { name: string; permissions: { permission: { key: string } }[] };
const toInput = (r: RoleRow): RoleInput => ({ name: r.name, dbPermissions: r.permissions.map((p) => p.permission.key) });

/** Union of the primary role and all extra roles (built-ins from code + DB, custom from DB only). */
export async function getEffectivePermissions(userId: string): Promise<{ roles: string[]; permissions: string[] }> {
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { role: { select: roleSel }, extraRoles: { select: { role: { select: roleSel } } } },
  });
  if (!u) return { roles: [], permissions: [] };
  return mergeRolePermissions([toInput(u.role), ...u.extraRoles.map((e) => toInput(e.role))]);
}
