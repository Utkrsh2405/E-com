import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { listRoleViews } from "@/lib/users/data";
import { PERMISSION_GROUPS, PERMISSION_LABELS } from "@/lib/users/permission-groups";
import { Badge, ButtonLink, Card, CardBody, CardHeader, PageHeader, Table, TableWrap, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { CloneRoleButton } from "./role-form";

async function Roles() {
  await requirePermission("users:manage");
  const [roles, primary, extra] = await Promise.all([
    listRoleViews(),
    db.user.groupBy({ by: ["roleId"], _count: { _all: true } }),
    db.userRole.groupBy({ by: ["roleId"], _count: { _all: true } }),
  ]);
  const counts = new Map<string, number>();
  for (const g of [...primary, ...extra]) counts.set(g.roleId, (counts.get(g.roleId) ?? 0) + g._count._all);
  // Built-ins first, then custom, each alphabetical.
  roles.sort((a, b) => Number(b.isSystem) - Number(a.isSystem) || a.name.localeCompare(b.name));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles"
        description="Built-in roles are read-only. Create custom roles for finer control. Changes reach signed-in users within about a minute."
        actions={<ButtonLink href="/admin/roles/new" variant="primary">New role</ButtonLink>}
      />
      <Card>
        <CardHeader title="All roles" />
        <TableWrap>
          <Table>
            <THead><Tr><Th>Role</Th><Th>Type</Th><Th className="text-right">Users</Th><Th className="text-right">Permissions</Th><Th><span className="sr-only">Actions</span></Th></Tr></THead>
            <TBody>
              {roles.map((r) => (
                <Tr key={r.id}>
                  <Td>
                    <Link href={`/admin/roles/${r.id}`} className="font-medium text-accent hover:underline">{r.name}</Link>
                    {r.description && <p className="text-xs text-muted">{r.description}</p>}
                  </Td>
                  <Td><Badge tone={r.isSystem ? "info" : "neutral"}>{r.isSystem ? "Built-in" : "Custom"}</Badge></Td>
                  <Td className="text-right tabular-nums">{counts.get(r.id) ?? 0}</Td>
                  <Td className="text-right tabular-nums">{r.permissions.length}</Td>
                  <Td className="text-right"><CloneRoleButton id={r.id} /></Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      </Card>
      <Card>
        <CardHeader title="Permission matrix" description="Which role grants what." />
        <TableWrap>
          <Table>
            <THead>
              <Tr>
                <Th>Permission</Th>
                {roles.map((r) => (
                  <Th key={r.id} className="text-center">{r.name}</Th>
                ))}
              </Tr>
            </THead>
            <TBody>
              {PERMISSION_GROUPS.map((g) => (
                <GroupRows key={g.id} label={g.label} keys={g.keys} roles={roles} />
              ))}
            </TBody>
          </Table>
        </TableWrap>
        <CardBody className="text-xs text-muted">Users can hold several roles; their permissions are the union.</CardBody>
      </Card>
    </div>
  );
}

function GroupRows({ label, keys, roles }: { label: string; keys: readonly string[]; roles: { id: string; permissions: string[] }[] }) {
  return (
    <>
      <Tr><Td colSpan={roles.length + 1} className="bg-surface-muted text-xs font-semibold uppercase tracking-wide text-muted">{label}</Td></Tr>
      {keys.map((k) => (
        <Tr key={k}>
          <Td>
            <span className="text-sm">{PERMISSION_LABELS[k] ?? k}</span>
            <code className="ml-2 text-xs text-muted">{k}</code>
          </Td>
          {roles.map((r) => (
            <Td key={r.id} className="text-center">
              {r.permissions.includes(k) ? <span aria-label="Granted" className="text-success">&#10003;</span> : <span aria-label="Not granted" className="text-muted/50">-</span>}
            </Td>
          ))}
        </Tr>
      ))}
    </>
  );
}

export default function RolesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading roles...</p>}>
      <Roles />
    </Suspense>
  );
}
