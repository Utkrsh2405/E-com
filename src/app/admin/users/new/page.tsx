import { Suspense } from "react";
import { Card, CardBody, PageHeader } from "@/components/ui";
import { getEffectivePermissions } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/guard";
import { listRoleViews } from "@/lib/users/data";
import { checkRoleAssignment } from "@/lib/users/guards";
import { InviteForm } from "./invite-form";

async function Invite() {
  const me = await requirePermission("users:manage");
  const eff = await getEffectivePermissions(me.id);
  // Only offer roles this admin is allowed to hand out (the server re-checks on submit).
  const roles = (await listRoleViews()).filter((r) => checkRoleAssignment(eff, r).ok);
  const def = roles.find((r) => r.name === "SUPPORT") ?? roles[0];
  return (
    <div className="max-w-2xl">
      <PageHeader title="Invite user" description="Create a staff or customer account and choose how they get access." />
      <Card>
        <CardBody>
          {def ? <InviteForm roles={roles.map(({ id, name, description }) => ({ id, name, description }))} defaultRoleId={def.id} /> : <p className="text-sm text-muted">No assignable roles.</p>}
        </CardBody>
      </Card>
    </div>
  );
}

export default function NewUserPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
      <Invite />
    </Suspense>
  );
}
