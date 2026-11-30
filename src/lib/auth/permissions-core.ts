// Pure permission merging (no db imports).
import { ROLE_PERMISSIONS, PERMISSIONS, expandPermissions } from "@/lib/rbac";

export type RoleInput = { name: string; dbPermissions: string[] };
const VALID = new Set<string>(PERMISSIONS);

/**
 * Union of permissions across roles. Built-in roles keep the code map and also merge DB rows;
 * custom roles take permissions only from the DB. Unknown permission keys are dropped.
 */
export function mergeRolePermissions(roles: RoleInput[]): { roles: string[]; permissions: string[] } {
  const names = new Set<string>();
  const perms = new Set<string>();
  for (const r of roles) {
    names.add(r.name);
    if (r.name in ROLE_PERMISSIONS) for (const p of expandPermissions(r.name)) perms.add(p);
    for (const p of r.dbPermissions) if (VALID.has(p)) perms.add(p);
  }
  return { roles: [...names].sort(), permissions: [...perms].sort() };
}

export function isStaffRoles(roles: string[]): boolean {
  return roles.some((r) => r !== "CUSTOMER");
}
