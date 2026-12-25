import Link from "next/link";
import { Suspense } from "react";
import { requirePermission } from "@/lib/guard";
import { getBaseCurrency } from "@/lib/markets";
import { currencyDigits } from "@/lib/markets/pricing";
import { countCustomers, listSegments } from "@/lib/customers/queries";
import { describeRule } from "@/lib/customers/segments";
import { deleteSegment, saveSegment } from "@/lib/customers/actions";
import { Alert, Button, Card, CardBody, CardHeader, EmptyState, Field, Input, PageHeader } from "@/components/ui";
import { RuleBuilder } from "../_components/RuleBuilder";

async function Segments({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const user = await requirePermission("customers:read");
  const canWrite = user.permissions.includes("customers:write");
  const { ok, error } = await searchParams;
  const currency = await getBaseCurrency();
  const digits = currencyDigits(currency);
  const segments = await listSegments();
  const counts = await Promise.all(segments.map((s) => countCustomers(s.rules)));

  return (
    <div>
      <Link href="/admin/customers" className="mb-3 inline-flex text-[13px] text-muted hover:text-text">&larr; Back to customers</Link>
      <PageHeader title="Customer segments" description="Save a set of rules to find the same group of customers again. Counts are live. All rules must match." />
      {(ok || error) && <div className="mb-4">{ok ? <Alert tone="success">{ok}</Alert> : <Alert tone="danger">{error}</Alert>}</div>}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-4">
          {segments.length === 0 ? (
            <EmptyState title="No segments yet" description="Try 'Total spent at least 5,000' or 'Last order more than 90 days ago' to find your best and lapsed customers." />
          ) : (
            segments.map((s, i) => (
              <Card key={s.id}>
                <CardHeader
                  title={s.name}
                  description={`${counts[i]} ${counts[i] === 1 ? "customer" : "customers"}`}
                  actions={
                    <>
                      <Link href={`/admin/customers?segment=${s.id}`} className="text-[13px] text-accent hover:underline">View</Link>
                      {canWrite && (
                        <form action={deleteSegment}><input type="hidden" name="id" value={s.id} /><Button type="submit" variant="ghost" size="sm">Delete</Button></form>
                      )}
                    </>
                  }
                />
                <CardBody><ul className="list-disc space-y-1 pl-5 text-sm text-text">{s.rules.map((r, j) => <li key={j}>{describeRule(r, digits)}</li>)}</ul></CardBody>
              </Card>
            ))
          )}
        </div>
        {canWrite && (
          <Card className="h-fit">
            <CardHeader title="New segment" />
            <CardBody>
              <form action={saveSegment} className="space-y-4">
                <Field label="Name" htmlFor="name" required><Input id="name" name="name" required maxLength={60} placeholder="High value, lapsed" /></Field>
                <RuleBuilder digits={digits} currency={currency} />
                <Button type="submit" variant="primary">Save segment</Button>
              </form>
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}

export default function Page(props: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading segments...</p>}>
      <Segments {...props} />
    </Suspense>
  );
}
