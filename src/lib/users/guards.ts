// Pure authorization guards for user/role management (no db, no framework imports).
export const SUPER_ADMIN = "SUPER_ADMIN";

/** Only SUPER_ADMIN may hand these out (directly or through a role). */
export const PRIVILEGED_PERMISSIONS: readonly string[] = ["files:edit", "pages:code", "users:manage", "integrations:manage", "api-keys:manage"];

export type Actor = { roles: readonly string[]; permissions: readonly string[] };
export type RoleLike = { name: string; permissions: readonly string[] };
export type Verdict = { ok: true } | { ok: false; reason: string };

const OK: Verdict = { ok: true };
const no = (reason: string): Verdict => ({ ok: false, reason });

export const isSuperAdmin = (a: Pick<Actor, "roles">) => a.roles.includes(SUPER_ADMIN);
export const isSubset = (sub: readonly string[], sup: readonly string[]) => {
  const s = new Set(sup);
  return sub.every((p) => s.has(p));
};
export const hasPrivileged = (perms: readonly string[]) => perms.some((p) => PRIVILEGED_PERMISSIONS.includes(p));

/** May `actor` assign `role` to someone (as primary or extra)? */
export function checkRoleAssignment(actor: Actor, role: RoleLike): Verdict {
  if (isSuperAdmin(actor)) return OK;
  if (role.name === SUPER_ADMIN) return no("Only a super admin can assign the SUPER_ADMIN role.");
  if (hasPrivileged(role.permissions)) return no(`Only a super admin can assign "${role.name}": it contains sensitive permissions.`);
  if (!isSubset(role.permissions, actor.permissions)) return no(`"${role.name}" has permissions you do not hold yourself.`);
  return OK;
}

export function checkRoleSetAssignment(actor: Actor, roles: readonly RoleLike[]): Verdict {
  for (const r of roles) {
    const v = checkRoleAssignment(actor, r);
    if (!v.ok) return v;
  }
  return OK;
}

/** May `actor` modify (edit, deactivate, reset, sign out) an existing user with these effective roles/permissions? */
export function checkCanManageTarget(actor: Actor, target: Actor): Verdict {
  if (isSuperAdmin(actor)) return OK;
  if (isSuperAdmin(target) || hasPrivileged(target.permissions)) return no("Only a super admin can manage this user.");
  if (!isSubset(target.permissions, actor.permissions)) return no("This user holds permissions you do not have.");
  return OK;
}

/** May `actor` put exactly these permissions into a custom role? */
export function checkRolePermissionGrant(actor: Actor, granted: readonly string[]): Verdict {
  if (isSuperAdmin(actor)) return OK;
  if (hasPrivileged(granted)) return no("Only a super admin can grant sensitive permissions (users, integrations, code, files).");
  if (!isSubset(granted, actor.permissions)) return no("You can only grant permissions you hold yourself.");
  return OK;
}

/**
 * Block any change that would leave the store without an active SUPER_ADMIN.
 * `targetStaysActiveSuper` = the target is still active AND still holds SUPER_ADMIN after the change.
 */
export function lastSuperAdminViolation(i: {
  targetIsActiveSuper: boolean;
  targetStaysActiveSuper: boolean;
  otherActiveSuperCount: number;
}): boolean {
  return i.targetIsActiveSuper && !i.targetStaysActiveSuper && i.otherActiveSuperCount < 1;
}

export const ROLE_NAME_RE = /^[A-Za-z][A-Za-z0-9 _-]{2,39}$/;

export function validateRoleName(name: string, reserved: readonly string[]): string | null {
  const n = name.trim();
  if (!ROLE_NAME_RE.test(n)) return "Use 3-40 characters: letters, numbers, spaces, dashes or underscores, starting with a letter.";
  if (reserved.some((r) => r.toLowerCase() === n.toLowerCase())) return "That name is reserved for a built-in role.";
  return null;
}
