import { Suspense } from "react";
import { Card, CardBody, PageHeader } from "@/components/ui";
import { getEffectivePermissions } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/guard";
import { PERMISSION_GROUPS, PERMISSION_LABELS } from "@/lib/users/permission-groups";
import { checkRolePermissionGrant } from "@/lib/users/guards";
import { RoleForm } from "../role-form";

async function NewRole() {
  const me = await requirePermission("users:manage");
  const eff = await getEffectivePermissions(me.id);
  const groups = PERMISSION_GROUPS.map((g) => ({
    id: g.id,
    label: g.label,
    keys: g.keys.map((key) => ({ key, label: PERMISSION_LABELS[key] ?? key, grantable: checkRolePermissionGrant(eff, [key]).ok })),
  }));
  return (
    <div className="max-w-3xl">
      <PageHeader title="New role" description="You can only grant permissions you hold yourself; sensitive ones need a super admin." />
      <Card><CardBody><RoleForm name="" description="" selected={[]} groups={groups} /></CardBody></Card>
    </div>
  );
}

export default function NewRolePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
      <NewRole />
    </Suspense>
  );
}
