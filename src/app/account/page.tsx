import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/account/Avatar";
import { Alert, Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { StatusBadge } from "@/components/ui/sales";
import { hasPendingTempPassword } from "@/lib/users/data";
import { listOwnOrders } from "@/lib/users/orders";
import { requireAccountUser } from "@/lib/users/session";
import { formatINR } from "@/lib/shop/format";

async function Dashboard() {
  const user = await requireAccountUser();
  const [{ orders, total }, temp] = await Promise.all([listOwnOrders(user, 1, 3), hasPendingTempPassword(user.id)]);
  const first = (user.name ?? "").split(" ")[0] || "there";
  return (
    <div className="space-y-6">
      <PageHeader title={`Hello, ${first}`} description="Manage your orders, profile and sign-in security." />
      {temp && (
        <Alert tone="warning" title="Temporary password">
          You are using a temporary password. <Link href="/account/security" className="underline">Choose a new one</Link>.
        </Alert>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Recent orders" actions={total > 3 ? <Link href="/account/orders" className="text-[13px] text-accent hover:underline">View all</Link> : undefined} />
          <CardBody>
            {orders.length === 0 ? (
              <EmptyState title="No orders yet" description="When you place an order it will show up here." />
            ) : (
              <ul className="divide-y divide-border">
                {orders.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <Link href={`/account/orders/${o.id}`} className="font-medium text-accent hover:underline">Order #{o.number}</Link>
                    <span className="text-muted">{o.createdAt.toISOString().slice(0, 10)}</span>
                    <StatusBadge status={o.status} />
                    <span className="tabular-nums">{formatINR(o.totalPaise)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Profile" actions={<Link href="/account/profile" className="text-[13px] text-accent hover:underline">Edit</Link>} />
          <CardBody className="flex items-center gap-3">
            <Avatar name={user.name} email={user.email} image={user.image} size="lg" />
            <div className="min-w-0 text-sm">
              <p className="truncate font-medium text-text">{user.name || "No name set"}</p>
              <p className="truncate text-muted">{user.email}</p>
              <p className="text-xs text-muted">Member since {user.createdAt.toISOString().slice(0, 10)}</p>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
      <Dashboard />
    </Suspense>
  );
}
