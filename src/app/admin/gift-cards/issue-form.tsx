"use client";

import { useActionState } from "react";
import { issueGiftCards } from "@/lib/discounts/gift-actions";
import { Alert, Button, Card, CardBody, CardHeader, Checkbox, Field, Input, Textarea } from "@/components/ui";

export default function IssueForm() {
  const [state, action, pending] = useActionState(issueGiftCards, undefined);
  return (
    <Card>
      <CardHeader title="Issue gift cards" description="One card for a recipient, or up to 500 unassigned cards." />
      <CardBody>
        <form action={action} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Value (₹)" htmlFor="gc-amount" required><Input id="gc-amount" name="amount" inputMode="decimal" placeholder="1000" required /></Field>
          <Field label="Quantity" htmlFor="gc-qty" hint="Max 500"><Input id="gc-qty" name="quantity" inputMode="numeric" defaultValue="1" /></Field>
          <Field label="Expires on" htmlFor="gc-exp" hint="Optional"><Input id="gc-exp" name="expiresAt" type="date" /></Field>
          <Field label="Recipient email" htmlFor="gc-email" hint="Optional, single card only"><Input id="gc-email" name="recipientEmail" type="email" /></Field>
          <div className="sm:col-span-1 lg:col-span-2"><Field label="Message / internal note" htmlFor="gc-note"><Textarea id="gc-note" name="note" rows={2} maxLength={500} /></Field></div>
          <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-3">
            <Checkbox name="send" defaultChecked label="Email the card to the recipient" />
            <Button type="submit" variant="primary" loading={pending}>Issue</Button>
            {state?.error && <Alert tone="danger" className="flex-1">{state.error}</Alert>}
            {state?.ok && <Alert tone="success" className="flex-1">{state.ok}</Alert>}
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
