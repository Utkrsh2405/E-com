import Link from "next/link";
import { Suspense } from "react";
import { requirePermission } from "@/lib/guard";
import { createCustomer } from "@/lib/customers/actions";
import { Alert, Button, Card, CardBody, Field, Input, PageHeader, Switch, Textarea } from "@/components/ui";

async function NewCustomer({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requirePermission("customers:write");
  const { error } = await searchParams;
  return (
    <div className="max-w-2xl">
      <Link href="/admin/customers" className="mb-3 inline-flex text-[13px] text-muted hover:text-text">&larr; Back to customers</Link>
      <PageHeader title="Add customer" description="Create a customer record manually, for example for phone or WhatsApp sales." />
      {error && <div className="mb-4"><Alert tone="danger">{error}</Alert></div>}
      <Card>
        <CardBody>
          <form action={createCustomer} className="space-y-4">
            <Field label="Email" htmlFor="email" required><Input id="email" name="email" type="email" required maxLength={200} autoComplete="off" /></Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Name" htmlFor="name"><Input id="name" name="name" maxLength={120} /></Field>
              <Field label="Phone" htmlFor="phone"><Input id="phone" name="phone" maxLength={30} inputMode="tel" /></Field>
            </div>
            <Field label="Tags" htmlFor="tags" hint="Comma separated, e.g. vip, wholesale"><Input id="tags" name="tags" /></Field>
            <Field label="Internal notes" htmlFor="notes"><Textarea id="notes" name="notes" rows={3} maxLength={5000} /></Field>
            <Switch name="marketingConsent" label="Customer agreed to receive marketing emails" />
            <p className="text-[13px] text-muted">Only tick marketing consent if the customer has actually opted in.</p>
            <Button type="submit" variant="primary">Create customer</Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}

export default function Page(props: { searchParams: Promise<{ error?: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
      <NewCustomer {...props} />
    </Suspense>
  );
}
