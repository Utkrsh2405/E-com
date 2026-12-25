import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { listRoleViews } from "@/lib/users/data";
import { SUPER_ADMIN } from "@/lib/users/guards";
import { Avatar } from "@/components/account/Avatar";
import {
  Badge, Button, ButtonLink, EmptyState, Input, PageHeader, Pagination, Select,
  Table, TableWrap, TBody, Td, Th, THead, Tr,
} from "@/components/ui";

const PAGE_SIZE = 20;
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

type SP = Promise<{ q?: string; role?: string; status?: string; login?: string; type?: string; page?: string }>;

const one = (v: string | undefined, allowed: readonly string[], fallback: string) => (v && allowed.includes(v) ? v : fallback);

async function UsersList({ searchParams }: { searchParams: SP }) {
  const me = await requirePermission("users:manage");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const roleId = /^[A-Za-z0-9_-]{1,64}$/.test(sp.role ?? "") ? sp.role! : "";
  const status = one(sp.status, ["active", "inactive"], "");
  const login = one(sp.login, ["7d", "30d", "90d", "stale", "never"], "");
  const type = one(sp.type, ["staff", "customers", "all"], "staff");
  const page = Math.max(1, Math.min(10_000, Math.floor(Number(sp.page)) || 1));


  const and: object[] = [];
  if (q) and.push({ OR: [{ email: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] });
  if (roleId) and.push({ OR: [{ roleId }, { extraRoles: { some: { roleId } } }] });
  if (status) and.push({ isActive: status === "active" });
  if (type === "staff") and.push({ role: { name: { not: "CUSTOMER" } } });
  if (type === "customers") and.push({ role: { name: "CUSTOMER" } });
  if (login === "never") and.push({ lastLoginAt: null });
  else if (login === "stale") and.push({ lastLoginAt: { lt: daysAgo(90) } });
  else if (login) and.push({ lastLoginAt: { gte: daysAgo(Number(login.replace("d", ""))) } });
  const where = and.length ? { AND: and } : {};

  const [users, total, roles] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, email: true, name: true, image: true, isActive: true, lastLoginAt: true,
        role: { select: { name: true } },
        extraRoles: { select: { role: { select: { name: true } } } },
      },
    }),
    db.user.count({ where }),
    listRoleViews(),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (p: number) =>
    `/admin/users?${new URLSearchParams({ ...(q && { q }), ...(roleId && { role: roleId }), ...(status && { status }), ...(login && { login }), type, page: String(p) })}`;

  return (
    <div>
      <PageHeader
        title="Users"
        description={`${total} ${total === 1 ? "user" : "users"} match.`}
        actions={
          <>
            <ButtonLink href="/admin/roles" variant="secondary">Roles</ButtonLink>
            <ButtonLink href="/admin/users/new" variant="primary">Invite user</ButtonLink>
          </>
        }
      />
      <form method="get" className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <Input name="q" defaultValue={q} placeholder="Search name or email" aria-label="Search" className="lg:col-span-2" />
        <Select name="type" defaultValue={type} aria-label="User type">
          <option value="staff">Staff</option>
          <option value="customers">Customers</option>
          <option value="all">Everyone</option>
        </Select>
        <Select name="role" defaultValue={roleId} aria-label="Role">
          <option value="">Any role</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </Select>
        <Select name="status" defaultValue={status} aria-label="Status">
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </Select>
        <Select name="login" defaultValue={login} aria-label="Last login">
          <option value="">Any last login</option>
          <option value="7d">Within 7 days</option>
          <option value="30d">Within 30 days</option>
          <option value="90d">Within 90 days</option>
          <option value="stale">Over 90 days ago</option>
          <option value="never">Never signed in</option>
        </Select>
        <Button type="submit" variant="secondary">Filter</Button>
      </form>

      {users.length === 0 ? (
        <EmptyState title="No users found" description="Try changing the filters, or invite a new user." />
      ) : (
        <TableWrap>
          <Table>
            <THead>
              <Tr><Th>User</Th><Th>Roles</Th><Th>Status</Th><Th>Last login</Th></Tr>
            </THead>
            <TBody>
              {users.map((u) => (
                <Tr key={u.id}>
                  <Td>
                    <Link href={`/admin/users/${u.id}`} className="flex items-center gap-3">
                      <Avatar name={u.name} email={u.email} image={u.image} size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-text">{u.name || u.email}{u.id === me.id && <span className="ml-1.5 text-xs text-muted">(you)</span>}</span>
                        {u.name && <span className="block truncate text-xs text-muted">{u.email}</span>}
                      </span>
                    </Link>
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={u.role.name === SUPER_ADMIN ? "danger" : "info"}>{u.role.name}</Badge>
                      {u.extraRoles.map((e) => (
                        <Badge key={e.role.name} tone="neutral">{e.role.name}</Badge>
                      ))}
                    </div>
                  </Td>
                  <Td><Badge tone={u.isActive ? "success" : "neutral"}>{u.isActive ? "Active" : "Inactive"}</Badge></Td>
                  <Td className="whitespace-nowrap text-muted">{u.lastLoginAt ? u.lastLoginAt.toISOString().slice(0, 16).replace("T", " ") : "Never"}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      )}
      <Pagination prevHref={page > 1 ? href(page - 1) : null} nextHref={page < pages ? href(page + 1) : null} summary={`Page ${page} of ${pages} (${total} users)`} />
    </div>
  );
}

export default function UsersPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading users...</p>}>
      <UsersList searchParams={searchParams} />
    </Suspense>
  );
}
