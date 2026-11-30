import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Alert, Badge, Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { getEffectivePermissions } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { ROLE_PERMISSIONS } from "@/lib/rbac";
import { getRoleView } from "@/lib/users/data";
import { checkRoleAssignment, checkRolePermissionGrant } from "@/lib/users/guards";
import { PERMISSION_GROUPS, PERMISSION_LABELS } from "@/lib/users/permission-groups";
import { DeleteRoleForm, RoleForm } from "../role-form";

async function EditRole({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePermission("users:manage");
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) notFound();
  const role = await getRoleView(id);
  if (!role) notFound();
  const eff = await getEffectivePermissions(me.id);
  const builtIn = role.isSystem || role.name in ROLE_PERMISSIONS;
  const above = !builtIn && !checkRoleAssignment(eff, role).ok;
  const [primary, extra] = await Promise.all([db.user.count({ where: { roleId: id } }), db.userRole.count({ where: { roleId: id } })]);
  const assigned = primary + extra;
  const groups = PERMISSION_GROUPS.map((g) => ({
    id: g.id,
    label: g.label,
    keys: g.keys.map((key) => ({ key, label: PERMISSION_LABELS[key] ?? key, grantable: checkRolePermissionGrant(eff, [key]).ok })),
  }));
  const readOnly = builtIn || above;
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={role.name} description={`${assigned} ${assigned === 1 ? "user" : "users"} assigned`} actions={<Badge tone={builtIn ? "info" : "neutral"}>{builtIn ? "Built-in" : "Custom"}</Badge>} />
      {builtIn && <Alert tone="info">Built-in roles are read-only. Clone this role to create an editable copy.</Alert>}
      {above && <Alert tone="warning">This role grants more than you hold yourself, so you can view but not edit it.</Alert>}
      <Card>
        <CardBody>
          <RoleForm id={role.id} name={role.name} description={role.description ?? ""} selected={role.permissions} groups={groups} readOnly={readOnly} />
        </CardBody>
      </Card>
      {!readOnly && (
        <Card className="border-danger/40">
          <CardHeader title="Delete role" />
          <CardBody>
            <DeleteRoleForm id={role.id} blockedReason={assigned > 0 ? `Assigned to ${assigned} user(s). Reassign them first.` : undefined} />
          </CardBody>
        </Card>
      )}
    </div>
  );
}

export default function EditRolePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading role...</p>}>
      <EditRole params={params} />
    </Suspense>
  );
}
