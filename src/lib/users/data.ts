import { db } from "@/lib/db";
import { expandPermissions, ROLE_PERMISSIONS } from "@/lib/rbac";
import { customerLookupWhere } from "./customer-scope";

export type RoleView = { id: string; name: string; description: string | null; isSystem: boolean; permissions: string[] };

const roleSelect = {
  id: true,
  name: true,
  description: true,
  isSystem: true,
  permissions: { select: { permission: { select: { key: true } } } },
} as const;

type RoleRow = {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: { permission: { key: string } }[];
};

/** Built-in roles keep their code map and also merge DB rows; custom roles come from the DB only. */
export function toRoleView(r: RoleRow): RoleView {
  const keys = new Set(r.permissions.map((p) => p.permission.key));
  if (r.name in ROLE_PERMISSIONS) expandPermissions(r.name).forEach((k) => keys.add(k));
  return { id: r.id, name: r.name, description: r.description, isSystem: r.isSystem, permissions: [...keys].sort() };
}

export async function listRoleViews(ids?: string[]): Promise<RoleView[]> {
  const rows = await db.role.findMany({ where: ids ? { id: { in: ids } } : undefined, select: roleSelect, orderBy: { name: "asc" } });
  return rows.map(toRoleView);
}

export async function getRoleView(id: string): Promise<RoleView | null> {
  const r = await db.role.findUnique({ where: { id }, select: roleSelect });
  return r ? toRoleView(r) : null;
}

/** Customer row owned by this user (see customer-scope.ts for the verified-email rule). */
export async function getCustomerForUser(u: { id: string; email: string; emailVerifiedAt: Date | null }) {
  const rows = await db.customer.findMany({
    where: customerLookupWhere({ id: u.id, email: u.email, emailVerified: !!u.emailVerifiedAt }),
    take: 2,
  });
  return rows.find((c) => c.userId === u.id) ?? rows.find((c) => c.userId === null) ?? null;
}

const PW_CHANGED_ACTIONS = ["account.password_changed", "auth.password_reset", "auth.password_changed", "user.password_reset"];

/** True when an admin issued a temporary password that the user has not replaced yet. */
export async function hasPendingTempPassword(userId: string): Promise<boolean> {
  const issued = await db.auditLog.findFirst({
    where: { entityType: "User", entityId: userId, action: "user.temp_password_issued" },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (!issued) return false;
  const changed = await db.auditLog.findFirst({
    where: {
      createdAt: { gt: issued.createdAt },
      action: { in: PW_CHANGED_ACTIONS },
      OR: [{ userId }, { entityType: "User", entityId: userId }],
    },
    select: { id: true },
  });
  return !changed;
}

export async function recentSecurityEvents(userId: string, take = 10) {
  return db.auditLog.findMany({
    where: {
      OR: [
        { userId, action: { startsWith: "auth." } },
        { userId, action: { startsWith: "account." } },
        { entityType: "User", entityId: userId, action: { in: ["user.password_reset_sent", "user.force_signout", "user.temp_password_issued"] } },
      ],
    },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, action: true, createdAt: true },
  });
}

const EVENT_LABELS: Record<string, string> = {
  "auth.login_failed": "Failed sign-in attempt",
  "auth.login": "Signed in",
  "auth.login_success": "Signed in",
  "account.password_changed": "Password changed",
  "account.email_changed": "Email changed",
  "account.avatar_changed": "Profile photo updated",
  "account.avatar_removed": "Profile photo removed",
  "account.social_disconnected": "Social account disconnected",
  "auth.social_linked": "Social account connected",
  "auth.password_reset": "Password reset",
  "user.password_reset_sent": "Password reset code sent by an administrator",
  "user.force_signout": "Signed out of all devices by an administrator",
  "user.temp_password_issued": "Temporary password issued by an administrator",
};
export const eventLabel = (action: string) => EVENT_LABELS[action] ?? action.replace(/[._]/g, " ");

export async function linkedAccounts(userId: string) {
  return db.authAccount.findMany({
    where: { userId },
    select: { id: true, provider: true, email: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
}
