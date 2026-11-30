import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/account/Avatar";
import { SecurityEvents } from "@/components/account/SecurityEvents";
import { Badge, Card, CardBody, CardHeader, PageHeader } from "@/components/ui";
import { getEffectivePermissions } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { hasPendingTempPassword, listRoleViews, recentSecurityEvents } from "@/lib/users/data";
import { checkCanManageTarget, checkRoleAssignment, SUPER_ADMIN } from "@/lib/users/guards";
import { DeleteUserForm, UnlinkButton, UserActionButton, UserDetailsForm, UserRolesForm } from "./forms";

const LABEL: Record<string, string> = { google: "Google", facebook: "Meta (Facebook)" };

async function EditUser({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePermission("users:manage");
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) notFound();
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true, email: true, name: true, image: true, isActive: true, lastLoginAt: true, createdAt: true,
      emailVerifiedAt: true, passwordHash: true, passwordChangedAt: true,
      role: { select: { id: true, name: true } },
      extraRoles: { select: { roleId: true } },
      accounts: { select: { id: true, provider: true, email: true, createdAt: true } },
    },
  });
  if (!user) notFound();
  const [actor, target, roles, events, temp] = await Promise.all([
    getEffectivePermissions(me.id),
    getEffectivePermissions(user.id),
    listRoleViews(),
    recentSecurityEvents(user.id, 8),
    hasPendingTempPassword(user.id),
  ]);
  const verdict = checkCanManageTarget(actor, target);
  const isSelf = user.id === me.id;
  const canManage = verdict.ok;

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={user.name || user.email}
        description={user.email}
        actions={<Badge tone={user.isActive ? "success" : "neutral"}>{user.isActive ? "Active" : "Inactive"}</Badge>}
      />
      <Card>
        <CardBody className="flex flex-wrap items-center gap-4">
          <Avatar name={user.name} email={user.email} image={user.image} size="lg" />
          <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-muted">Roles</dt><dd>{target.roles.join(", ")}</dd></div>
            <div><dt className="text-xs text-muted">Last login</dt><dd>{user.lastLoginAt ? user.lastLoginAt.toISOString().slice(0, 16).replace("T", " ") : "Never"}</dd></div>
            <div><dt className="text-xs text-muted">Created</dt><dd>{user.createdAt.toISOString().slice(0, 10)}</dd></div>
            <div><dt className="text-xs text-muted">Email verified</dt><dd>{user.emailVerifiedAt ? "Yes" : "No"}</dd></div>
            <div><dt className="text-xs text-muted">Password</dt><dd>{user.passwordHash ? (temp ? "Temporary (not yet changed)" : "Set") : "Not set"}</dd></div>
          </dl>
          {user.image && canManage && <UserActionButton id={user.id} kind="avatar" />}
        </CardBody>
      </Card>

      {!canManage && (
        <Card>
          <CardBody className="text-sm text-muted">{verdict.ok ? null : verdict.reason} You can view this user but not change them.</CardBody>
        </Card>
      )}

      {canManage && (
        <>
          <Card>
            <CardHeader title="Details" />
            <CardBody><UserDetailsForm id={user.id} name={user.name ?? ""} email={user.email} /></CardBody>
          </Card>
          <Card>
            <CardHeader title="Roles" />
            <CardBody>
              <UserRolesForm
                id={user.id}
                primaryRoleId={user.role.id}
                extraRoleIds={user.extraRoles.map((e) => e.roleId)}
                roles={roles.map((r) => ({ id: r.id, name: r.name, assignable: checkRoleAssignment(actor, r).ok }))}
                locked={isSelf ? "You cannot change your own roles. Ask another administrator." : undefined}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Access and security" />
            <CardBody className="flex flex-wrap items-start gap-4">
              {user.isActive ? <UserActionButton id={user.id} kind="deactivate" disabled={isSelf} /> : <UserActionButton id={user.id} kind="activate" />}
              <UserActionButton id={user.id} kind="signout" />
              <UserActionButton id={user.id} kind="reset" disabled={!user.isActive} />
              {isSelf && <p className="basis-full text-xs text-muted">You cannot deactivate yourself.</p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Linked social accounts" description="Read-only identities from Google or Meta sign-in." />
            <CardBody>
              {user.accounts.length === 0 ? (
                <p className="text-sm text-muted">None linked.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {user.accounts.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span>
                        {LABEL[a.provider] ?? a.provider}
                        {a.email && <span className="ml-2 text-xs text-muted">{a.email}</span>}
                      </span>
                      <UnlinkButton accountId={a.id} />
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </>
      )}

      <Card>
        <CardHeader title="Recent security events" />
        <CardBody><SecurityEvents events={events} /></CardBody>
      </Card>

      {canManage && !isSelf && (
        <Card className="border-danger/40">
          <CardHeader title="Danger zone" description={target.roles.includes(SUPER_ADMIN) ? "The last active SUPER_ADMIN can never be removed." : "Prefer deactivating: it keeps order and audit history."} />
          <CardBody><DeleteUserForm id={user.id} email={user.email} /></CardBody>
        </Card>
      )}
    </div>
  );
}

export default function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading user...</p>}>
      <EditUser params={params} />
    </Suspense>
  );
}
